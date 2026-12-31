// A PROGRAM THAT DOES NOT END WITH THE SESSION. A session that comes through SSH ends with all that it started, even
// detached: only what the management service of Windows starts belongs to none.

import { runner } from '../run.mjs';

// The words of a command as one line, by the rule each Windows program splits it with.
export const lineOf = (words) => words.map((w) => `"${w.replace(/(\\*)"/g, '$1$1\\"').replace(/\\+$/, '$&$&')}"`).join(' ');
const text = (x) => `([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${Buffer.from(x, 'utf8').toString('base64')}')))`;
const script = (line) => `$ErrorActionPreference='Stop';$ProgressPreference='SilentlyContinue';$env:PSModulePath="$PSHOME\\Modules";$PSModuleAutoLoadingPreference='None';
Import-Module Microsoft.PowerShell.Utility,CimCmdlets;
$quiet=New-CimInstance -Namespace root/cimv2 -ClassName Win32_ProcessStartup -ClientOnly -Property @{ShowWindow=[uint16]0;CreateFlags=[uint32]8};
$r=Invoke-CimMethod -Namespace root/cimv2 -ClassName Win32_Process -MethodName Create -Arguments @{CommandLine=${text(line)};ProcessStartupInformation=$quiet};
if($r.ReturnValue -eq 0){[Console]::Out.Write($r.ProcessId)}`;

// → its number, or null when Windows does not let it: it is then started the usual way.
export const outside = (programs, run = runner({ programs })) => (file, words) => {
  const r = run(['powershell', '-EncodedCommand', Buffer.from(script(lineOf([file, ...words])), 'utf16le').toString('base64')]);
  return r.code === 0 && /^[1-9]\d*$/.test(r.out.trim()) ? Number(r.out) : null;
};
