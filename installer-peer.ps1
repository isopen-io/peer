# Installs Peer on Windows, inside WSL2: that is where it finds a sandbox it can trust. Safe to run again.
#
#   powershell -ExecutionPolicy Bypass -File installer-peer.ps1 [-Project owner/name] [-Distribution Ubuntu-24.04]
param([string]$Project = '', [string]$Distribution = '')
$ErrorActionPreference = 'Stop'
$env:WSL_UTF8 = '1'   # otherwise its answers come as UTF-16
$Source = 'https://raw.githubusercontent.com/isopen-io/peer/main/installer-peer.sh'

function Fail([string]$why) { Write-Host "`n$why" -ForegroundColor Red; exit 1 }
if ($Project -and $Project -notmatch '^[\w.-]+/[\w.-]+$') { Fail 'The project is written owner/name.' }
if ($Distribution -and $Distribution -notmatch '^[\w.-]+$') { Fail 'That is not the name of a distribution: "wsl --list" gives them.' }

Write-Host 'WSL2'
if (-not (Get-Command wsl.exe -ErrorAction SilentlyContinue)) { Fail 'This Windows has no WSL: update it to Windows 10 22H2 or Windows 11.' }
$known = @(wsl.exe --list --verbose 2>$null | Select-Object -Skip 1 | ForEach-Object { if ($_ -match '^\s*(\*?)\s*(\S+)\s+\S+\s+([12])\s*$') { [pscustomobject]@{ Default = $Matches[1] -eq '*'; Name = $Matches[2]; Version = $Matches[3] } } } | Where-Object { $_.Name -notlike 'docker-*' })
$chosen = if ($Distribution) { $known | Where-Object Name -eq $Distribution } else { ($known | Sort-Object Default -Descending | Select-Object -First 1) }
if (-not $chosen) {
  $new = if ($Distribution) { $Distribution } else { 'Ubuntu-24.04' }
  Write-Host "  installing $new"
  wsl.exe --install -d $new
  Fail 'Restart Windows if it asks for it, open that Linux once to choose your name and password, then run this again.'
}
if ($chosen.Version -ne '2') { Fail "$($chosen.Name) runs in WSL 1, which cannot hold a sandbox: wsl --set-version $($chosen.Name) 2" }
$name = $chosen.Name
# The services of Peer are those of Linux.
wsl.exe -d $name --exec test -d /run/systemd/system
if ($LASTEXITCODE -ne 0) { Fail "$name does not start systemd. In it, put these two lines in /etc/wsl.conf, then `"wsl --shutdown`" and run this again:`n[boot]`nsystemd=true" }
Write-Host "  $name"

# --exec: no other shell reads the line first.
wsl.exe -d $name --exec bash -lc "set -e; f=`$(mktemp); curl -fsSL $Source -o `$f; bash `$f $Project"
if ($LASTEXITCODE -ne 0) { Fail 'Peer is not installed: the lines above say why. Run this again once it is settled.' }

# Windows stops a Linux that no window uses, whatever its services do: one quiet process holds it from sign-in on.
$hold = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -WindowStyle Hidden -Command `"wsl.exe -d $name --exec sleep infinity`""
$set = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1)
Register-ScheduledTask -TaskName 'Peer' -Description "Keeps $name running, where Peer works" -Action $hold -Trigger (New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME) -Settings $set -Force | Out-Null
Start-ScheduledTask -TaskName 'Peer'
Write-Host "`nPeer is installed in $name. Its commands are typed there:  wsl -d $name"
