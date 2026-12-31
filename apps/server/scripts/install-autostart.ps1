# Registers the "TA Backend" scheduled task: runs start.ps1 hidden every time you sign in to Windows,
# then starts it right away. Run scripts\update.ps1 once before this.
# Remove it with: Unregister-ScheduledTask -TaskName 'TA Backend' -Confirm:$false
$ErrorActionPreference = 'Stop'

$taskName = 'TA Backend'
$startScript = Join-Path $PSScriptRoot 'start.ps1'

$action = New-ScheduledTaskAction -Execute 'powershell.exe' `
  -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$startScript`""
$trigger = New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"
$settings = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) -MultipleInstances IgnoreNew `
  -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable

Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger -Settings $settings `
  -Description 'TA English app: production backend (apps\server\scripts\start.ps1)' -Force | Out-Null
Start-ScheduledTask -TaskName $taskName
Write-Output "Registered and started '$taskName'. Logs: apps\server\logs\"
