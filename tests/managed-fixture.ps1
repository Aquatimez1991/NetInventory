# Only compiled into Rust tests. All providers and the resolver are replaced.
function New-SyntheticSessionOption {
    param([string]$Protocol, [switch]$PacketPrivacy)
    if ($Protocol -ne 'Dcom' -or -not $PacketPrivacy) { throw 'unexpected session option' }
    return 'dcom-privacy'
}
function New-SyntheticSession {
    param($ComputerName,$Authentication,$SessionOption)
    if ($Authentication -ne 'Kerberos' -or $ComputerName -ne 'pc.lab.test') { throw 'unexpected identity' }
    if ($syntheticScenario -eq 'winrm-unreachable' -and $SessionOption -ne 'dcom-privacy') {
        Throw-SyntheticError -ErrorId '0x80338126' -Category 'ConnectionError'
    }
    if ($SessionOption -eq 'dcom-privacy') { return 'synthetic-dcom' }
    return 'synthetic'
}
function Remove-SyntheticSession {}
function Throw-SyntheticError {
    param([string]$ErrorId, [string]$Category = 'NotSpecified')
    $ex = [System.Exception]::new("synthetic $ErrorId")
    $rec = [System.Management.Automation.ErrorRecord]::new($ex, $ErrorId, $Category, $null)
    throw $rec
}
function Invoke-SyntheticMethod {
    param($CimSession,$Namespace,$ClassName,$MethodName,$Arguments,$OperationTimeoutSec)
    if ($CimSession -notin 'synthetic','synthetic-dcom') { throw 'unexpected session' }
    if ($Namespace -ne 'root\default' -or $ClassName -ne 'StdRegProv') { throw 'unexpected reg source' }
    if ($MethodName -eq 'EnumKey') {
        if ($Arguments.sSubKeyName -like '*WOW6432Node*') {
            return [pscustomobject]@{ ReturnValue = 0; sNames = @('OtherApp') }
        }
        return [pscustomobject]@{ ReturnValue = 0; sNames = @('CortexGuid') }
    }
    if ($MethodName -eq 'GetStringValue') {
        if ($Arguments.sSubKeyName -like '*OtherApp') {
            switch ($Arguments.sValueName) {
                'DisplayName' { return [pscustomobject]@{ ReturnValue = 0; sValue = 'Editor Lab' } }
                'Publisher' { return [pscustomobject]@{ ReturnValue = 0; sValue = 'Lab' } }
                'DisplayVersion' { return [pscustomobject]@{ ReturnValue = 0; sValue = '1.0' } }
            }
        }
        if ($Arguments.sSubKeyName -like '*CortexGuid') {
            switch ($Arguments.sValueName) {
                'DisplayName' { return [pscustomobject]@{ ReturnValue = 0; sValue = 'Cortex XDR Agent' } }
                'Publisher' { return [pscustomobject]@{ ReturnValue = 0; sValue = 'Palo Alto Networks' } }
                'DisplayVersion' { return [pscustomobject]@{ ReturnValue = 0; sValue = '8.4.0.100' } }
            }
        }
    }
    return [pscustomobject]@{ ReturnValue = 2; sValue = $null }
}
function Get-SyntheticInstance {
    param($ClassName,$CimSession,$Property,$Filter)
    if ($CimSession -notin 'synthetic','synthetic-dcom') { throw 'unexpected session' }
    if ($syntheticScenario -eq 'av-denied' -and $ClassName -eq 'AntiVirusProduct') {
        Throw-SyntheticError -ErrorId '0x80070005' -Category 'PermissionDenied'
    }
    if ($syntheticScenario -eq 'service-auth-spn' -and $ClassName -eq 'Win32_Service') {
        Throw-SyntheticError -ErrorId '0x80090322'
    }
    if ($syntheticScenario -eq 'service-auth-skew' -and $ClassName -eq 'Win32_Service') {
        Throw-SyntheticError -ErrorId '0x80090324'
    }
    if ($syntheticScenario -eq 'service-auth-logon' -and $ClassName -eq 'Win32_Service') {
        Throw-SyntheticError -ErrorId '0x80090311'
    }
    if ($syntheticScenario -eq 'service-wsman-unmapped' -and $ClassName -eq 'Win32_Service') {
        Throw-SyntheticError -ErrorId '0x8033809d'
    }
    if ($syntheticScenario -eq 'service-wsman-untrusted' -and $ClassName -eq 'Win32_Service') {
        Throw-SyntheticError -ErrorId '0x803380e4'
    }
    if ($syntheticScenario -eq 'service-wsman-timeout' -and $ClassName -eq 'Win32_Service') {
        Throw-SyntheticError -ErrorId '0x80338029'
    }
    if ($syntheticScenario -eq 'service-wsman-unreachable' -and $ClassName -eq 'Win32_Service') {
        Throw-SyntheticError -ErrorId '0x80338126'
    }
    if ($syntheticScenario -eq 'service-denied' -and $ClassName -eq 'Win32_Service') {
        Throw-SyntheticError -ErrorId '0x80041003'
    }
    if ($syntheticScenario -eq 'av-unsupported' -and $ClassName -eq 'AntiVirusProduct') {
        Throw-SyntheticError -ErrorId '0x8004100e'
    }
    switch ($ClassName) {
        'Win32_ComputerSystem' { [pscustomobject]@{Name='PC';Domain='lab.test';Manufacturer='Lab';Model='Virtual';TotalPhysicalMemory=8589934592} }
        'Win32_OperatingSystem' { [pscustomobject]@{Caption='Windows Lab';Version='1';BuildNumber='2';OSArchitecture='x64';ProductType=1} }
        'Win32_InstalledWin32Program' { [pscustomobject]@{Name='Traps Lab';Vendor='Lab';Version='demo'} }
        'Win32_Service' { [pscustomobject]@{DisplayName='Traps Lab';State='Stopped';StartMode='Manual';Name='Lab'} }
        'Win32_Processor' { [pscustomobject]@{Name='CPU Lab';NumberOfCores=2;NumberOfLogicalProcessors=4} }
        'Win32_BIOS' { [pscustomobject]@{SerialNumber='LAB-EXAMPLE'} }
        'AntiVirusProduct' { [pscustomobject]@{displayName='Lab AV'} }
        'Win32_LogicalDisk' { [pscustomobject]@{DeviceID='C:';Size=100;FreeSpace=10} }
        'Win32_QuickFixEngineering' { [pscustomobject]@{HotFixID='KB-LAB';InstalledOn=''} }
        default { throw 'unexpected source' }
    }
}
