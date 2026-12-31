// ON A REAL MACHINE: what Sonde says of it, next to what other programs say of the same thing. "node
// test/machines/prove.mjs" only reads. With --change, as root or administrator, it also changes a harmless value, looks
// at it with another program, and takes it back; then it changes the network and is stopped at once, to see that what
// was there comes back by itself. It ends with 1 when two of them do not agree.
import { spawn, spawnSync } from 'node:child_process';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const BIN = fileURLToPath(new URL('../../bin/sonde.mjs', import.meta.url));
const sonde = (...words) => spawnSync(process.execPath, [BIN, ...words], { encoding: 'utf8', maxBuffer: 64 * 1024 ** 2, stdio: ['ignore', 'pipe', 'pipe'], timeout: 180_000 });
const other = (program, ...words) => { const r = spawnSync(program, words, { encoding: 'utf8', maxBuffer: 64 * 1024 ** 2, timeout: 120_000 }); return r.error ? '' : r.stdout.trim(); };
const shell = (text) => other('powershell', '-NoProfile', '-Command', text);
const n = (text, form = /(\d+)/) => { const x = String(text).match(form)?.[1]; return x === undefined ? null : Number(x); };
const near = (part) => (a, b) => a !== null && b !== null && Math.abs(a - b) <= Math.abs(b) * part; const same = (a, b) => a === b;
const GiB = 1024 ** 3;

const scan = () => { const read = sonde('scan', '--json'); try { return JSON.parse(read.stdout); } catch { console.log(read.stdout, read.stderr); process.exit(1); } };
let s = scan(); const up = () => s.networks.filter((x) => x.state === 'up').map((x) => x.id);
const fact = (domain, id) => s.domains.find((d) => d.id === domain)?.groups.flatMap((g) => g.facts).find((f) => f.id === id)?.value ?? null;

const LINES = {
  linux: () => [
    ['kernel', s.machine.kernel, other('uname', '-r'), same], ['threads', s.machine.cores, n(other('nproc', '--all')), same], ['memory', s.machine.memory.total, n(other('free', '-b'), /Mem:\s+(\d+)/), near(0.01)],
    ['name', s.machine.name, other('uname', '-n'), same], ['first disk', s.disks[0]?.bytes ?? null, n(other('lsblk', '-bdno', 'SIZE', `/dev/${s.disks[0]?.id}`)), same],
    ['room of /', fact('storage', 'mount./'), n(other('df', '--output=pcent', '/'), /(\d+)%/), (a, b) => Math.abs(a - b) <= 1], ['the way out', String(fact('network', 'route')).split(' ').at(-1), other('ip', 'route', 'show', 'default').match(/dev (\S+)/)?.[1], same],
  ],
  darwin: () => { const info = other('hostinfo'); return [
    ['version', s.machine.kernel, `${other('sw_vers', '-productVersion')} (${other('sw_vers', '-buildVersion')})`, same], ['threads', s.machine.cores, n(info, /(\d+) processors? (?:are|is) logically/), same], ['memory', s.machine.memory.total, n(info, /available: ([\d.]+) giga/) * GiB, near(0.01)],
    ['darwin', fact('kernel', 'darwin'), `Darwin ${other('uname', '-r')}`, same], ['first disk', s.disks[0]?.bytes ?? null, n(other('diskutil', 'info', s.disks[0]?.id ?? 'disk0'), /Disk Size:.*\((\d+) Bytes\)/), same],
    ['room of /', fact('storage', 'mount./'), (() => { const [total, , free] = other('df', '-k', '/').split('\n').at(-1).trim().split(/\s+/).slice(1).map(Number); return Math.round(((total - free) / total) * 100); })(), (a, b) => Math.abs(a - b) <= 1],
    ['the way out', String(fact('network', 'route')).split(' ').at(-1), other('netstat', '-rnf', 'inet').match(/^default\s+\S+\s+\S+\s+(\S+)/m)?.[1], same], ['services at work', s.services.filter((u) => u.runs === 'active').length > 50, true, same], ['an address', other('ipconfig', 'getifaddr', up()[0] ?? 'en0') !== '' && JSON.stringify(s.domains).includes(other('ipconfig', 'getifaddr', up()[0] ?? 'en0')), true, same],
  ]; },
  win32: () => [
    ['version', s.machine.kernel?.match(/\((.*)\)/)?.[1], other('cmd', '/c', 'ver').match(/10\.0\.([\d.]+)/)?.[1], same], ['threads', s.machine.cores, n(process.env.NUMBER_OF_PROCESSORS), same], ['memory', s.machine.memory.total, n(shell('(New-Object -ComObject Shell.Application).GetSystemInformation("PhysicalMemoryInstalled")')), near(0.03)],
    ['name', s.machine.name.toLowerCase(), other('hostname').toLowerCase(), same], ['devices', s.devices.length, n(shell('@(Get-PnpDevice -PresentOnly).Count')), near(0.05)], ['services', s.services.length, n(shell('@(Get-Service).Count')), near(0.05)],
    ['services at work', s.services.filter((u) => u.runs === 'active').length, n(shell('@(Get-Service | Where-Object Status -eq Running).Count')), near(0.1)], ['disks', s.disks.length, n(shell('@(Get-Disk).Count')), same],
    ['room of C:', fact('storage', 'mount.C:'), n(shell('$d=[IO.DriveInfo]"C"; [math]::Round(($d.TotalSize-$d.AvailableFreeSpace)/$d.TotalSize*100)')), (a, b) => Math.abs(a - b) <= 1], ['the way out', String(fact('network', 'route')).split(' through ').at(-1), shell('(Get-NetRoute 0.0.0.0/0 | Sort-Object RouteMetric)[0].InterfaceAlias'), same],
    ['interfaces', s.networks.length, n(shell('@(Get-NetAdapter).Count')), same],
  ],
};
// [what, setting, another value, the program that says what is true]
const CHANGES = {
  linux: ['kernel.swappiness', (now) => (now === 42 ? 43 : 42), () => n(other('cat', '/proc/sys/vm/swappiness'))],
  darwin: ['power.displaysleep.ac', (now) => (now === 7 ? 8 : 7), () => n(other('pmset', '-g', 'custom'), /AC Power:[^]*? displaysleep\s+(\d+)/)],
  win32: ['power.screen.ac', (now) => (now === 7 ? 8 : 7), () => n(shell('(Get-ItemProperty "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Power\\User\\PowerSchemes\\$((Get-ItemProperty HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Power\\User\\PowerSchemes).ActivePowerScheme)\\7516b95f-f776-4464-8c53-06167f40cc99\\3c0bc021-c8a8-4e07-a973-6b14cbcb2b7e").ACSettingIndex')) / 60],
};
const changes = () => {
  const [id, next, truth] = CHANGES[process.platform]; const before = s.settings[id]?.value; const wanted = next(before);
  const did = sonde('set', id, String(wanted), '--apply'); const middle = truth(); const back = sonde('undo', '--apply'); const after = truth();
  console.log(did.stdout, did.stderr, back.stdout, back.stderr);
  return [[`${id} changed`, wanted, middle, same], [`${id} back`, before, after, same]];
};
const MTU = {
  linux: (name) => n(other('cat', `/sys/class/net/${name}/mtu`)), darwin: (name) => n(other('networksetup', '-getMTU', name), /Active MTU: (\d+)/),
  win32: (index) => n(shell(`(Get-NetIPInterface -InterfaceIndex ${index} -AddressFamily IPv4).NlMtu`)),
};
// Its input stays open: one that is closed is a no, and Sonde would put the value back at once.
// On Windows it runs in a session that ends all it started, as one that comes through SSH does.
const inSession = process.platform === 'win32' ? ['powershell', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', fileURLToPath(new URL('session.ps1', import.meta.url)), process.execPath] : [process.execPath];
const left = () => (process.platform === 'win32' ? n(shell('@(Get-CimInstance Win32_Process -Filter "Name=\'node.exe\'" | Where-Object CommandLine -match "sonde\.mjs").Count')) : 0);
// The way to the network, changed by a Sonde that is gone before anybody answers.
const lost = async () => {
  const x = Object.values(s.settings).find((y) => y.id.startsWith('network.mtu.') && y.risk); if (!x) return [];
  const name = x.id.slice('network.mtu.'.length); const truth = () => MTU[process.platform](name); const other = x.value === 1400 ? 1392 : 1400; let text = '';
  const [program, ...before] = inSession; const child = spawn(program, [...before, BIN, 'set', x.id, String(other), '--i-know', name, '--apply'], { stdio: [process.platform === 'win32' ? 'ignore' : 'pipe', 'pipe', 'inherit'] });
  const gone = new Promise((done) => { child.on('exit', done); }); await new Promise((done) => { child.stdout.on('data', (d) => { text += d; if (/Keep it\?/.test(text)) done(); }); gone.then(done); setTimeout(done, 40_000).unref(); });
  const middle = truth(); child.kill('SIGKILL'); await gone; await wait(1000); const still = left(); console.log(text);
  const from = Date.now(); while (truth() !== x.value && Date.now() - from < 90_000) await wait(2000);
  return [[`${x.id} changed`, other, middle, same], ['of the Sonde that changed it, still at work', 0, still, same], [`${x.id} back, ${Math.round((Date.now() - from) / 1000)} s after Sonde was stopped`, x.value, truth(), same]];
};
const differs = ([, own, others, agree]) => !agree(own, others);
let looked = LINES[process.platform]();
// A machine changes while it is looked at: a device comes, a service ends. Only what still differs the second time counts.
if (looked.some(differs)) { console.log('Looked at again:', looked.filter(differs).map(([what, own, others]) => `${what}: Sonde ${own}, other ${others}`).join('; ')); await wait(3000); s = scan(); looked = LINES[process.platform](); }
// What the atlas says, with what others count of the same. Programs come and go: a few more or less is the same.
const explored = () => {
  const said = sonde('report', '--json'); let all = null; try { all = JSON.parse(said.stdout).explored; } catch { console.log(said.stdout.slice(0, 2000), said.stderr); return [['the report', 'it cannot be read', '', same]]; }
  const refused = Object.entries(all).filter(([, o]) => o.refused); const many = { linux: () => n(other('sh', '-c', 'ls -d /proc/[0-9]* | wc -l')), darwin: () => other('ps', '-axo', 'pid=').split('\n').length, win32: () => n(shell('@(Get-Process).Count')) }[process.platform]();
  const memory = all.memory.parts?.reduce((t, p) => t + p.weights.bytes, 0) ?? 0; return [['parts of the atlas that could not be read', refused.map(([k, o]) => `${k}: ${o.refused}`).join('; ') || 'none', 'none', same], ['processes', all.processes.facts?.find((f) => f.id === 'count')?.value ?? null, many, near(0.15)], ['the memory, zone by zone', memory, s.machine.memory.total, near(0.1)], ['devices of the atlas', (all.devices.parts?.length ?? 0) > 1, true, same]];
};
const lines = [...looked, ...explored(), ...(process.argv.includes('--change') ? [...changes(), ...await lost()] : [])]; let wrong = 0;
for (const line of lines) { const [what, own, others] = line; const ok = !differs(line); wrong += ok ? 0 : 1; console.log(`${ok ? 'same ' : 'DIFFERS'}  ${what}: Sonde ${own}, other ${others}`); }
process.exitCode = wrong > 0 ? 1 : 0;
