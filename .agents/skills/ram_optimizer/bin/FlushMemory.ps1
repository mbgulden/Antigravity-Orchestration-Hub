# Auto-Generated Wrapper Script for RAMMap
$exe = "$PSScriptRoot\RAMMap64.exe"
Write-Host "Flushing Working Sets..."
Start-Process -FilePath $exe -ArgumentList "-Ew" -Wait -WindowStyle Hidden
Write-Host "Flushing Standby List..."
Start-Process -FilePath $exe -ArgumentList "-Es" -Wait -WindowStyle Hidden
