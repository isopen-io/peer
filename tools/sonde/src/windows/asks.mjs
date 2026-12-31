// WHAT WINDOWS IS ASKED. The answers must not depend on its language: objects from its own management classes, as JSON,
// and of the older programs only the numbers.
//
// Windows PowerShell is on every Windows machine, and Get-CimInstance needs no script file, so nothing here depends on
// what the machine lets scripts do. Every class is asked apart: one that is missing, or that wants an administrator,
// leaves the others.

import { jsonIn, linesIn } from '../telling.mjs';

// Its modules are named and no others are looked for: with none of the person's own surroundings, it would read all that
// is installed again at each question.
const BEGIN = `$ErrorActionPreference='Stop';$ProgressPreference='SilentlyContinue';$env:PSModulePath="$PSHOME\\Modules";$PSModuleAutoLoadingPreference='None';
Import-Module Microsoft.PowerShell.Utility,Microsoft.PowerShell.Management,CimCmdlets;[Console]::OutputEncoding=New-Object Text.UTF8Encoding $false;
function Read-Class($n,$c,$p){try{,@(Get-CimInstance -Namespace $n -ClassName $c -Property $p|Select-Object $p)}catch{$null}}
function Read-Query($n,$q,$p){try{,@(Get-CimInstance -Namespace $n -Query $q|Select-Object $p)}catch{$null}}
function Read-Key($k,$p){try{Get-ItemProperty -LiteralPath $k|Select-Object $p}catch{$null}}
$v='root/cimv2';$n='root/StandardCimv2';$s='root/Microsoft/Windows/Storage';
`;
// A list of words, never a shell: the script is one word of it, in the form PowerShell takes.
export const script = (parts) => ['powershell', '-EncodedCommand', Buffer.from(`${BEGIN}ConvertTo-Json -Compress -Depth 4 @{${Object.entries(parts).map(([k, v]) => `${k}=(${v})`).join(';')}}`, 'utf16le').toString('base64')];
export const from = (space, name, properties) => `Read-Class ${space} '${name}' ${properties.split(' ').map((p) => `'${p}'`).join(',')}`;
const kept = (key, properties) => `Read-Key 'HKLM:\\${key}' ${properties.split(' ').map((p) => `'${p}'`).join(',')}`;

export const SYSTEM = script({
  os: from('$v', 'Win32_OperatingSystem', 'Caption BuildNumber LastBootUpTime OSArchitecture'), cs: from('$v', 'Win32_ComputerSystem', 'Name Manufacturer Model NumberOfLogicalProcessors TotalPhysicalMemory Domain PartOfDomain HypervisorPresent'),
  cpu: from('$v', 'Win32_Processor', 'Name NumberOfCores MaxClockSpeed'), bios: from('$v', 'Win32_BIOS', 'Manufacturer SMBIOSBIOSVersion ReleaseDate'), sticks: from('$v', 'Win32_PhysicalMemory', 'DeviceLocator Capacity Speed'),
  version: kept('SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion', 'DisplayVersion CurrentBuildNumber UBR InstallationType'), secure: kept('SYSTEM\\CurrentControlSet\\Control\\SecureBoot\\State', 'UEFISecureBootEnabled'),
  admin: '([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole(544)',
});
export const DEVICES = script({ all: from('$v', 'Win32_PnPEntity', 'Name Manufacturer PNPClass DeviceID Service ConfigManagerErrorCode'), drivers: from('$v', 'Win32_SystemDriver', 'Name DisplayName State StartMode') });
export const VERSIONS = script({ all: from('$v', 'Win32_PnPSignedDriver', 'DeviceID DriverVersion DriverProviderName IsSigned') });
export const NETWORK = script({
  adapters: from('$n', 'MSFT_NetAdapter', 'Name InterfaceDescription InterfaceIndex InterfaceOperationalStatus Speed Virtual Hidden NdisPhysicalMedium DriverName PnPDeviceID'),
  traffic: from('$n', 'MSFT_NetAdapterStatisticsSettingData', 'Name ReceivedBytes SentBytes ReceivedPacketErrors OutboundPacketErrors'), addresses: from('$n', 'MSFT_NetIPAddress', 'InterfaceIndex IPAddress PrefixLength'),
  routes: `Read-Query $n "SELECT * FROM MSFT_NetRoute WHERE DestinationPrefix='0.0.0.0/0' OR DestinationPrefix='::/0'" 'InterfaceIndex','NextHop','RouteMetric','DestinationPrefix'`, dns: from('$n', 'MSFT_DNSClientServerAddress', 'InterfaceIndex ServerAddresses'),
});
export const STORAGE = script({ disks: from('$s', 'MSFT_PhysicalDisk', 'DeviceId FriendlyName MediaType BusType Size HealthStatus'), volumes: from('$s', 'MSFT_Volume', 'DriveLetter FileSystem FileSystemLabel Size SizeRemaining HealthStatus DriveType'), swap: from('$v', 'Win32_PageFileUsage', 'Name AllocatedBaseSize CurrentUsage') });
export const SERVICES = script({ all: from('$v', 'Win32_Service', 'Name DisplayName State StartMode ExitCode DelayedAutoStart') });
export const POWER = script({
  batteries: from('$v', 'Win32_Battery', 'DeviceID Name EstimatedChargeRemaining BatteryStatus'), full: from("'root/wmi'", 'BatteryFullChargedCapacity', 'FullChargedCapacity'), made: from("'root/wmi'", 'BatteryStaticData', 'DesignedCapacity'), cycles: from("'root/wmi'", 'BatteryCycleCount', 'CycleCount'),
  zones: from('$v', 'Win32_PerfFormattedData_Counters_ThermalZoneInformation', 'Name HighPrecisionTemperature Temperature'),
});
export const SAFETY = script({ firewall: from('$n', 'MSFT_NetFirewallProfile', 'Name Enabled'), defender: from("'root/Microsoft/Windows/Defender'", 'MSFT_MpComputerStatus', 'AntivirusEnabled RealTimeProtectionEnabled'), products: from("'root/SecurityCenter2'", 'AntiVirusProduct', 'displayName productState'), locks: from("'root/cimv2/Security/MicrosoftVolumeEncryption'", 'Win32_EncryptableVolume', 'DriveLetter ProtectionStatus') });

const POWERCFG = ['SUB_VIDEO', 'SUB_SLEEP'].map((group) => ['powercfg', '/query', 'SCHEME_CURRENT', group]);
export const PLANS = ['powercfg', '/list'];
// Its number grows by one at each start.
export const BOOT = ['reg', 'query', 'HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Memory Management\\PrefetchParameters', '/v', 'BootId'];
export const LINKS = ['netsh', 'interface', 'ipv4', 'show', 'interfaces']; export const COUNTS = ['netsh', 'interface', 'ipv4', 'show', 'subinterfaces'];

const MINUTE = 60_000;
export const ASKS = [
  { words: SYSTEM, every: 30 * MINUTE }, { words: BOOT, every: Infinity }, { words: VERSIONS, every: 60 * MINUTE }, { words: DEVICES, every: MINUTE }, { words: STORAGE, every: MINUTE }, { words: SAFETY, every: MINUTE },
  { words: NETWORK, every: 30_000, tells: ['netsh'], sure: true }, { words: SERVICES, every: 20_000 }, { words: POWER, every: 30_000 }, ...[...POWERCFG, PLANS, LINKS].map((words) => ({ words, every: 10_000, sure: true })), { words: COUNTS, every: 1500 },
];
// → the parts of a script's answer, each a list; null for one that this machine does not give.
export const parts = (text) => { const all = jsonIn(text); return Object.fromEntries(Object.entries(all !== null && typeof all === 'object' && !Array.isArray(all) ? all : {}).map(([k, v]) => [k, v === null ? null : [v].flat().filter((x) => x !== null)])); };

// Each setting of powercfg starts with its number and a name in brackets, and ends with two values: on mains, then on
// battery. The words around them are in the language of Windows.
const powerIn = (text) => {
  const all = new Map(); let id = null;
  for (const line of linesIn(text)) {
    const named = line.match(/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\s+\(.*\)$/)?.[1]; const value = line.match(/:\s*0x([0-9a-f]{8})$/)?.[1];
    if (named) { id = named; all.set(id, []); } else if (id && value) all.get(id).push(parseInt(value, 16));
  }
  return new Map([...all].filter(([, v]) => v.length >= 2).map(([k, v]) => [k, { ac: v.at(-2), dc: v.at(-1) }]));
};
const video = (text) => powerIn(text); const sleep = (text) => powerIn(text);
export const powerValues = (say) => new Map([...say(POWERCFG[0], video), ...say(POWERCFG[1], sleep)]);
// The plans, with a star after the one in use.
export const plansIn = (text) => linesIn(text).map((l) => l.match(/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\s+\((.*)\)\s*(\*?)$/)).filter(Boolean).map(([, id, name, star]) => ({ id, name, used: star === '*' }));
// "Idx Met MTU State Name": the first three are numbers in any language.
export const linksIn = (text) => new Map(linesIn(text).map((l) => l.match(/^(\d+)\s+(\d+)\s+(\d+)\s+\S+\s+(\S.*)$/)).filter(Boolean).map(([, id, , mtu, name]) => [Number(id), { mtu, name }]));
// "MTU MediaSenseState Bytes-in Bytes-out Interface".
export const countsIn = (text) => new Map(linesIn(text).map((l) => l.match(/^(\d+)\s+\d+\s+(\d+)\s+(\d+)\s+(\S.*)$/)).filter(Boolean).map(([, , received, sent, name]) => [name, { received: Number(received), sent: Number(sent) }]));
export const bootIn = (text) => { const n = text.match(/REG_DWORD\s+(0x[0-9a-f]+)/i)?.[1]; return n ? `windows-${parseInt(n, 16)}` : null; };
export const dateIn = (x) => { const n = String(x ?? '').match(/Date\((-?\d+)/)?.[1]; return n === undefined ? null : new Date(Number(n)); };
