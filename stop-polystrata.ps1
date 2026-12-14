$ErrorActionPreference = 'Stop'
$root = Join-Path $env:LOCALAPPDATA 'PolyStrata'
$config = Join-Path $root 'strata-qwen4-test.json'
$engine = Join-Path $root 'engine\strata-poly.exe'

function Get-OfficeModelProcesses {
    Get-CimInstance Win32_Process -Filter "Name='python.exe' OR Name='strata-poly.exe'" |
        Where-Object {
            ($_.Name -eq 'python.exe' -and $_.CommandLine -match '\s-m\s+serve\.server\s' -and
             $_.CommandLine -match ('--config\s+"?' + [regex]::Escape($config) + '"?\s') -and
             $_.CommandLine -match '--port\s+8095(\s|$)') -or
            ($_.ExecutablePath -eq $engine -and $_.CommandLine -match 'Qwen4-35B-A3B-UD-IQ2_XS-00001-of-00002\.gguf')
        }
}

# Match this installation even if the server was started by the desktop shortcut.
foreach ($processInfo in Get-OfficeModelProcesses) {
    $target = Get-Process -Id $processInfo.ProcessId -ErrorAction SilentlyContinue
    if (!$target -or $target.HasExited) { continue }
    if ($target.Path -ne $processInfo.ExecutablePath) { throw 'Cambió el proceso de PolyStrata.' }
    try {
        $target.Kill($true)
        if (!$target.WaitForExit(5000)) { throw 'PolyStrata sigue activo.' }
    } catch [System.InvalidOperationException] {
        if (!$target.HasExited) { throw }
    }
}
# Descendants can finish a little after their parent exits.
for ($attempt = 0; $attempt -lt 5; $attempt++) {
    $remaining = Get-OfficeModelProcesses
    $listener = Get-NetTCPConnection -State Listen -LocalAddress 127.0.0.1 -LocalPort 8095 -ErrorAction SilentlyContinue
    if (!$remaining -and !$listener) { return }
    Start-Sleep -Milliseconds 200
}
throw 'Quedan procesos de Qwen activos o el puerto sigue en uso.'
