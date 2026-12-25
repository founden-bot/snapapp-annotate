# run.ps1 <folder>: downloads the released ShareX and Greenshot, and lets their own programs' code cover the pictures
param([string]$folder)
$ErrorActionPreference = 'Stop'; $ProgressPreference = 'SilentlyContinue'; $folder = (Resolve-Path $folder).Path; $w = Join-Path $env:RUNNER_TEMP 'programs'
Invoke-WebRequest https://github.com/ShareX/ShareX/releases/download/v22.5.0/ShareX-22.5.0-portable-x64.zip -OutFile sharex.zip; Expand-Archive sharex.zip "$w/sharex"
Invoke-WebRequest https://github.com/greenshot/greenshot/releases/download/v1.3.328/Greenshot-PORTABLE-1.3.328-RELEASE.zip -OutFile greenshot.zip; Expand-Archive greenshot.zip "$w/greenshot"
$sharex = (Get-ChildItem "$w/sharex" -Recurse -Filter ShareX.ImageEditor.dll | Select-Object -First 1).DirectoryName; $greenshot = (Get-ChildItem "$w/greenshot" -Recurse -Filter Greenshot.Base.dll | Select-Object -First 1).DirectoryName
"ShareX in $sharex, Greenshot in $greenshot"
dotnet run --project "$PSScriptRoot/greenshot" -c Release "-p:Greenshot=$greenshot" -- $folder; if ($LASTEXITCODE) { throw 'greenshot' }
dotnet run --project "$PSScriptRoot/sharex" -c Release "-p:ShareX=$sharex" -- $folder $sharex; if ($LASTEXITCODE) { throw 'sharex' }
