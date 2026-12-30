// THE MACHINE UNDER AN INSTANCE: what it is made of, object by object, and a terminal on it. Each instance answers for its
// own machine; a hub passes the question on, as it does for a conversation.
//
//   GET  …/machine?key=               one object: a process, a folder, a part of the memory, a device
//   POST …/terminal                   { columns, rows, at?, admin? } → a shell of the user who runs Peer there
//   GET  …/terminal/<id>?after=&wait= what it has shown since
//   POST …/terminal/<id>              { text?, columns?, rows? }, then …/end
//
// Both are closed until the owner of that machine opens them there (dashboard.machine, dashboard.terminal), and each has a
// right of its own. A terminal is counted, takes a code wherever a change does, and is noted when it opens.

import { bodyOf, refuse } from '../api.mjs';
import { openHere, refusal } from '../console/console-rules.mjs';
import { fits } from '../console/console-shapes.mjs';
import { waiting, waitOf } from '../console/console-waits.mjs';
import { machine } from '../../config.mjs';
import { APP } from '../../host.mjs';
import { OS } from '../../platform.mjs';
import { shown } from '../../rules.mjs';
import { terminalsWith } from './terminals.mjs';

const SLICE = 5; const LONGEST = 4096; const MOST_PASSED = 200; const enc = encodeURIComponent;
const HOW = { machine: 'peer config set dashboard.machine true', terminal: 'peer config set dashboard.terminal true' };
const NAMED = { machine: 'what is inside this machine is not shown', terminal: 'this machine gives no terminal' };
export const closedWords = (what, settings) => `${NAMED[what]}: on it, ${[HOW[what], what === 'terminal' && settings.write !== true && 'peer config set dashboard.write true'].filter(Boolean).map((c) => `"${c}"`).join(' and ')}`;

// The atlas is the one of examples/sonde: it only reads, and is loaded when somebody first looks.
let atlas = null;
const looking = async (key) => {
  if (OS !== 'macos') refuse(409, 'this version draws the inside of a Mac only: on this machine, its terminal works');
  atlas ??= import(new URL('examples/sonde/src/mac/atlas/atlas.mjs', `file://${APP}/`).href).then((m) => m.atlas()); return (await atlas)(key);
};
// Seen from elsewhere, "This Mac" would be the wrong one: the machine has the name of its instance.
export const calledBy = (name, o) => { const own = (x) => (x.key === 'machine' ? { ...x, name } : x); return { ...own(o), road: o.road.map(own) }; };

const settingsNow = () => machine().dashboard;
export const terminals = terminalsWith({ on: () => openHere('terminal', settingsNow()) });

const partsOf = (method, [head, id, end, ...more]) => {
  const by = (wanted, found) => (method === wanted ? found : refuse(405, wanted));
  if (more.length > 0) return null; if (head === 'machine') return id === undefined ? by('GET', { what: 'machine' }) : null;
  if (id === undefined) return by('POST', { what: 'open' }); if (!/^[0-9a-f]{32}$/.test(id)) return null;
  if (end !== undefined) return end === 'end' ? by('POST', { what: 'end', id }) : null; return method === 'GET' ? { what: 'read', id } : by('POST', { what: 'type', id });
};

// `question`, `linkTo`, `answered`, `permit`, `self`: those of src/interfaces/console/console.mjs; `known(link, ground)` → what
// that instance says of itself.
export const machineWith = ({ question, linkTo, answered, permit, self, known, terms = terminals, look = looking, waits = waiting() }) => {
  // A terminal belongs to whoever opened it, and to the way they came in: one opened on the machine is not driven through a
  // tunnel, where opening takes a code. Its id is told to them only.
  const whose = (caller) => JSON.stringify([caller.kind, caller.from ?? null, caller.hub ?? null, caller.person ?? null]);
  // Those opened through this instance on another one, which only knows the link they came by.
  const passed = new Map(); const mine = (caller, name, id) => { if (passed.get(id) !== `${name} ${whose(caller)}`) refuse(404, 'this terminal is over'); };
  const allowed = (caller, right, settings) => { const no = refusal(caller, right, { write: true }); if (no) refuse(no.code, no.words); if (right === 'terminal' && settings.terminal && !settings.write) refuse(403, closedWords('terminal', settings)); };
  const opened = (what) => `opened a terminal${what ? ' as administrator' : ''}`;

  const here = async (request, url, caller, ground, { what, id }) => {
    const right = what === 'machine' ? 'machine' : 'terminal'; const settings = ground.settings(); allowed(caller, right, settings);
    if (!openHere(right, settings)) { if (right === 'terminal') terms.closeAll(); refuse(403, closedWords(right, settings)); }
    if (what === 'machine') { const key = url.searchParams.get('key') ?? 'machine'; if (key === '' || key.length > LONGEST) refuse(400, 'give the "key" of an object'); return [200, shown(calledBy(self(), await look(key)))]; }
    if (what === 'read') { const { after, wait } = waitOf(url); return [200, await waits(caller, wait, () => terms.read(id, whose(caller), { after, wait, gone: ground.gone }))]; }
    const body = await bodyOf(request); if (what === 'type') return [200, terms.type(id, whose(caller), body)]; if (what === 'end') return [200, terms.end(id, whose(caller))];
    if (![undefined, true, false].includes(body.admin)) refuse(400, '"admin" is true or false');
    const noted = permit(caller, 'terminal'); const t = terms.open({ whose: whose(caller), admin: body.admin === true, at: body.at, columns: body.columns, rows: body.rows });
    noted(self(), opened(t.admin)); return [201, t];
  };

  const there = async (request, url, caller, ground, name, { what, id }) => {
    const link = linkTo(name); const right = what === 'machine' ? 'machine' : 'terminal'; allowed(caller, right, { terminal: true, write: right === 'machine' || ground.settings().write === true });
    if (!link.may.includes(right)) refuse(403, `the link to ${name} does not give "${right}": on that machine, invite this instance again, with "--may ${[...new Set([...link.may, right])].join(',')} --projects all"`);
    const send = async (path, shape, more = {}) => { const [status, body] = answered(name, await question(name, { path, person: caller.person, ...more })); return fits(shape, body).length === 0 ? [status, body] : refuse(502, `${name} answered something that this page cannot read`); };
    if (what === 'machine') return send(`/own/machine?key=${enc(url.searchParams.get('key') ?? 'machine')}`, 'thing', { wait: 25_000 });
    if (id) mine(caller, name, id); const at = `/own/terminal${id ? `/${id}` : ''}`;
    if (what === 'read') {
      const { after, wait } = waitOf(url); const until = Date.now() + wait * 1000;
      // In short pieces: a page that leaves is noticed between two of them, on both machines.
      return waits(caller, wait, async () => { for (;;) { const left = Math.min(SLICE, Math.max(0, Math.ceil((until - Date.now()) / 1000))); const answer = await send(`${at}?after=${after}&wait=${left}`, 'screen', { wait: 10_000 + left * 1000 }); if (answer[1].count > after || answer[1].ended !== null || ground.gone() || Date.now() >= until) return answer; } });
    }
    const given = await bodyOf(request); const body = Object.fromEntries(['text', 'columns', 'rows', 'at', 'admin'].filter((k) => given[k] !== undefined).map((k) => [k, given[k]]));
    if (what === 'end') passed.delete(id); if (what !== 'open') return send(what === 'end' ? `${at}/end` : at, 'done', { method: 'POST', body });
    // A code serves once: what that machine would refuse is said before one is asked.
    const said = await known(link, ground); if (said && !said.may.includes('terminal')) refuse(403, `${name}: ${closedWords('terminal', said)}`);
    const noted = permit(caller, 'terminal'); const answer = await send(at, 'terminal', { method: 'POST', body }); noted(name, opened(answer[1].admin));
    passed.set(answer[1].id, `${name} ${whose(caller)}`); if (passed.size > MOST_PASSED) passed.delete(passed.keys().next().value); return answer;
  };

  // `name`: a followed instance, null for this one.
  return async (request, url, caller, ground, name, parts) => { const act = partsOf(request.method, parts); if (!act) return null; return name === null ? here(request, url, caller, ground, act) : there(request, url, caller, ground, name, act); };
};
