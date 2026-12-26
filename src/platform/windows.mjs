// THE WAYS OF WINDOWS. No sandbox there can hold what a model writes, so Peer works in WSL2, where it is the Linux one.
// On Windows itself it only reads and controls: whatever would run a project's code stops with this sentence.

import { delimiter } from 'node:path';
import { ask } from './common.mjs';

const INSIDE = 'native Windows has no sandbox that Peer can trust: Peer works inside WSL2, installer-peer.ps1 sets it up';
const no = () => { throw new Error(INSIDE); };
const powershell = (script, input) => ask('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { input });
export default {
  name: 'this machine', plug: 'plug this machine in', refuses: INSIDE, needs: [],
  shell: { program: 'cmd.exe', lang: 'en_US.UTF-8', path: (process.env.PATH ?? '').split(delimiter), env: () => ({}) },
  lock: no,
  processes: { command: (pid) => powershell(`(Get-CimInstance Win32_Process -Filter "ProcessId=${Number(pid)}").CommandLine`).text, table: () => [] },
  sandbox: { kind: 'none, nothing runs', problem: () => INSIDE, wrap: no, strays: () => [], leave: () => {} },
  service: { installed: () => false, state: () => 'off', install: no, start: async () => no(), stop: () => {}, restart: () => {}, remove: () => {} },
  power: () => {
    const [percent, status] = powershell('Get-CimInstance Win32_Battery | Select-Object -First 1 | ForEach-Object { "$($_.EstimatedChargeRemaining) $($_.BatteryStatus)" }').text.split(' ').map(Number);
    return { battery: percent > 0 ? { percent, plugged: status !== 1 } : null, hot: false };
  },
  // The text goes through the standard input: nothing in it is read as a command.
  alert: (text) => powershell('$t = [Console]::In.ReadToEnd(); Add-Type -AssemblyName System.Windows.Forms; $n = New-Object System.Windows.Forms.NotifyIcon; $n.Icon = [System.Drawing.SystemIcons]::Information; $n.Visible = $true; $n.ShowBalloonTip(5000, "Peer", $t, "Info"); Start-Sleep 5', text),
  secret: { get: () => null, has: () => false, put: no, how: () => INSIDE },
};
