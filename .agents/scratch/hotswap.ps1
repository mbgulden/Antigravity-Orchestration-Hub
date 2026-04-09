$extPaths = Get-ChildItem -Path ~/.vscode/extensions/ -Filter mbgulden.antigravity-orchestration-hub*
foreach ($extPath in $extPaths) {
    Write-Host "Copying to $($extPath.FullName)"
    Copy-Item -Path "package.json" -Destination $extPath.FullName -Force
    Copy-Item -Path "dist\*" -Destination (Join-Path $extPath.FullName "dist") -Recurse -Force
}
Write-Host "Done!"
