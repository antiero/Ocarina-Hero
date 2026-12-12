# Run in Windows PowerShell. Copies and verifies a named candidate before flashing.
param(
    [Parameter(Mandatory=$true)][string]$Image,
    [Parameter(Mandatory=$true)][string]$ExpectedSha256,
    [string]$Share = 'Z:\ocarina_midi_kit',
    [string]$Local = 'C:\ocarina_midi_kit'
)
$ErrorActionPreference = 'Stop'
$Source = (Resolve-Path -LiteralPath $Image).Path
$Length = (Get-Item -LiteralPath $Source).Length
if ($Length -lt 256 -or $Length -gt 196608) { throw "Unexpected image size: $Length" }
$Hash = (Get-FileHash -LiteralPath $Source -Algorithm SHA256).Hash
if ($Hash -ne $ExpectedSha256) { throw 'Candidate hash mismatch' }
$Isd = Join-Path $Local 'isd'
New-Item -ItemType Directory -Force -Path $Isd | Out-Null
foreach ($Name in @('isd_download.exe','uc03loader.bin','usbboot.bin','uboot.boot','ota.bin','dir_eq','chipkey.key','isd_config.ini')) {
    Copy-Item -LiteralPath (Join-Path (Join-Path $Share 'isd') $Name) -Destination (Join-Path $Isd $Name) -Force
}
$Target = Join-Path $Isd 'app.bin'
if (Test-Path -LiteralPath $Target) {
    Copy-Item -LiteralPath $Target -Destination (Join-Path $Isd ('app.before-' + (Get-Date -Format 'yyyyMMdd-HHmmssfff') + '.bin'))
}
Copy-Item -LiteralPath $Source -Destination $Target -Force
if ((Get-FileHash -LiteralPath $Target -Algorithm SHA256).Hash -ne $Hash) { throw 'Copy verification failed' }
Write-Host "Candidate: $Length bytes, SHA256 $Hash"
Push-Location $Isd
try {
    $Output = & .\isd_download.exe -tonorflash -dev uc03 -boot 0x101600 -div8 -wait 300 -otp usbboot.bin -uboot uboot.boot -app app.bin -res dir_eq -key chipkey.key 2>&1
    $Code = $LASTEXITCODE
    $Output | Tee-Object -FilePath ('flash-' + (Get-Date -Format 'yyyyMMdd-HHmmss') + '.log')
    if ($Code -ne 0 -or ($Output -join "`n") -notmatch 'Download completed\.') { throw 'Flash not confirmed; inspect output above' }
} finally { Pop-Location }
