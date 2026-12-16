$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
function Check-Exit { if ($LASTEXITCODE -ne 0) { throw "Build stopped ($LASTEXITCODE)" } }
npm.cmd ci
Check-Exit
npm.cmd test
Check-Exit
npm.cmd run build
Check-Exit
cargo test --locked --manifest-path src-tauri/Cargo.toml
Check-Exit
cargo build --locked --release --manifest-path src-tauri/Cargo.toml
Check-Exit
New-Item stage -Type Directory -Force | Out-Null
if (!(Test-Path stage/WebView2.exe)) {
  curl.exe -fL 'https://go.microsoft.com/fwlink/?linkid=2124701' -o stage/WebView2.exe
  Check-Exit
}
$sig = Get-AuthenticodeSignature stage/WebView2.exe
if ($sig.Status -ne 'Valid' -or $sig.SignerCertificate.Subject -notmatch 'CN=Microsoft Corporation') {throw 'Invalid WebView2 signature'}
python release.py
Check-Exit
