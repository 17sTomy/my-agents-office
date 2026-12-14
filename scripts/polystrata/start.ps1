#Requires -Version 7.0
param(
    [string]$StopFile,
    [ValidateRange(3072, 1048576)][int]$RamFloorMiB = 3072
)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'guard.ps1')
if ($StopFile -and (Test-Path -LiteralPath $StopFile)) { return }

# Reuse the standalone installation. Never put models, logs or machine paths in the repo.
$root = Join-Path $env:LOCALAPPDATA 'PolyStrata'
$terminal = Join-Path $root 'source\terminal'
$engine = Join-Path $root 'engine\strata-poly.exe'
$profile = Join-Path $root 'engine\profiles\qwen4exp-40x256.prof'
$modelDir = Join-Path $root 'models\qwen4-35b-a3b-ud-iq2-xs'
$model = Join-Path $modelDir 'Qwen4-35B-A3B-UD-IQ2_XS-00001-of-00002.gguf'
$secondPart = Join-Path $modelDir 'Qwen4-35B-A3B-UD-IQ2_XS-00002-of-00002.gguf'
$pack = Join-Path $root 'pack'
$deps = Join-Path $root 'python-deps'
$configFile = Join-Path $root 'strata-qwen4-test.json'
$port = 8095
if (Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue) {
    throw "El puerto $port está ocupado."
}
foreach ($required in $engine,$profile,$model,$secondPart,(Join-Path $deps 'regex'),(Join-Path $terminal 'serve\server.py')) {
    if (!(Test-Path -LiteralPath $required)) { throw "Falta $required." }
}
$libraryDirs = @(Get-ChildItem -LiteralPath (Join-Path $root 'cuda') -Recurse -File -Filter '*.dll' |
    Where-Object { $_.Name -match '^(cublas|cudart)' } | Select-Object -ExpandProperty DirectoryName -Unique)
if (!$libraryDirs.Count) { throw 'Faltan las bibliotecas CUDA locales.' }

$guard = @{
    Python = (Get-Command python.exe -CommandType Application | Select-Object -First 1 -ExpandProperty Source)
    Directory = $terminal
    Drive = [IO.Path]::GetPathRoot($root).TrimEnd('\')
    RamFloorMiB = $RamFloorMiB
    StopFile = $StopFile
    Environment = @{
        PYTHONPATH = "$terminal;$deps"
        PATH = ($libraryDirs -join ';') + ';' + $env:PATH
        STRATA_RAM_KEEP_GIB = '7'
        PYTHONIOENCODING = 'utf-8'
    }
}
if (!(Test-Path -LiteralPath (Join-Path $pack 'tokenizer\vocab.json'))) {
    $tool = Join-Path $terminal 'tools\strata_tokenizer.py'
    $tokenArgs = @('-u',$tool,'--gguf',$model,'--out',$pack)
    Invoke-GuardedPython @guard -Arguments $tokenArgs -Label 'Preparación del tokenizador' -TimeoutSeconds 90
}
if ($StopFile -and (Test-Path -LiteralPath $StopFile)) { return }

$freeRam = (Get-OfficeResources -Drive $guard.Drive).Ram
$expertRam = [Math]::Min(4096, [Math]::Max(1024, $freeRam - 12288))
$config = [ordered]@{
    exe = $engine
    cwd = $terminal
    args = @('--model',$model,'--max-context','131072','--expert-profile',$profile,
        '--basinkv','--vram-pool','--vram-reserve-mib','640','--ram-experts-mib',[string]$expertRam,
        '--prompt-batch','512','--prompt-cache','2','--conversation-cache-mib','0','--threads','8')
    env = @{STRATA_RAM_KEEP_GIB='7'}
    tokenizer = Join-Path $pack 'tokenizer'
    model_name = 'qwen4-35b-a3b-ud-iq2-xs'
    display_name = 'Qwen4 35B A3B UD-IQ2_XS'
    log = Join-Path $root 'engine.log'
    arch = 'qwen4exp'
    backend = 'cuda'
    lib_dirs = $libraryDirs
    host = '127.0.0.1'
    parallel = 1
    port = $port
}
$config | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath $configFile -Encoding utf8
$serverArgs = @('-u','-m','serve.server','--engine','strata','--config',$configFile,
    '--host',$config.host,'--port',[string]$port,'--parallel','1','--max-queue','4',
    '--offline','--lazy','--idle-unload','300')
Invoke-GuardedPython @guard -Arguments $serverArgs -Label 'PolyStrata'
