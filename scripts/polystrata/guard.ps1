#Requires -Version 7.0
function Get-OfficeResources {
    param([string]$Drive)
    $disk = Get-CimInstance Win32_PerfFormattedData_PerfDisk_PhysicalDisk |
        Where-Object { ($_.Name -split ' ') -contains $Drive } | Select-Object -First 1
    $ram = Get-CimInstance Win32_PerfFormattedData_PerfOS_Memory
    if (!$disk -or !$ram -or $null -eq $disk.PercentIdleTime -or $null -eq $ram.AvailableMBytes) {
        throw 'No se pudieron leer los contadores de disco y memoria.'
    }
    [pscustomobject]@{
        Ram = [int]$ram.AvailableMBytes
        Busy = 100 - [Math]::Min(100, [int]$disk.PercentIdleTime)
    }
}

function Invoke-GuardedPython {
    param(
        [string]$Python, [string[]]$Arguments, [string]$Directory, [hashtable]$Environment,
        [string]$Label, [string]$Drive, [int]$RamFloorMiB, [string]$StopFile, [int]$TimeoutSeconds
    )
    if ($StopFile -and (Test-Path -LiteralPath $StopFile)) { return }
    $initial = Get-OfficeResources -Drive $Drive
    if ($initial.Ram -lt 9216 -or $initial.Ram -le $RamFloorMiB -or $initial.Busy -ge 95) {
        throw "No se inició $Label. RAM disponible $($initial.Ram) MiB, SSD $($initial.Busy)%."
    }
    $info = [Diagnostics.ProcessStartInfo]::new()
    $info.FileName = $Python
    $info.WorkingDirectory = $Directory
    $info.UseShellExecute = $false
    $info.CreateNoWindow = $true
    foreach ($item in $Arguments) { $info.ArgumentList.Add($item) }
    foreach ($key in $Environment.Keys) { $info.Environment[$key] = [string]$Environment[$key] }
    if ($StopFile -and (Test-Path -LiteralPath $StopFile)) { return }
    $clock = [Diagnostics.Stopwatch]::StartNew()
    $diskSince = -1.0
    $child = [Diagnostics.Process]::Start($info)
    try {
        while (!$child.WaitForExit(1000)) {
            # Always go through finally so the engine exits with the server.
            if ($StopFile -and (Test-Path -LiteralPath $StopFile)) { return }
            $sample = Get-OfficeResources -Drive $Drive
            $seconds = $clock.Elapsed.TotalSeconds
            if ($sample.Ram -le $RamFloorMiB) {
                throw "Guardia: $Label detenido con $($sample.Ram) MiB de RAM disponible."
            }
            if ($sample.Busy -lt 95) { $diskSince = -1.0 }
            elseif ($diskSince -lt 0) { $diskSince = $seconds }
            elseif ($seconds - $diskSince -ge 8) {
                throw "Guardia: $Label detenido por saturación sostenida del SSD ($($sample.Busy)%)."
            }
            if ($TimeoutSeconds -gt 0 -and $seconds -ge $TimeoutSeconds) { throw "Se agotó el tiempo de $Label." }
        }
        if ($child.ExitCode -ne 0) { throw "$Label salió con código $($child.ExitCode)." }
    } finally {
        if (!$child.HasExited) {
            $child.Kill($true)
            $child.WaitForExit()
        }
        $child.Dispose()
    }
}
