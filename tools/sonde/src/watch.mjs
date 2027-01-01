// WATCHING: what comes and what goes while somebody looks. Cold, it says what is there when it starts: the programs, whom they talk to,
// the doors they keep open, the devices, and the other machines this one has just spoken with. Hot, it looks again and again, and tells
// what changed: a device plugged in, a program started, a new machine at the other end.
//
// It reads what the system tells everybody, listens to no network and asks no machine who it is. What comes and goes between two
// looks is not seen, and it says so.

import { countOf } from './atlas/object.mjs';

export const LONGEST = 3600; const MOST = 2000; const KEPT = 400;
const at = (x) => (x ? `${x.host.includes(':') ? `[${x.host}]` : x.host}:${x.port}` : '');
// Those that are wanted, and all that they started.
const familyOf = (programs, wanted) => { const mine = new Set(programs.filter(wanted).map((p) => p.pid)); for (let more = true; more;) { more = false; for (const p of programs) if (!mine.has(p.pid) && mine.has(p.parent)) { mine.add(p.pid); more = true; } } return mine; };
// `object`: "machine", a name, the number of a process, or process:12, port:3000
export const wantedOf = (object = 'machine') => {
  const text = object.trim(); const pid = /^(?:process:)?(\d{1,10})$/.exec(text)?.[1]; const port = /^port:(\d{1,5})$/.exec(text)?.[1]; if (text === '' || text === 'machine') return { all: true }; if (pid) return { program: (p) => String(p.pid) === pid }; if (port) return { port };
  const low = text.toLowerCase(); return { program: (p) => p.name?.toLowerCase().includes(low) };
};
// One look, as a list of things that have a name of their own → Map(key → { kind, name, of })
const thingsIn = (seen, wanted) => {
  const out = new Map(); const add = (kind, key, name, of = null, more = {}) => { if (out.size < 20_000) out.set(`${kind} ${key}`, { kind, name, of, ...more }); }; const holders = wanted.port ? new Set(seen.talks.filter((t) => t.here?.port === wanted.port && t.state === 'LISTEN').map((t) => t.p?.pid)) : null;
  const mine = wanted.all ? null : familyOf(seen.programs, wanted.program ?? ((p) => holders.has(p.pid))); const ours = (p) => mine === null || (p && mine.has(p.pid)); const who = (p) => (p ? `${p.name} (${p.pid})` : 'a program not told');
  seen.programs.filter((p) => !p.kernel && ours(p)).forEach((p) => add('program', p.pid, `${p.name} (${p.pid})`, seen.programs.find((x) => x.pid === p.parent)?.name ?? null));
  for (const t of seen.talks) { if (!ours(t.p) && !(wanted.port && t.here?.port === wanted.port)) continue; if (t.there) add('connection', `${t.p?.pid}|${t.protocol}|${at(t.there)}|${wanted.port === t.here?.port ? t.here.port : ''}`, at(t.there), who(t.p), { protocol: t.protocol }); else if (t.state === 'LISTEN' || /udp/i.test(t.protocol ?? '')) { if (t.here?.port && t.here.port !== '*') add('door', `${t.p?.pid}|${t.protocol}|${at(t.here)}`, at(t.here), who(t.p), { protocol: t.protocol }); } }
  if (mine) for (const pid of mine) for (const f of seen.files?.get(pid) ?? []) add('file', `${pid}|${f}`, f, who(seen.programs.find((p) => p.pid === pid)));
  if (wanted.all) { seen.devices.forEach((d) => add('device', d.id, d.name, d.kind, { id: d.id, up: d.up })); (seen.neighbours ?? []).forEach((n) => add('machine nearby', `${n.address}|${n.on}`, n.address, n.on)); }
  return out;
};
// What came and what left. A device brings its parts: only the first of them is told, with how many follow.
const changes = (before, after) => {
  const of = (from, to, what) => { const list = [...from].filter(([k]) => !to.has(k)).map(([, x]) => x); const ids = new Set(list.filter((x) => x.kind === 'device').map((x) => x.id)); const parts = new Map(); const top = (x) => { let d = x; for (let n = 0; n < 60 && ids.has(d.up); n += 1) d = from.get(`device ${d.up}`); return d; }; list.filter((x) => x.kind === 'device' && ids.has(x.up)).forEach((x) => { const t = top(x).id; parts.set(t, (parts.get(t) ?? 0) + 1); }); return list.filter((x) => x.kind !== 'device' || !ids.has(x.up)).map(({ id, up, ...x }) => ({ what, ...x, ...(parts.has(id) && { parts: parts.get(id) }) })); };
  return [...of(after, before, 'came'), ...of(before, after, 'left')];
};
const tidy = ({ id, up, ...x }) => x;

// `see()`: one look at the machine, as each atlas gives it (`look.seen`). `tell`: each change, as it is seen.
export const watch = async ({ see, object = 'machine', seconds = 30, every = 1000, now = () => performance.now(), rest = (ms) => new Promise((done) => { setTimeout(done, ms); }), tell = () => {}, until = () => false }) => {
  const wanted = wantedOf(object); const first = now(); const start = thingsIn(await see(), wanted); let last = start; const events = []; let looks = 1; let lost = 0; const ever = new Map(start);
  while (!until() && now() - first < seconds * 1000) {
    await rest(Math.max(50, Math.min(every, seconds * 1000 - (now() - first)))); let next; try { next = thingsIn(await see(), wanted); } catch { lost += 1; continue; } looks += 1;
    for (const c of changes(last, next)) { const e = { after: Math.round((now() - first) / 100) / 10, ...c }; if (events.length < MOST) { events.push(e); tell(e); } } next.forEach((x, k) => { if (!ever.has(k) && ever.size < 50_000) ever.set(k, x); }); last = next;
  }
  const by = (map, kind) => [...map.values()].filter((x) => x.kind === kind).map(tidy); const kinds = ['program', 'connection', 'door', 'file', 'device', 'machine nearby'];
  return { kind: 'watch', object, seconds: Math.round((now() - first) / 100) / 10, looks, lost, start: Object.fromEntries(kinds.map((k) => [k, by(start, k).slice(0, KEPT)]).filter(([, l]) => l.length > 0)), counts: Object.fromEntries(kinds.map((k) => [k, by(start, k).length]).filter(([, n]) => n > 0)), ends: [...new Set(by(ever, 'connection').map((x) => x.name))].slice(0, KEPT), events, found: ever.size > 0 };
};

const NAMES = { program: ['Programs', 'program'], connection: ['Connections', 'connection'], door: ['Doors open to calls', 'door'], file: ['Files open', 'file'], device: ['Devices', 'device'], 'machine nearby': ['Machines nearby, that this one spoke with', 'machine nearby'] };
export const eventText = (e) => `${String(e.after).padStart(6)} s  ${e.what === 'came' ? '+' : '-'} ${NAMES[e.kind][1]}  ${e.name}${e.of ? `, ${e.of}` : ''}${e.parts ? `, with ${countOf(e.parts, 'part')}` : ''}`;
export const watchText = (r, { most = 20, events = true } = {}) => [
  r.found ? `When it started` : `Nothing here is called "${r.object}" or has this number.`, ...Object.entries(r.start).filter(([k]) => k !== 'device' || r.object !== 'machine').flatMap(([k, list]) => ['', `${NAMES[k][0]}: ${r.counts[k]}`, ...list.slice(0, most).map((x) => `  ${x.name}${x.of ? `, ${x.of}` : ''}`), ...(r.counts[k] > most ? [`  … and ${r.counts[k] - most} more: --json gives them`] : [])]), ...(r.counts.device && r.object === 'machine' ? ['', `Devices: ${r.counts.device} parts (sonde scan tells each one)`] : []),
  ...(events ? ['', r.events.length === 0 ? `Nothing came or left in ${r.seconds} s.` : 'What came (+) and what left (-)', ...r.events.map(eventText)] : []), '', `${r.looks} looks in ${r.seconds} s. What came and went between two looks was not seen.`,
].join('\n');
