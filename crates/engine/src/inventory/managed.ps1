# Embedded local client only. The private pipe contains a Rust-built allowlist.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Console]::InputEncoding = [Text.UTF8Encoding]::new($false)
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
$inputData = ConvertFrom-Json -InputObject ([Console]::In.ReadToEnd())
$session = $null
$result = @{ status = 'error'; batches = @() }

function Get-ReadFailure($failure) {
    $category = [string]$failure.CategoryInfo.Category
    $native = [string]$failure.Exception.NativeErrorCode
    $code = [string]$failure.FullyQualifiedErrorId
    if ($category -eq 'AuthenticationError' -or $code -match '8007052[eE]|8009030[cCeE]|80090311|80090322|80090324|8033809[dD]|803380[eE]4') { return 'authFailed' }
    if ($native -eq 'AccessDenied' -or $category -eq 'PermissionDenied' -or $code -match '80070005|80041003') { return 'accessDenied' }
    if ($native -in 'InvalidClass','InvalidNamespace','NotSupported' -or $code -match '80041010|8004100[eE]') { return 'unsupported' }
    if ($category -eq 'OperationTimeout' -or $code -match '800705[bB]4|80338029') { return 'timeout' }
    if ($category -eq 'ConnectionError' -or $code -match '80338012|80338126|800706[bB][aA]') { return 'unreachable' }
    return 'error'
}
function Test-CandidateName([string]$name) {
    $value = $name.Trim().ToLowerInvariant()
    return ($value -like '*cortex xdr*' -or $value -eq 'traps' -or $value -like 'traps *')
}

function Read-StdRegUninstall($session, $q, $fullMode) {
    $batch = @{ status = 'success'; rows = @() }
    $hklm = [uint32]2147483650
    $watch = [System.Diagnostics.Stopwatch]::StartNew()
    $enum = Invoke-CimMethod -CimSession $session -Namespace 'root\default' -ClassName 'StdRegProv' `
        -MethodName 'EnumKey' -Arguments @{ hDefKey = $hklm; sSubKeyName = $q.subkey } `
        -OperationTimeoutSec 8 -ErrorAction Stop
    if ($enum.ReturnValue -eq 5) { return @{ status = 'accessDenied'; rows = @() } }
    if ($enum.ReturnValue -eq 2) { return @{ status = 'unsupported'; rows = @() } }
    if ($enum.ReturnValue -ne 0) { return @{ status = 'error'; rows = @() } }
    $names = @($enum.sNames)
    $scanned = 0
    foreach ($sub in $names) {
        if ([string]::IsNullOrEmpty($sub)) { continue }
        if ($scanned -ge 1024 -or $batch.rows.Count -ge [int]$q.limit -or $watch.Elapsed.TotalSeconds -ge 12) {
            $batch.status = 'partial'
            break
        }
        $scanned++
        $path = $q.subkey + '\' + $sub
        $dn = Invoke-CimMethod -CimSession $session -Namespace 'root\default' -ClassName 'StdRegProv' `
            -MethodName 'GetStringValue' -Arguments @{ hDefKey = $hklm; sSubKeyName = $path; sValueName = 'DisplayName' } `
            -OperationTimeoutSec 4 -ErrorAction Stop
        if ($dn.ReturnValue -ne 0 -or [string]::IsNullOrWhiteSpace($dn.sValue)) { continue }
        $displayName = [string]$dn.sValue
        if (-not $fullMode -and -not (Test-CandidateName $displayName)) { continue }
        $pub = Invoke-CimMethod -CimSession $session -Namespace 'root\default' -ClassName 'StdRegProv' `
            -MethodName 'GetStringValue' -Arguments @{ hDefKey = $hklm; sSubKeyName = $path; sValueName = 'Publisher' } `
            -OperationTimeoutSec 4 -ErrorAction Stop
        $ver = Invoke-CimMethod -CimSession $session -Namespace 'root\default' -ClassName 'StdRegProv' `
            -MethodName 'GetStringValue' -Arguments @{ hDefKey = $hklm; sSubKeyName = $path; sValueName = 'DisplayVersion' } `
            -OperationTimeoutSec 4 -ErrorAction Stop
        $publisher = if ($pub.ReturnValue -eq 0 -and $null -ne $pub.sValue) { [string]$pub.sValue } else { '' }
        $version = if ($ver.ReturnValue -eq 0 -and $null -ne $ver.sValue) { [string]$ver.sValue } else { '' }
        $row = @(
            $displayName.Substring(0,[Math]::Min(120,$displayName.Length)),
            $publisher.Substring(0,[Math]::Min(120,$publisher.Length)),
            $version.Substring(0,[Math]::Min(120,$version.Length))
        )
        $batch.rows += ,$row
    }
    return $batch
}

try {
    $fqdn = $inputData.hostName
    $addresses = @([Net.Dns]::GetHostAddresses($fqdn) | ForEach-Object { $_.ToString() } | Select-Object -Unique)
    if ($addresses.Count -ne 1 -or $addresses[0] -ne $inputData.address) {
        $result.status = 'identityMismatch'
    } else {
        if ($inputData.transport -eq 'dcomWmi') {
            $sessionOption = New-CimSessionOption -Protocol Dcom -PacketPrivacy
            $session = New-CimSession -ComputerName $fqdn -Authentication Kerberos -SessionOption $sessionOption -OperationTimeoutSec 8 -ErrorAction Stop
        } else {
            $session = New-CimSession -ComputerName $fqdn -Authentication Kerberos -OperationTimeoutSec 8 -ErrorAction Stop
        }
        $fullMode = ($inputData.mode -eq 'full')
        $result.status = 'success'
        foreach ($q in $inputData.queries) {
            $batch = @{ status = 'success'; rows = @() }
            try {
                if ($q.method -eq 'stdRegProv') {
                    $batch = Read-StdRegUninstall -session $session -q $q -fullMode $fullMode
                } else {
                    $parameters = @{
                        CimSession = $session
                        Namespace = $q.namespace
                        ClassName = $q.class
                        Property = [string[]]$q.fields
                        OperationTimeoutSec = 8
                        ErrorAction = 'Stop'
                    }
                    if ($q.filter) { $parameters.Filter = $q.filter }
                    $objects = @(Get-CimInstance @parameters | Select-Object -First ($q.limit + 1))
                    if ($objects.Count -gt $q.limit) { $batch.status = 'partial' }
                    for ($i = 0; $i -lt [Math]::Min($objects.Count,[int]$q.limit); $i++) {
                        $record = $objects[$i]
                        $fields = foreach ($key in $q.fields) {
                            $value = [string]$record.$key
                            $value.Substring(0,[Math]::Min(120,$value.Length))
                        }
                        $batch.rows += ,@($fields)
                    }
                }
            } catch {
                $batch.status = Get-ReadFailure $_
            }
            $result.batches += ,$batch
            # The first query checks machine identity before any inventory.
            if ($result.batches.Count -eq 1) {
                if ($batch.status -ne 'success') { break }
                if ($batch.rows.Count -ne 1 -or ($batch.rows[0][0] + '.' + $batch.rows[0][1]) -ne $fqdn) {
                    $result.status = 'identityMismatch'
                    break
                }
            }
            if ($batch.status -in 'authFailed','unreachable','timeout') { break }
            if ($batch.status -in 'accessDenied','error' -and $q.namespace -ne 'root\SecurityCenter2') { break }
        }
    }
} catch [System.Net.Sockets.SocketException] {
    $result.status = 'unreachable'
} catch {
    $result.status = Get-ReadFailure $_
} finally {
    if ($null -ne $session) { Remove-CimSession -CimSession $session -ErrorAction SilentlyContinue }
}
[Console]::Out.Write((ConvertTo-Json -InputObject $result -Depth 7 -Compress))
