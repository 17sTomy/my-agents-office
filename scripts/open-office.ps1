[CmdletBinding()]
param(
    [ValidateRange(1, 65535)][int]$Port = 8741,
    [ValidatePattern('^[a-p]{32}$')][string]$AppId,
    [ValidatePattern('^[a-zA-Z0-9_][a-zA-Z0-9 _-]{0,79}$')][string]$ProfileDirectory,
    [switch]$NoBrowser,
    [switch]$FromDesktop
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$url = "http://127.0.0.1:$Port/"

function Find-OfficeRuntime([string]$Name, [string]$BundledPath) {
    $exe = Get-Command $Name -CommandType Application -ErrorAction SilentlyContinue |
        Select-Object -First 1 -ExpandProperty Source
    if ($exe) { return $exe }
    $packages = Get-AppxPackage -Name 'OpenAI.CodexPrimaryRuntime*' -ErrorAction SilentlyContinue |
        Sort-Object Version -Descending
    foreach ($package in $packages) {
        $exe = Join-Path $package.InstallLocation $BundledPath
        if (Test-Path -LiteralPath $exe -PathType Leaf) { return $exe }
    }
    throw "No se encontró $Name. Revisá la instalación y el PATH de Windows."
}

function Test-OfficeHealth {
    # Windows retries a refused socket for ~2 seconds. Skip HTTP on a cold start.
    $listeners = [Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners()
    if (!($listeners | Where-Object { $_.Port -eq $Port -and $_.Address.ToString() -in '127.0.0.1','0.0.0.0','::' })) {
        return $false
    }
    $options = @{ NoProxy = $true; TimeoutSec = 5; MaximumRedirection = 0; SkipHttpErrorCheck = $true }
    try {
        $response = Invoke-WebRequest -Uri ($url + 'api/health') @options
    } catch {
        $cause = $_.Exception.GetBaseException()
        if ($cause -is [Net.Sockets.SocketException] -and $cause.SocketErrorCode -eq 'ConnectionRefused') {
            return $false
        }
        throw "No se pudo verificar el servidor de $url"
    }
    # A running release predating /api/health can stay up during the upgrade.
    $legacy = $response.StatusCode -eq 404
    if ($legacy) { $response = Invoke-WebRequest -Uri ($url + 'api/agents') @options }
    if ($response.StatusCode -eq 200 -and $response.Headers['Content-Type'] -match 'application/json') {
        $data = $response.Content | ConvertFrom-Json
        if ($data.ok -eq $true) {
            if (!$legacy -and $data.service -eq 'my-agents-office') { return $true }
            if ($legacy -and $data.office.closed -is [bool] -and $data.office.qwenOnline -is [bool] -and
                $data.agents -is [array] -and $data.agents.coordinator -contains $true) { return $true }
        }
    }
    throw "Otro servicio ocupa el puerto $Port. No se abrió la oficina."
}

function Start-OfficeServer {
    if (Test-OfficeHealth) { return }
    $node = Find-OfficeRuntime 'node.exe' 'dependencies\node\bin\node.exe'
    $oldPort = $env:PORT
    $oldShell = $env:OFFICE_PWSH
    try {
        $env:PORT = [string]$Port
        if (!$env:OFFICE_PWSH) { $env:OFFICE_PWSH = Join-Path $PSHOME 'pwsh.exe' }
        $server = Start-Process -FilePath $node -ArgumentList 'server.js' -WorkingDirectory $root -WindowStyle Hidden -PassThru
    } finally {
        $env:PORT = $oldPort
        $env:OFFICE_PWSH = $oldShell
    }
    try {
        $clock = [Diagnostics.Stopwatch]::StartNew()
        while ($clock.Elapsed.TotalSeconds -lt 15) {
            Start-Sleep -Milliseconds 200
            if (Test-OfficeHealth) { return }
            if ($server.HasExited) { break }
        }
        throw "Mi Oficina no respondió en $url. Revisá que tengas Node.js 22 o posterior y que el puerto esté libre."
    } finally {
        # Release our handle only. The local server outlives the launcher.
        $server.Dispose()
    }
}

try {
    # Resolve the current runtime on each click, even after a packaged PowerShell update.
    if ($PSVersionTable.PSVersion.Major -lt 7) {
        $shell = $env:OFFICE_PWSH
        if (!$shell) { $shell = Find-OfficeRuntime 'pwsh.exe' 'dependencies\native\powershell\pwsh.exe' }
        $forward = @('-NoLogo', '-NoProfile', '-NonInteractive', '-File', $PSCommandPath, '-Port', [string]$Port)
        if ($AppId) { $forward += @('-AppId', $AppId) }
        if ($ProfileDirectory) { $forward += @('-ProfileDirectory', $ProfileDirectory) }
        if ($NoBrowser) { $forward += '-NoBrowser' }
        if ($FromDesktop) { $forward += '-FromDesktop' }
        & $shell @forward
        if ($LASTEXITCODE -ne 0 -and !$FromDesktop) { throw 'No se pudo abrir Mi Oficina con PowerShell 7.' }
        return
    }

    $lock = [Threading.Mutex]::new($false, "Local\MiOficina-$Port")
    $acquired = $false
    try {
        try { $acquired = $lock.WaitOne(20000) }
        catch [Threading.AbandonedMutexException] { $acquired = $true }
        if (!$acquired) { throw 'Otro inicio de Mi Oficina sigue en curso.' }
        Start-OfficeServer
    } finally {
        if ($acquired) { $lock.ReleaseMutex() }
        $lock.Dispose()
    }
    if ($NoBrowser) { return $url }

    $roots = @(${env:ProgramFiles(x86)}, $env:ProgramFiles, $env:LOCALAPPDATA)
    $edge = $roots | Where-Object { $_ } |
        ForEach-Object { Join-Path $_ 'Microsoft\Edge\Application\msedge.exe' } |
        Where-Object { Test-Path -LiteralPath $_ -PathType Leaf } | Select-Object -First 1
    if (!$edge) { throw "No se encontró Microsoft Edge. Podés abrir $url en tu navegador." }
    $launch = if ($AppId) { "--app-id=$AppId" } else { "--app=$url" }
    if ($ProfileDirectory) { $launch += ' --profile-directory="' + $ProfileDirectory + '"' }
    Start-Process -FilePath $edge -ArgumentList $launch -WindowStyle Normal
} catch {
    if (!$FromDesktop -or $NoBrowser) { throw }
    Add-Type -AssemblyName System.Windows.Forms
    [void][Windows.Forms.MessageBox]::Show($_.Exception.Message, 'Mi Oficina', 'OK', 'Error')
}
