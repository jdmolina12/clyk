param([Parameter(Mandatory)][ValidateSet('owner','developer')][string]$Role)
$ErrorActionPreference='Stop'
$secret=Get-Content -LiteralPath "$env:LOCALAPPDATA\Clyk-Security\$Role.dpapi" | ConvertTo-SecureString
Add-Type -AssemblyName System.Windows.Forms
$label=if($Role -eq 'owner'){'Juan Molina'}else{'Rodolfo Martinez'}
$window=New-Object System.Windows.Forms.Form
$window.Text="Clyk - $label"
$window.Width=510
$window.Height=155
$window.StartPosition='CenterScreen'
$caption=New-Object System.Windows.Forms.Label
$caption.Text="Activacion personal de $label. No compartir en el chat."
$caption.SetBounds(12,12,470,24)
$box=New-Object System.Windows.Forms.TextBox
$box.ReadOnly=$true
$box.SetBounds(12,45,460,32)
$box.Text=[System.Net.NetworkCredential]::new('', $secret).Password
$window.Controls.AddRange(@($caption,$box))
[void]$window.ShowDialog()
$box.Clear()
$window.Dispose()
