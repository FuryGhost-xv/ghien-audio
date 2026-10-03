$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $projectRoot
if (!(Test-Path -LiteralPath .env)) { throw 'Missing .env; follow docs/runbooks/local-ai-setup.md.' }
New-Item -ItemType Directory -Path .local/logs -Force | Out-Null
$nodeExe = (Get-Command node.exe).Source
$env:HTTP_PROXY = ''; $env:HTTPS_PROXY = ''; $env:ALL_PROXY = ''
function Start-GhienProcess($name, $exe, $arguments, $directory, $port) {
  $exe = [IO.Path]::GetFullPath($exe)
  $pidFile = Join-Path $projectRoot ".local/$name.pid"
  if (Test-Path -LiteralPath $pidFile) {
    $existingPid = [int](Get-Content -LiteralPath $pidFile)
    $existingProcess = Get-Process -Id $existingPid -ErrorAction SilentlyContinue
    if ($existingProcess -and $existingProcess.Path -eq $exe) { Write-Output "$name is already running."; return }
  }
  if ($port -and (Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue)) { throw "Port $port is in use. Check the existing service before starting $name." }
  $child = Start-Process -FilePath $exe -ArgumentList $arguments -WorkingDirectory $directory -WindowStyle Hidden -RedirectStandardOutput "$projectRoot/.local/logs/$name.out.log" -RedirectStandardError "$projectRoot/.local/logs/$name.err.log" -PassThru
  $child.Id | Set-Content -LiteralPath $pidFile
  Write-Output "$name started."
}
function Wait-GhienPort($port, $name) {
  $deadline = (Get-Date).AddMinutes(3)
  while ((Get-Date) -lt $deadline) {
    $connection = [Net.Sockets.TcpClient]::new()
    try { $connection.Connect('127.0.0.1', $port); return } catch { Start-Sleep -Milliseconds 1000 } finally { $connection.Dispose() }
  }
  throw "$name did not become ready on port $port. See .local/logs."
}
$ollamaExe = Join-Path $env:LOCALAPPDATA 'Programs/Ollama/ollama.exe'
if (!(Get-NetTCPConnection -State Listen -LocalPort 11434 -ErrorAction SilentlyContinue)) { Start-GhienProcess 'ollama' $ollamaExe @('serve') $projectRoot 11434 }
$ttsRoot = Join-Path (Split-Path -Parent $projectRoot) 'VieNeu-TTS'
$env:HOST = '127.0.0.1'; $env:PORT = '8000'; $env:VIENEU_BACKEND = 'onnx'; $env:VIENEU_PRECISION = 'fp32'; $env:PYTHONUTF8 = '1'; $env:HF_HOME = "$ttsRoot/.cache/huggingface"
Start-GhienProcess 'tts' "$ttsRoot/.venv/Scripts/python.exe" @('-m','apps.openai_speech') $ttsRoot 8000
Remove-Item Env:PORT
$dbPort = 5433
$portLine = Get-Content -LiteralPath .env | Where-Object { $_ -match '^LOCAL_DB_PORT=' } | Select-Object -First 1
if ($portLine) { $dbPort = [int]$portLine.Split('=')[1] }
Start-GhienProcess 'database' $nodeExe @('--import','tsx','--env-file=.env','scripts/local-postgres.ts') $projectRoot $dbPort
Wait-GhienPort $dbPort 'database'
Wait-GhienPort 11434 'Ollama'
Wait-GhienPort 8000 'VieNeu TTS'
Start-GhienProcess 'worker' $nodeExe @('--import','tsx','--env-file=.env','apps/worker/src/index.ts') $projectRoot 0
Start-GhienProcess 'web' $nodeExe @('scripts/web.mjs','start') $projectRoot 3000
Wait-GhienPort 3000 'web'
Write-Output 'Open http://127.0.0.1:3000. See .local/logs for readiness and errors.'
