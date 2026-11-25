param([int]$Port = 5173, [switch]$NoBrowser)

$ErrorActionPreference = 'Stop'
$gameRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$gameUrl = "http://127.0.0.1:$Port/"

function Test-ThisGame {
  try {
    $page = Invoke-WebRequest -Uri $gameUrl -UseBasicParsing -TimeoutSec 2
    return $page.StatusCode -eq 200 -and $page.Content.Contains('content="sanguo-yitianxia"')
  } catch { return $false }
}

function Test-PortBusy {
  $listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, $Port)
  try { $listener.Start(); return $false }
  catch [System.Net.Sockets.SocketException] { return $true }
  finally { $listener.Stop() }
}

function Open-Game {
  Write-Host "Game URL: $gameUrl"
  if ($NoBrowser) { return $true }
  try { Start-Process -FilePath $gameUrl -ErrorAction Stop; return $true }
  catch { Write-Host "Could not open the browser automatically. Paste this URL: $gameUrl"; return $false }
}

if (Test-ThisGame) {
  Write-Host 'An existing game server is ready. Reusing the same save address.'
  if (-not (Open-Game)) { exit 1 }
  exit 0
}
if (Test-PortBusy) {
  Write-Error "Port $Port belongs to another program. Close it before starting this game; the game will not switch ports because saves belong to this URL."
  exit 1
}

$viteCli = Join-Path $gameRoot 'node_modules\vite\bin\vite.js'
if (-not (Test-Path -LiteralPath $viteCli)) {
  Write-Error 'Game dependencies are missing. Run pnpm install in the project folder.'
  exit 1
}

$nodeCommand = Get-Command node.exe -ErrorAction SilentlyContinue
$nodePath = if ($nodeCommand) { $nodeCommand.Source } else { $null }
if (-not $nodePath) {
  $packages = Get-AppxPackage -Name 'OpenAI.CodexPrimaryRuntime*' -ErrorAction SilentlyContinue | Sort-Object Version -Descending
  foreach ($package in $packages) {
    $candidate = Join-Path $package.InstallLocation 'dependencies\node\bin\node.exe'
    if (Test-Path -LiteralPath $candidate) { $nodePath = $candidate; break }
  }
}
if (-not $nodePath) {
  Write-Error 'Node.js was not found in Windows PATH or the installed Codex runtime. Install Node.js 20.19+ and try again.'
  exit 1
}

$startInfo = [System.Diagnostics.ProcessStartInfo]::new()
$startInfo.FileName = $nodePath
$startInfo.Arguments = '"' + $viteCli + '" --host 127.0.0.1 --port ' + $Port + ' --strictPort'
$startInfo.WorkingDirectory = $gameRoot
$startInfo.UseShellExecute = $false
$server = [System.Diagnostics.Process]::Start($startInfo)
if (-not $server) { Write-Error 'Could not start the game server.'; exit 1 }

$ready = $false
for ($attempt = 0; $attempt -lt 50; $attempt++) {
  if ($server.HasExited) { break }
  Start-Sleep -Milliseconds 200
  if (Test-ThisGame) { $ready = $true; break }
}
if (-not $ready) {
  if (-not $server.HasExited) { $server.Kill() }
  Write-Error "Game server did not become ready at $gameUrl."
  exit 1
}

if (-not (Open-Game)) { Write-Host 'The server is running. Copy the Game URL above to your browser.' }
Write-Host 'Keep this window open while playing. Close it to stop the local server.'
$server.WaitForExit()
exit $server.ExitCode
