$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $MyInvocation.MyCommand.Path
Copy-Item -LiteralPath (Join-Path $project '.rollback/main.jsx.before-camera') -Destination (Join-Path $project 'src/main.jsx') -Force
Remove-Item -LiteralPath (Join-Path $project 'src/CameraReader.jsx') -Force
Remove-Item -LiteralPath (Join-Path $project 'src/camera-reader.css') -Force
Write-Output 'Funzione camera rimossa; main.jsx ripristinato allo stato precedente.'
