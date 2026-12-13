# Stops the node process running the production backend (dist-prod).
# The dev server (nest start --watch) is left alone. If the scheduled task is running,
# start.ps1 starts the backend again after a few seconds.
$processes = Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" |
  Where-Object { $_.CommandLine -like '*dist-prod*main.js*' }

foreach ($process in $processes) {
  Stop-Process -Id $process.ProcessId -Force
  Write-Output "Stopped production backend (PID $($process.ProcessId))"
}
