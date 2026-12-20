# Only compiled into Rust tests. All providers and the resolver are replaced.
function New-SyntheticSession {
    param($ComputerName,$Authentication)
    if ($Authentication -ne 'Kerberos' -or $ComputerName -ne 'pc.lab.test') { throw 'unexpected identity' }
    return 'synthetic'
}
function Remove-SyntheticSession {}
function Get-SyntheticInstance {
    param($ClassName,$CimSession,$Property,$Filter)
    if ($CimSession -ne 'synthetic') { throw 'unexpected session' }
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
