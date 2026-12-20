param([switch]$StageOnly)
$ErrorActionPreference = 'Stop'
Set-Location "$PSScriptRoot\.."
$version = '159.0.8154.107'
$cache = New-Item -ItemType Directory -Force .client-build
$zip = Join-Path $cache.FullName 'runtime.zip'
if (!(Test-Path $zip)) {
    curl.exe -fsSL "https://storage.googleapis.com/chrome-for-testing-public/$version/win64/chrome-win64.zip" -o "$zip.tmp"
    if ($LASTEXITCODE) { throw 'Chrome download failed' }
    Move-Item "$zip.tmp" $zip
}
if ((Get-FileHash $zip).Hash -ne '7EAC7362D6C9208BCC0ADD657AA0EA3DB41D04F053C8315FED47E0FD36503B99') {
    throw "Invalid Chrome $version SHA256 at $zip"
}
$out = Join-Path $cache.FullName 'BossCLI'
if (Test-Path $out) { Remove-Item -LiteralPath $out -Recurse -Force }
New-Item -ItemType Directory $out | Out-Null
tar.exe -xf $zip -C $out
if ($LASTEXITCODE) { throw 'Chrome extraction failed' }
$locales = Join-Path $out 'chrome-win64\locales'
if (!(Test-Path -LiteralPath (Join-Path $locales 'zh-CN.pak') -PathType Leaf)) {
    throw "Chrome locale zh-CN.pak is missing at $locales"
}
Get-ChildItem -LiteralPath $locales -File -Filter '*.pak' |
    Where-Object { $_.Name -notmatch '^zh-CN(_(FEMININE|MASCULINE|NEUTER))?\.pak$' } |
    Remove-Item -Force
Copy-Item extension $out -Recurse
Copy-Item LICENSE,client/README.md $out
New-Item -ItemType Directory "$out\bin" | Out-Null
if ((go env GOOS) -ne 'windows' -or (go env GOARCH) -ne 'amd64') { throw 'Windows requires a windows/amd64 build' }
Copy-Item dist/boss.exe "$out\bin"
Copy-Item "$(go env GOROOT)\LICENSE" "$out\GO-LICENSE.txt"
$websocket = go list -m -f '{{.Dir}}' github.com/gorilla/websocket
if ($LASTEXITCODE) { throw 'Cannot locate WebSocket module' }
Copy-Item "$websocket\LICENSE" "$out\WEBSOCKET-LICENSE.txt"
& "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /codepage:65001 /target:winexe /win32icon:client\BossCLI.ico "/out:$out\BossCLI.exe" client\BossCLI.cs client\UserPath.cs
if ($LASTEXITCODE) { throw 'Launcher compilation failed' }
if ($StageOnly) { return }
makensis.exe /V2 client\installer.nsi
if ($LASTEXITCODE) { throw 'Windows installer build failed' }
Write-Output (Join-Path $cache.FullName 'BossCLI-win-x64.exe')
