# Embedded local client only. The private pipe contains a Rust-built allowlist.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
$inputData = ConvertFrom-Json -InputObject ([Console]::In.ReadToEnd())
$session = $null
$result = @{ status = 'error'; batches = @() }

function Get-ReadFailure($failure) {
    $category = [string]$failure.CategoryInfo.Category
    $native = [string]$failure.Exception.NativeErrorCode
    $code = [string]$failure.FullyQualifiedErrorId
    if ($category -eq 'AuthenticationError' -or $code -match '8007052[eE]|8009030[cCeE]') { return 'authFailed' }
    if ($native -eq 'AccessDenied' -or $category -eq 'PermissionDenied' -or $code -match '80070005|80041003') { return 'accessDenied' }
    if ($native -in 'InvalidClass','InvalidNamespace','NotSupported' -or $code -match '80041010|8004100[eE]') { return 'unsupported' }
    if ($category -eq 'OperationTimeout' -or $code -match '800705[bB]4|80338029') { return 'timeout' }
    if ($category -eq 'ConnectionError' -or $code -match '80338012|800706[bB][aA]') { return 'unreachable' }
    return 'error'
}
try {
    $fqdn = $inputData.hostName
    $addresses = @([Net.Dns]::GetHostAddresses($fqdn) | ForEach-Object { $_.ToString() } | Select-Object -Unique)
    if ($addresses.Count -ne 1 -or $addresses[0] -ne $inputData.address) {
        $result.status = 'identityMismatch'
    } else {
        $session = New-CimSession -ComputerName $fqdn -Authentication Kerberos -OperationTimeoutSec 8 -ErrorAction Stop
        $result.status = 'success'
        foreach ($q in $inputData.queries) {
            $batch = @{ status = 'success'; rows = @() }
            try {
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
            if ($batch.status -in 'authFailed','accessDenied','unreachable','timeout','error') { break }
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
