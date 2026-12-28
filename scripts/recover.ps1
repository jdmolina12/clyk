param([Parameter(Mandatory)] [string]$Backup,[Parameter(Mandatory)] [string]$OutputFile)
$ErrorActionPreference='Stop'
$secret=Get-Content -LiteralPath "$env:LOCALAPPDATA\Clyk-Security\backup.dpapi" | ConvertTo-SecureString
[System.Net.NetworkCredential]::new('', $secret).Password | node "$PSScriptRoot/recover.mjs" $Backup $OutputFile
if ($LASTEXITCODE -ne 0) {throw 'No se pudo restaurar la copia.'}
