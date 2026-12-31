// THE INVENTED MACHINES' INSIDE: a few objects that lead to each other, and a terminal that runs nothing.
//
// It answers like src/interfaces/machine/machine.mjs. Nothing is read from this machine, and no command is ever run on it: what
// Sonde shows is its own made-up laptop, a folder of files that is made for this and taken away at the end.

import { randomBytes } from 'node:crypto';
import { bodyOf, refuse } from '../api.mjs';
import { APP } from '../../host.mjs';
import { answering, calledBy, closedWords, onlyRead, partsFor, WORDS } from '../machine/machine.mjs';
import { openHere } from './console-rules.mjs';

const GB = 2 ** 30; const MB = 2 ** 20;
const SPACE = { id: 'bytes', name: 'Space', unit: 'bytes' }; const HELD = { id: 'bytes', name: 'Memory', unit: 'memory' }; const WAYS = { id: 'count', name: 'Ways in', unit: null };
// key: [name, kind, what, above, measure, { a part: its weight }, [facts], [[door, [keys]]]]
const THINGS = {
  machine: ['This machine', 'machine', 'Four ways in. They all meet.', null, WAYS, { processes: 1, memory: 1, files: 1, devices: 1 }, [['Memory in use', 31 * GB, 'memory', 48 * GB], ['Disk in use', 612 * GB, 'bytes', 994 * GB]], [['Working most now', ['process:812', 'process:640']]]],
  processes: ['Processes', 'world', '5 processes, by the application they belong to', 'machine', HELD, { 'process:812': 21 * GB, 'process:640': 3 * GB, 'process:655': 900 * MB, 'process:1': 40 * MB }, [['Processes', 5, null]], []],
  'process:812': ['llama-server', 'process', 'The model that Peer runs here', 'processes', HELD, {}, [['Memory', 21 * GB, 'memory'], ['Threads', 14, null]], [['Started by', ['process:640']], ['Its folder', ['path:/models']]]],
  'process:640': ['peer', 'process', 'The loop of Peer', 'processes', HELD, {}, [['Memory', 3 * GB, 'memory']], [['Started', ['process:812', 'process:655']]]],
  'process:655': ['node', 'process', 'The tests of the shop', 'processes', HELD, {}, [['Memory', 900 * MB, 'memory']], [['Started by', ['process:640']], ['Its folder', ['path:/work/shop']]]],
  'process:1': ['init', 'process', 'The first process', 'processes', HELD, {}, [['Memory', 40 * MB, 'memory']], []],
  memory: ['Memory', 'memory', 'What holds it now', 'machine', HELD, { 'zone:apps': 26 * GB, 'zone:free': 17 * GB, 'zone:system': 5 * GB }, [['Fitted', 48 * GB, 'memory']], [['Holding the most', ['process:812']]]],
  'zone:apps': ['Programs', 'zone', 'What the programs hold', 'memory', HELD, { 'process:812': 21 * GB, 'process:640': 3 * GB, 'process:655': 900 * MB }, [], []],
  'zone:free': ['Free', 'zone', 'Given to whoever asks first', 'memory', HELD, {}, [['Room', 17 * GB, 'memory']], []],
  'zone:system': ['System', 'zone', 'What the system keeps for itself', 'memory', HELD, {}, [['Room', 5 * GB, 'memory']], []],
  files: ['Files', 'folder', 'The folders that Peer works in', 'machine', SPACE, { 'path:/models': 540 * GB, 'path:/work': 72 * GB }, [], [['Lives on', ['device:disk']]]],
  'path:/models': ['models', 'folder', 'Folder', 'files', SPACE, { 'path:/models/writer.gguf': 380 * GB, 'path:/models/reviewer.gguf': 160 * GB }, [['Room it takes', 540 * GB, 'bytes']], [['Open in', ['process:812']]]],
  'path:/models/writer.gguf': ['writer.gguf', 'file', 'File', 'path:/models', SPACE, {}, [['Size', 380 * GB, 'bytes']], [['Open in', ['process:812']]]],
  'path:/models/reviewer.gguf': ['reviewer.gguf', 'file', 'File', 'path:/models', SPACE, {}, [['Size', 160 * GB, 'bytes']], []],
  'path:/work': ['work', 'folder', 'Folder', 'files', SPACE, { 'path:/work/shop': 61 * GB, 'path:/work/handbook': 11 * GB }, [], []],
  'path:/work/shop': ['shop', 'folder', 'Folder', 'path:/work', SPACE, {}, [['Room it takes', 61 * GB, 'bytes']], [['Open in', ['process:655']]]],
  'path:/work/handbook': ['handbook', 'folder', 'Folder', 'path:/work', SPACE, {}, [['Room it takes', 11 * GB, 'bytes']], []],
  devices: ['Devices', 'device', 'What is fitted', 'machine', WAYS, { 'device:disk': 1, 'device:screen': 1 }, [], []],
  'device:disk': ['Disk', 'device', 'Solid state', 'devices', WAYS, {}, [['Size', 994 * GB, 'bytes']], [['Holds', ['files']]]],
  'device:screen': ['Screen', 'device', '27 inches', 'devices', WAYS, {}, [], []],
};
const NOTHING = { kind: 'none', what: 'There is no such object in this invented machine', road: [], measures: [], parts: [], rest: null, count: 0, doors: [], facts: [], notes: [], counting: false, live: false };
const named = (key) => ({ key, name: THINGS[key][0], kind: THINGS[key][1] });
const roadOf = (key) => { const up = THINGS[key][3]; return up ? [...roadOf(up), { key: up, name: THINGS[up][0] }] : []; };
const thing = (key) => {
  if (!Object.hasOwn(THINGS, key)) return { key, name: 'It is not there', ...NOTHING };
  const [name, kind, what, , measure, parts, facts, doors] = THINGS[key]; const weigh = Object.entries(parts);
  return {
    key, name, kind, what, road: roadOf(key), measures: weigh.length > 0 ? [measure] : [], parts: weigh.map(([k, n]) => ({ ...named(k), weights: { [measure.id]: n }, about: THINGS[k][2], ...(key === 'machine' && { inside: Object.entries(THINGS[k][5]).map(([x, n]) => ({ name: THINGS[x][0], weight: n, zone: x === 'zone:free' ? 'free' : null })) }) })), rest: null, count: weigh.length,
    doors: doors.map(([word, keys]) => ({ name: word, why: null, count: keys.length, items: keys.map((k) => ({ ...named(k), about: THINGS[k][2], times: 1 })) })), facts: facts.map(([n, value, unit, of]) => ({ id: n, name: n, value, unit, ...(of && { of }) })), notes: [], counting: false, live: false,
  };
};

const SAYS = { help: 'Invented commands: help, ls, whoami, uname, exit', ls: '\x1b[1;34mmodels\x1b[0m  \x1b[1;34mwork\x1b[0m  notes.txt', uname: 'Invented' };
const EVERY = ['devices', 'kernel', 'power', 'storage', 'network', 'services'];
const made = new Map();
const laptopOf = (name) => {
  if (!made.has(name)) made.set(name, (async () => {
    const from = (f) => import(new URL(`examples/sonde/src/${f}`, `file://${APP}/`).href); const [{ alive, kernel, madeUp, makeDemo }, { deskOf }, { machineAt }, { LINUX }] = await Promise.all(['demo.mjs', 'desk.mjs', 'root.mjs', 'systems.mjs'].map((f) => from(f)));
    const demo = makeDemo(); process.on('exit', demo.leave); const m = machineAt(demo.root); setInterval(alive(m.base), 2000).unref();
    return deskOf(m, { system: LINUX, demo: true, played: kernel(m.base), ...madeUp(), words: WORDS, explores: true, more: { command: 'sonde' } });
  })());
  return made.get(name);
};
export const demoMachine = ({ clock, wait, may, allow, note, linkOf }) => {
  const terms = new Map(); const holds = answering(clock); let explore = null; const sleep = (ms) => new Promise((done) => { setTimeout(done, ms); });
  const say = (t, text) => { t.out = Buffer.concat([t.out, Buffer.from(text)]); }; const ask = (t) => say(t, `\x1b[32m${t.user}@${t.on}\x1b[0m ~ ${t.admin ? '#' : '$'} `);
  const line = (t) => { const typed = t.typed.trim(); t.typed = ''; say(t, '\r\n'); if (typed === 'exit') { t.ended = 0; return; } if (typed) say(t, `${typed === 'whoami' ? t.user : SAYS[typed] ?? `${typed.split(' ')[0]}: this terminal is invented, and runs nothing. Try "help"`}\r\n`); ask(t); };
  const typed = (t, text) => { for (const c of text) { if (c === '\r') line(t); else if (c === '\x7f') { if (t.typed) { t.typed = t.typed.slice(0, -1); say(t, '\b \b'); } } else if (c === '\x03') { t.typed = ''; say(t, '^C\r\n'); ask(t); } else if (c >= ' ') { t.typed += c; say(t, c); } if (t.ended !== null) return; } };
  return async (caller, request, url, gone, i, [head, id, end]) => {
    may(caller, head); const right = head; const link = linkOf(i); if (link && !link.may.includes(right)) refuse(403, `the link to ${i.name} does not give "${right}": on that machine, invite this instance again, with "--may ${[...link.may, right].join(',')} --projects all"`);
    if (!openHere(right, { ...i.opens, write: i.write })) refuse(403, `${i.name}: ${closedWords(right, { write: i.write })}`);
    if (head === 'machine' && id !== undefined) {
      if (end !== undefined || !['state', 'plan', 'change'].includes(id)) refuse(404, 'no such address'); const wanted = id === 'state' ? 'GET' : 'POST'; if (request.method !== wanted) refuse(405, wanted);
      const s = await laptopOf(i.name); const parts = partsFor(caller, { change: EVERY, write: i.write && (!link || link.may.includes('control')) }); s.tick();
      if (id === 'state') { const state = s.state(parts); const named = { ...state, machine: { ...state.machine, name: i.name } };
        // Explore does not read Windows: the other invented machines have it, with the objects of the list above.
        if (i.os !== 'windows') { explore ??= (await import(new URL('examples/sonde/src/domains/explore.mjs', `file://${APP}/`).href)).default; const [first, ...rest] = named.domains; named.domains = [first, { id: 'explore', name: explore.name, summary: explore.summary, groups: [], attention: [], may: false }, ...rest]; } return [200, parts.length > 0 ? named : onlyRead(named)]; }
      const given = await bodyOf(request); if (id === 'plan') return [200, s.act(given, { allow: parts, does: false })[1]]; if (parts.length === 0) refuse(403, WORDS.closed);
      if (!holds.may(caller, given)) allow(caller, 'change', request); const [, r] = s.act(given, { allow: parts, does: true }); if (r.refused) return [200, r]; holds.over(given); note(caller, `changed on the machine: ${r.name ?? given.setting ?? given.unit ?? given.verb}`, i.name); return [200, holds.asked(caller, r)];
    }
    if (head === 'machine') return request.method === 'GET' ? [200, calledBy(i.name, thing(url.searchParams.get('key') ?? 'machine'))] : refuse(405, 'GET');
    if (id === undefined) {
      if (request.method !== 'POST') refuse(405, 'POST'); const { admin = false } = await bodyOf(request); allow(caller, 'terminal', request);
      const t = { id: randomBytes(16).toString('hex'), on: i.name, user: admin ? 'root' : 'peer', admin: admin === true, out: Buffer.alloc(0), typed: '', ended: null }; terms.set(t.id, t); say(t, 'An invented terminal: nothing typed here is run.\r\n'); ask(t);
      note(caller, `opened a terminal${admin ? ' as administrator' : ''}`, i.name); return [201, { id: t.id, user: t.user, shell: 'zsh', folder: '/home/peer', admin: t.admin }];
    }
    const t = terms.get(id); if (!t || t.on !== i.name) refuse(404, 'this terminal is over');
    if (request.method === 'GET') {
      const [after, most] = ['after', 'wait'].map((k) => Number(url.searchParams.get(k) ?? 0)); const until = clock() + Math.min(most, 30) * 1000; const by = Date.now() + 30_000;
      while (t.out.length <= after && t.ended === null && clock() < until && Date.now() < by && !gone()) await sleep(Math.min(wait, 60)); return [200, { data: t.out.subarray(after).toString('base64'), count: t.out.length, lost: false, ended: t.ended }];
    }
    if (end === 'end') { terms.delete(id); return [200, { done: true }]; } const { text } = await bodyOf(request); if (t.ended !== null) refuse(409, 'this terminal has ended'); if (typeof text === 'string') typed(t, text); return [200, { done: true }];
  };
};
