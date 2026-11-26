param([string]$Output = 'release/sanguo-yitianxia-source.zip')
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$status = git -C $root status --porcelain
if ($LASTEXITCODE -ne 0 -or $status) { throw 'Commit or stash source changes before packaging.' }
$tracked = git -C $root ls-files
if ($LASTEXITCODE -ne 0) { throw 'Cannot inspect tracked files.' }
$unsafe = $tracked | Where-Object { $_ -match '(^|/)\.browser-[^/]+/' -or $_ -match '(^|/)(\.env($|\.)|.*\.(pem|key|p12|pfx)$)' }
if ($unsafe) { throw 'Tracked browser data or credential files prevent packaging.' }
$destination = [System.IO.Path]::GetFullPath((Join-Path $root $Output))
if (-not $destination.StartsWith(($root + [System.IO.Path]::DirectorySeparatorChar), [System.StringComparison]::OrdinalIgnoreCase)) { throw 'Output must stay inside the project directory.' }
New-Item -ItemType Directory -Force -Path (Split-Path $destination) | Out-Null
git -C $root archive --format=zip --output=$destination HEAD
if ($LASTEXITCODE -ne 0) { throw 'Source archive failed.' }
Write-Host "Source archive: $destination"
