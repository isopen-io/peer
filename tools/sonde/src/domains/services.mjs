// SERVICES: systemd's own list, and start, stop, restart, enable and disable one of them.
//
// A unit is one systemd has just listed, by its exact name. What starts the machine, lets a person in or guards it is
// never touched; what the machine leans on needs its name said again.

import { scriptsOf } from '../board.mjs';
import { fact, group, look, words } from '../facts.mjs';
import { wordsOf } from '../run.mjs';

export const DOES = ['start', 'stop', 'restart', 'enable', 'disable'];
const back = { start: 'stop', stop: 'start', enable: 'disable', disable: 'enable' };
const say = (word, ...more) => ['systemctl', word, ...more];
const ALL = ['--type=service', '--no-legend', '--full'];

const DISKS = 'disks stand on it, and Sonde never touches a mount'; const NETWORK = 'the network';
// WHAT THESE LISTS REST ON. First on names: the ones the common distributions give, so a unit someone wrote or renamed is
// not among them. Then, in kindOf below, on what systemd says each unit comes before and what needs it, whatever its
// name; a unit that says nothing of it is only known by its name. Neither is whole.
//
// Whatever is asked.
const NEVER = [
  [/^systemd-/, 'it is a part of systemd itself'], [/^(initrd|dracut)-/, 'it only works while the machine starts'], [/^modprobe@/, 'it loads a module, and Sonde never does'],
  [/^(debug-shell|emergency|rescue)\./, 'it opens a shell for whoever sits there'], [/getty(-static)?[@.]|^autovt@/, 'it is a console a person signs in on'], [/^user(-runtime-dir)?@/, 'it holds the session of a person'],
  [/^(firewalld|firewall|ufw|nftables|iptables|ip6tables|shorewall[\w-]*|netfilter-persistent|foomuuri[\w-]*|ebtables|arptables|ferm|firehol|ipset|SuSEfirewall2[\w-]*|csf|lfd)[@.]/, 'it is a firewall'],
  [/^(blk-availability|(open-)?iscsi[\w-]*|zfs(-[\w-]+)?|lvm2-[\w-]+|multipath(d|-tools[\w-]*)|mdmonitor[\w-]*|mdadm[\w-]*|dm-event|dmraid(-[\w-]+)?|cryptdisks[\w-]*|stratis(d[\w-]*|-[\w-]+)|drbd(-[\w-]+)?|nbd(-client)?|nvmf-[\w-]+|rbdmap|bcache)[@.]/, DISKS],
];
const LEANS = [
  [/^dbus(-broker)?\./, 'the bus every program speaks through'], [/^(NetworkManager[\w-]*|iwd|connman[\w-]*|dhcpcd[\w-]*|dhclient[\w-]*|networking|network|netctl[\w-]*|netplan[\w-]*|ifup[\w-]*|ifplugd|wicked[\w-]*|pppo?e?|openvswitch[\w-]*|ovs-[\w-]+|ovsdb-server|ovn-[\w-]+|hostapd|teamd)[@.]/, NETWORK], [/^wpa_supplicant[.@]/, 'the wireless network'],
  [/^(tailscaled|zerotier-one|netbird|mullvad[\w-]*|cloudflared|nebula|warp-svc|nordvpnd|protonvpn[\w-]*|expressvpn[\w-]*|openconnect|openfortivpn|vpnc|wireguard[\w-]*)[@.]/, 'a private network a person may have come through'], [/^(wg-quick|openvpn(-client|-server)?|strongswan[\w-]*|ipsec)[@.]/, 'a private network a person may have come through'],
  [/^(gdm3?|sddm|lightdm|lxdm|greetd|ly|xdm|display-manager)\./, 'the screen people sign in on'],
];
const SHELL = /^(sshd?|dropbear)[@.]/;

// Someone came through the remote shell; not knowing counts as yes.
const cameIn = (m) => { const all = m.list('run/systemd/sessions').filter((s) => !s.endsWith('.ref')); return !m.there('run/systemd/sessions') || all.some((s) => m.lines(`run/systemd/sessions/${s}`).includes('REMOTE=1')); };
const ownUnit = (m) => m.lines('proc/self/cgroup').map((l) => l.match(/([^/]+\.service)(\/|$)/)?.[1]).find(Boolean) ?? null;
const never = (unit) => (!unit.endsWith('.service') ? 'only a service can be changed' : /@\.service$/.test(unit) ? 'it is a template, not a service' : NEVER.find(([form]) => form.test(unit))?.[1] ?? null);
const leansOn = (m) => {
  const screen = m.points('etc/systemd/system/display-manager.service')?.split('/').at(-1); const remote = cameIn(m); const own = ownUnit(m);
  return (unit) => (unit === own ? 'Sonde itself runs in it' : unit === screen ? 'the screen people sign in on' : SHELL.test(unit) && remote ? 'the remote shell someone is signed in through' : LEANS.find(([form]) => form.test(unit))?.[1] ?? null);
};

// What a unit says it is there for: the points of the start that systemd documents for it (systemd.special(7)), and the
// mounts that need it. A firewall comes before "network-pre", a manager of the network before "network", what disks
// stand on before "local-fs". What nearly every service says (it comes after them) tells nothing.
const RELATIONS = ['Before', 'RequiredBy', 'WantedBy', 'BoundBy'];
const LOCAL = /^((local-fs|cryptsetup|veritysetup|integritysetup)(-pre)?|swap)\.target$/;
const kindOf = (s) => {
  const before = words(s.Before); const neededBy = RELATIONS.slice(1).flatMap((r) => words(s[r])); const said = [...before, ...neededBy];
  if (said.some((u) => LOCAL.test(u)) || neededBy.some((u) => /\.(mount|swap)$/.test(u))) return { never: DISKS };
  if (before.includes('network-pre.target')) return { never: 'it comes before any network, as a firewall does' };
  if (said.some((u) => /^network(-online)?\.target$/.test(u))) return { leans: NETWORK };
  return said.some((u) => /^remote-fs(-pre)?\.target$/.test(u)) ? { leans: 'the disks of another machine may stand on it' } : {};
};

// Any other state is on its way to one of these.
const SETTLED = ['active', 'inactive', 'failed'];

const rows = (out) => out.split('\n').map((l) => l.trim()).filter(Boolean);
// Units, each as the words after its "=" of these properties: systemd leaves an empty line between two of them.
const shows = (run, properties, units) => { const r = run(say('show', `--property=Id,${properties.join(',')}`, '--', ...units)); return { ...r, units: r.out.split(/\n\s*\n/).map((b) => Object.fromEntries(rows(b).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]))) }; };
const listOf = ({ m, run }) => {
  const loaded = run(say('list-units', ...ALL, '--all', '--plain')); if (loaded.code !== 0) return { why: loaded.why ?? 'it gave no reason', apart: loaded.apart, units: [] };
  const files = run(say('list-unit-files', ...ALL)); const leans = leansOn(m); const all = new Map();
  for (const l of rows(files.out)) { const [unit, starts] = l.split(/\s+/); if (starts !== 'alias' && !unit.endsWith('@.service')) all.set(unit, { unit, description: '', runs: 'inactive', starts }); }
  for (const l of rows(loaded.out)) {
    const [, unit, load, runs, , description] = l.match(/^(\S+)\s+(\S+)\s+(\S+)\s+(\S+)\s*(.*)$/) ?? []; if (!unit?.endsWith('.service') || load === 'not-found') continue;
    // An instance starts the way its template says.
    all.set(unit, { unit, description, runs, starts: load === 'masked' ? 'masked' : all.get(unit)?.starts ?? 'unknown' });
  }
  // Without the second list, a unit that is not in memory is missing here: `lacks` says so.
  return { why: null, lacks: files.code === 0 ? null : files, units: [...all.values()].sort((a, b) => (a.unit < b.unit ? -1 : 1)).map((u) => ({ ...u, leans: leans(u.unit) })) };
};
export const unitsOf = (ctx) => {
  const { why, units: found } = listOf(ctx); if (why || found.length === 0) return { why, units: [] };
  const kinds = new Map(shows(ctx.run, RELATIONS, found.map((u) => u.unit)).units.map((s) => [s.Id, kindOf(s)]));
  const units = found.map((u) => {
    const kind = kinds.get(u.unit) ?? {}; const no = never(u.unit) ?? kind.never ?? null; const masked = u.starts.startsWith('masked');
    return { ...u, leans: no ?? u.leans ?? kind.leans ?? null, may: no ? [] : [...(masked ? [] : u.runs === 'active' ? ['stop', 'restart'] : ['inactive', 'failed'].includes(u.runs) ? ['start'] : []), ...(u.starts === 'enabled' ? ['disable'] : u.starts === 'disabled' ? ['enable'] : [])] };
  });
  return { why: null, units };
};

// One unit, or why systemd said nothing of it.
const showOf = (run, unit) => { const { units: [s], ...r } = shows(run, ['Type', 'RemainAfterExit', 'ActiveState', 'RefuseManualStart', 'RefuseManualStop', ...RELATIONS], [unit]); return r.code === 0 && s?.Id && s.ActiveState ? s : { silent: r }; };
// It ends with 1 for a unit that is not enabled: only its word counts.
const startsOf = (run, unit) => { const r = run(say('is-enabled', '--', unit)); const [word] = words(r.out); return r.code !== null && word ? { word } : { silent: r }; };

const act = (ctx, { unit, do: doing, knows, back: undone }) => {
  const { m, run } = ctx; const no = (...refused) => ({ refused, unit: typeof unit === 'string' ? unit.slice(0, 256) : null });
  if (!DOES.includes(doing)) return no(`"${String(doing).slice(0, 40)}" is not one of ${DOES.join(', ')}`);
  if (typeof unit !== 'string') return no('name a service');
  if (never(unit)) return no(`${unit.slice(0, 256)} stays as it is: ${never(unit)}`);
  // Nothing is known of a machine that does not answer: a way back asks again, where another plan is refused for good.
  const silent = (r) => ({ ...no(`systemd does not answer: ${r.why ?? 'it said nothing of this service'}`), ...(undone && !r.apart ? { later: true } : {}) });
  const list = listOf(ctx); if (list.why) return silent(list);
  const u = list.units.find((x) => x.unit === unit); if (!u && list.lacks) return silent(list.lacks); if (!u) return no(`systemd lists no service ${JSON.stringify(unit.slice(0, 256))}: "sonde services" shows them, by their exact name`);
  const s = showOf(run, unit); if (s.silent) return silent(s.silent); if (s.Id !== unit) return no(`${unit} is another name for ${s.Id}: use that one`);
  // What waits for "Keep it?" was judged when it was done: what systemd ties to the unit since does not keep it from going back.
  const waits = Boolean(undone?.until) && !undone.answered; const kind = kindOf(s); if (kind.never && !waits) return no(`${unit} stays as it is: ${kind.never}`);
  const leans = u.leans ?? kind.leans ?? null;
  const kept = ['enable', 'disable'].includes(doing); const enabled = kept ? startsOf(run, unit) : {}; if (enabled.silent) return silent(enabled.silent); const starts = enabled.word ?? null; const runs = s.ActiveState;
  // Sonde did not see how that change ended: going back is asked of systemd whatever is true now, once it can take it.
  const unsure = ['unknown', 'interrupted'].includes(undone?.state);
  if (unsure && doing === 'start' && runs === 'deactivating') return { ...no(`${unit} is still stopping: try again in a moment`), later: true };
  // Only a state that is settled says whether someone else changed it.
  if (undone && !unsure && !kept && !SETTLED.includes(runs)) return { ...no(`${unit} is "${runs}" just now: try again in a moment`), later: true };
  if (undone && !unsure && (kept ? starts : runs) === undone.was) return { ...no(`${unit} is already ${undone.was}, as it was before`), asWas: true };
  if (undone && !unsure && (kept ? starts : runs) !== undone.now) return no(`${unit} is ${kept ? starts : runs} now, and Sonde left it ${undone.now}: someone changed it since`);
  if (kept && !['enabled', 'disabled'].includes(starts)) return no(`${unit} is "${starts}": it does not start by being enabled`);
  if (!unsure && doing === (starts === 'enabled' ? 'enable' : starts === 'disabled' ? 'disable' : null)) return no(`${unit} is already ${starts}`);
  if (!kept && !unsure && !SETTLED.includes(runs)) return no(`${unit} is "${runs}" just now: try again in a moment`);
  if (!unsure && doing === 'start' && runs === 'active') return no(`${unit} already runs`);
  if (!unsure && ['stop', 'restart'].includes(doing) && runs !== 'active') return no(`${unit} does not run`);
  if (u.starts.startsWith('masked')) return no(`${unit} is masked: someone chose that it never runs`);
  if ((doing === 'start' && s.RefuseManualStart === 'yes') || (['stop', 'restart'].includes(doing) && s.RefuseManualStop === 'yes')) return no(`${unit} lets nobody ${doing} it by hand`);
  if (knows !== undefined && knows !== unit) return no(`you confirmed ${JSON.stringify(knows)}, and the service is ${unit}`);
  if (leans && ['stop', 'restart', 'disable'].includes(doing) && knows !== unit) return { ...no(`the machine leans on it: ${leans}`), risky: true, confirm: unit };

  // What runs once has no way back, unless systemd counts it as running afterwards: a VPN or a network is often that.
  const once = !kept && s.Type === 'oneshot' && s.RemainAfterExit !== 'yes'; const undoable = doing !== 'restart' && !once;
  const setting = doing === 'restart' ? null : `service.${unit}.${kept ? 'starts' : 'runs'}`; const was = kept ? starts : runs; const now = { start: 'active', stop: 'inactive', restart: 'active', enable: 'enabled', disable: 'disabled' }[doing];
  const command = say(doing, '--', unit); const read = () => (kept ? startsOf(run, unit).word : showOf(run, unit).ActiveState) ?? null;
  return {
    verb: 'service', do: doing, unit, setting, name: u.description || unit, was, value: now, writes: [], command: wordsOf(command), leans: leans ? [leans] : [],
    undoable, undoWhy: undoable ? null : doing === 'restart' ? 'a restart has no way back' : 'it runs once each time it starts: what it did is done', holding: undoable, lasts: kept ? 'kept' : 'until restart',
    entry: { verb: 'service', domain: 'services', setting, unit, do: doing, was, now, confirm: unit, ...(undoable ? {} : { undoable: false }) },
    act: () => {
      const r = run(command); const got = read();
      // No answer in time, or a state on its way to another: it may still happen, so it is held and can be undone.
      if (got === null) return { state: 'unknown', why: r.why ?? 'systemd did not say what became of it' };
      if (got !== now && (r.pending || (!kept && !SETTLED.includes(got)))) return { state: 'unknown', why: r.why ?? `${unit} is still "${got}"` };
      if (r.pending && doing === 'restart') return { state: 'unknown', why: r.why };
      if (r.code !== 0 && (got !== now || doing === 'restart')) throw new Error(r.why); return got === now ? {} : { now: got };
    },
    after: () => ({ now: read() ?? 'unknown' }),
  };
};

export default {
  id: 'services', order: 70, sets: true, name: 'Services', summary: 'What runs in the background, and what starts with the machine',
  acts: { service: act },
  backwards: (a, knows) => ({ verb: 'service', unit: a.unit, do: back[a.do], knows, back: a }),
  read: (ctx) => {
    const { why, units } = unitsOf(ctx); const failed = units.filter((u) => u.runs === 'failed');
    return {
      services: units,
      groups: [group('count', 'In this machine', why ? [fact('systemd', 'systemd', 'no answer', { kind: 'state', detail: why })] : [
        fact('running', 'Running', units.filter((u) => u.runs === 'active').length), fact('starting', 'Start with the machine', units.filter((u) => u.starts === 'enabled').length),
        fact('failed', 'Failed', failed.length, { kind: 'state', state: failed.length > 0 ? 'bad' : 'good' }),
      ]), ...(why ? [scriptsOf(ctx.m)].filter(Boolean) : [])],
      attention: failed.map((u) => look(`${u.description || u.unit} failed: journalctl -u ${u.unit} says why`, `service.${u.unit}.runs`)),
    };
  },
};
