# The default invocation only checks the Windows user's store. No private keys are exported.
[CmdletBinding()]
param(
    [ValidatePattern('^[a-fA-F0-9]{40}$')]
    [string] $Thumbprint,
    [uri] $TimestampUrl,
    [switch] $Build
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$now = Get-Date
$available = @(Get-ChildItem -Path Cert:\CurrentUser\My -CodeSigningCert | Where-Object {
    $eku = $_.Extensions['2.5.29.37']
    $_.HasPrivateKey -and $_.NotBefore -le $now -and $_.NotAfter -gt $now -and
    $null -ne $eku -and '1.3.6.1.5.5.7.3.3' -in @($eku.EnhancedKeyUsages | ForEach-Object { $_.Value })
})
if (!$Build) {
    Write-Output "Certificados de firma vigentes con clave asociada en CurrentUser\My = $($available.Count)"
    return
}

if (!$Thumbprint -or !$TimestampUrl -or !$TimestampUrl.IsAbsoluteUri -or
    $TimestampUrl.Scheme -ne 'https' -or $TimestampUrl.UserInfo -or $TimestampUrl.Query -or $TimestampUrl.Fragment) {
    throw 'Se requiere la huella del certificado y una URL HTTPS RFC 3161 aprobada, sin credenciales.'
}
$selected = @($available | Where-Object { $_.Thumbprint -eq $Thumbprint })
if ($selected.Count -ne 1) {
    throw 'El certificado de firma elegido no esta disponible. No se ha iniciado la compilacion.'
}

$root = Split-Path -Parent $PSScriptRoot
Push-Location -LiteralPath $root
try {
    $version = (Get-Content -LiteralPath 'src-tauri\tauri.conf.json' -Raw | ConvertFrom-Json).version
    $dir = New-Item -ItemType Directory -Path ("output\sign-" + [guid]::NewGuid().ToString('N'))
    $config = Join-Path $dir.FullName 'sign.json'
    $settings = @{bundle = @{windows = @{
        certificateThumbprint = $selected[0].Thumbprint
        digestAlgorithm = 'sha256'
        timestampUrl = $TimestampUrl.AbsoluteUri
        tsp = $true
    }}}
    [System.IO.File]::WriteAllText($config, ($settings | ConvertTo-Json -Depth 4))
    $start = [datetime]::UtcNow
    npm.cmd run tauri -- build --bundles nsis --config $config -- --offline --locked
    if ($LASTEXITCODE -ne 0) { throw 'Fallo al compilar o firmar.' }
    $artifacts = @(
        'target\release\netinventory.exe'
        "target\release\bundle\nsis\NetInventory_${version}_x64-setup.exe"
    )
    foreach ($artifact in $artifacts) {
        $file = Get-Item -LiteralPath $artifact
        $signature = Get-AuthenticodeSignature -LiteralPath $file.FullName
        if ($file.LastWriteTimeUtc -lt $start -or $signature.Status -ne 'Valid' -or
            $signature.SignatureType -ne 'Authenticode' -or !$signature.TimeStamperCertificate -or
            $signature.SignerCertificate.Thumbprint -ne $Thumbprint) {
            throw "Firma, identidad, fecha o sello sin validar. No distribuir $artifact"
        }
    }
    foreach ($artifact in $artifacts) {
        Copy-Item -LiteralPath $artifact -Destination $dir.FullName
    }
    Copy-Item -LiteralPath 'THIRD_PARTY.txt' -Destination $dir.FullName
    Write-Output "Firmas verificadas en $($dir.FullName)"
} finally {
    Pop-Location
}
