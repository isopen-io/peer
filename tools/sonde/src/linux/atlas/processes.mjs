// ONE PROCESS OF LINUX, with all that it touches: its program, its files, its connections, its devices.

import { basename } from 'node:path';
import { BYTES, countOf, door, known, nothing, object, part, thing } from '../../atlas/object.mjs';
import { HERE, thingOf } from '../../atlas/processes.mjs';
import { gone, isPath, layoutIn } from './proc.mjs';

const STATES = { R: 'running', S: 'asleep', D: 'waits for a disk or a device', I: 'asleep', T: 'stopped', t: 'stopped by another program', Z: 'ended, not yet cleared', X: 'ended' };
export const one = async ({ p, people, opened, talks, tree }, text) => {
  const pid = Number(text); const all = await people(); const it = all.get(pid); if (!it) return nothing(`process:${text}`, 'This process has ended');
  const [fds, connections, { nodes }, laid] = await Promise.all([opened(), talks(), tree(), it.kernel ? null : p.later(`proc/${pid}/smaps`)]);
  const mine = it.kernel ? [] : fds.get(pid); const files = (mine ?? []).filter(isPath).map(gone); const cwd = it.kernel ? null : p.points(`proc/${pid}/cwd`); const own = connections.filter((t) => t.p?.pid === pid); const parent = all.get(it.parent);
  const { parts, files: loaded } = layoutIn(laid, it.exe); const held = parts.filter((x) => x.bytes > 0); const used = (mine ?? []).map((n) => nodes.get(n)).filter(Boolean);
  const file = (f) => thing(`path:${f}`, basename(f) || '/', 'file', f);
  return object({
    key: `process:${pid}`, name: it.name, kind: 'process', what: `Process ${pid}, ${STATES[it.state] ?? it.state}`, road: [...HERE, { key: `family:${it.family}`, name: it.family }], live: true,
    measures: held.length > 0 ? [BYTES] : [], parts: held.map((r) => part(null, r.name, 'memory', { bytes: r.bytes }, countOf(r.regions, 'region'))),
    facts: [
      ...(it.kernel ? [] : [known('bytes', 'Memory of its own', it.bytes, 'memory'), known('swapped', 'Of it, moved to swap', it.swapped || null, 'memory'), known('resident', 'In memory now, what it shares included', it.resident, 'memory')]), known('cpu', 'Processor', it.cpu, '%'), known('threads', 'Threads', it.threads),
      known('up', 'Runs for', it.up, 'seconds'), known('user', 'Runs as', it.user), known('open', 'Files open', mine ? files.length : null),
    ],
    doors: [
      door('Its program', it.exe?.startsWith('/') ? [file(it.exe)] : []), door('Works in', cwd ? [thing(`path:${gone(cwd)}`, basename(gone(cwd)) || '/', 'folder', gone(cwd))] : []), door('Started by', parent ? [thingOf(parent)] : []), door('Started', pid === 1 || pid === 2 ? [] : [...all.values()].filter((x) => x.parent === pid).map((x) => thingOf(x))),
      door('Files it has open', files.map(file)), door('Talks to', own.filter((t) => t.there).map((t) => thing(`host:${t.there.host}`, t.there.host, 'host', `${t.protocol} port ${t.there.port}`))), door('Waits for calls on', own.filter((t) => t.state === 'LISTEN').map((t) => thing(`port:${t.here.port}`, `Port ${t.here.port}`, 'port', t.here.host === '*' ? 'from any machine' : `from ${t.here.host}`))),
      door('Devices it uses', used.map((d) => thing(`device:${d.id}`, d.name, 'device', d.node))), door('Libraries and files in its memory', loaded.map(file)),
    ],
    notes: [it.kernel && 'A thread of the kernel: it runs no file, and its memory is that of the kernel.', !mine && 'Its files, its devices and its connections are only told to its own user, or to an administrator.', !it.kernel && laid === null && 'How its memory is laid out is only told to its own user, or to an administrator.'],
  });
};
