function Read-Spec([scriptblock]$Reader) {
    try { & $Reader } catch { $null }
}

function Get-PcSpecs([string]$InstallPath) {
    [pscustomobject]@{
        windowsBuild = Read-Spec { [Environment]::OSVersion.Version.Build }
        architecture = Read-Spec { (Get-CimInstance Win32_Processor -ErrorAction Stop | Select-Object -First 1).Architecture }
        memoryGB = Read-Spec { (Get-CimInstance Win32_PhysicalMemory -ErrorAction Stop | Measure-Object Capacity -Sum).Sum / 1GB }
        freeDiskGB = Read-Spec { [math]::Floor(([IO.DriveInfo][IO.Path]::GetPathRoot($InstallPath)).AvailableFreeSpace / 1GB * 10) / 10 }
        graphics = Read-Spec { (Get-CimInstance Win32_VideoController -ErrorAction Stop).Name -join ", " }
    }
}

function Get-PcProblems($Specs, $Minimum) {
    $x64 = 9
    if ($null -eq $Specs.architecture) { "Processor: could not be read. An x64 processor is needed." }
    elseif ($Specs.architecture -ne $x64) { "Processor: an x64 processor is needed. This PC has another type." }

    $checks = @(
        @("Windows", "build", $Specs.windowsBuild, $Minimum.windowsBuild),
        @("Memory", "GB", $Specs.memoryGB, $Minimum.memoryGB),
        @("Free disk space", "GB", $Specs.freeDiskGB, $Minimum.freeDiskGB)
    )
    foreach ($check in $checks) {
        $name, $unit, $actual, $needed = $check
        if (-not $needed) { throw "minimum-specs.json has no value for: $name" }
        if ($null -eq $actual) { "${name}: could not be read. At least $needed $unit is needed." }
        elseif ($actual -lt $needed) { "${name}: at least $needed $unit is needed. This PC has $actual $unit." }
    }
}
