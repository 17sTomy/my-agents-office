[CmdletBinding(SupportsShouldProcess)]
param(
    [ValidateRange(1, 65535)][int]$Port = 8741,
    [ValidatePattern('^[a-p]{32}$')][string]$AppId,
    [ValidatePattern('^[a-zA-Z0-9_][a-zA-Z0-9 _-]{0,79}$')][string]$ProfileDirectory
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$launcher = Join-Path $PSScriptRoot 'open-office.ps1'
$icon = Join-Path $root 'public\icons\office.ico'
$desktop = [Environment]::GetFolderPath('DesktopDirectory')
$path = Join-Path $desktop 'Mi Oficina.lnk'
if (!$PSCmdlet.ShouldProcess($path, 'Crear o actualizar acceso directo')) { return }

foreach ($file in $launcher, $icon, (Join-Path $root 'server.js')) {
    if (!(Test-Path -LiteralPath $file -PathType Leaf)) { throw "Falta $file." }
}

# Windows PowerShell is a stable entry point. The launcher delegates to PowerShell 7.
$arguments = '-NoLogo -NoProfile -NonInteractive -WindowStyle Hidden -File "{0}" -FromDesktop -Port {1}' -f $launcher, $Port
if ($AppId) { $arguments += " -AppId $AppId" }
if ($ProfileDirectory) { $arguments += ' -ProfileDirectory "' + $ProfileDirectory + '"' }
$shortcut = (New-Object -ComObject WScript.Shell).CreateShortcut($path)
$shortcut.TargetPath = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
$shortcut.Arguments = $arguments
$shortcut.WorkingDirectory = $root
$shortcut.IconLocation = "$icon,0"
$shortcut.Description = 'Inicia o reutiliza el servidor local y abre Mi Oficina en Microsoft Edge.'
$shortcut.Save()
Write-Output $path
