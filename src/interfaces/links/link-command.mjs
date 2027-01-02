// `peer link`: the links of this instance, in the terminal.

import { createInterface } from 'node:readline/promises';
import { Refused } from '../api.mjs';
import { HOME, machine, stop } from '../../config.mjs';
import { ask, follow, followed, following, invite, removeIn, removeOut, selfName } from './links.mjs';
import { isEvery, isName, own } from './link-rules.mjs';
import { linksNow, rename } from './link-store.mjs';

const USAGE = 'peer link [invite <hub> [--may read,talk,control,work,machine,terminal] [--projects <repository>,…|all] | here <folder> [--as <name>] [--may …] [--projects …] | add [--as <name>] [--at <address>] | remove <name> | name <name>]';
export const LEAVES = `What will leave this machine through this link, to that hub and whoever reads its page:
  read       names of projects, issue numbers and titles, the step under way, what holds Peer back, why a task stopped (first
             line), your pause reasons, addresses of pull requests, the check-up's lines
  talk       the sessions of the projects you name: what was asked, the questions and the proposals in full
  work       to the Peer of that hub, and not to its page: answers about the projects you name, and the commits of the work it gave
  Never      through the others: code, a diff, a log, a folder of this machine. A line that looks like a secret is hidden: that search knows usual
             shapes, it is not a proof`;

const options = (args, names) => {
  const rest = [...args]; const found = {};
  for (const n of names) { const i = rest.indexOf(`--${n}`); if (i >= 0) { const [, v] = rest.splice(i, 2); found[n] = v ?? stop(`--${n} needs a value`); } }
  return { rest, found };
};
const split = (v) => v?.split(',').map((x) => x.trim()).filter(Boolean);
const some = (names, none) => names.join(', ') || none;
const repos = (names, none = 'no project') => (isEvery(names) ? 'every repository' : some(names, none));

// The invitation holds a secret: in an argument, it would stay in the shell's history and show in the list of processes.
const readSecretLine = async (input = process.stdin) => {
  if (input.isTTY) { const line = createInterface({ input, output: process.stdout }); try { return await line.question('Paste the invitation, then Enter: '); } finally { line.close(); } }
  let text = ''; for await (const b of input) { text += b; if (text.length > 8192) stop('this is not an invitation'); } return text;
};

const show = async () => {
  const out = followed(); const into = following();
  const seen = await Promise.all(out.map(async (l) => ({ ...l, ...await ask(l.name, { path: '/own/hello' }) })));
  console.log([
    `This instance is ${selfName()}.`, '',
    ...(out.length > 0 ? ['It follows'] : ['It follows no instance. On the one to follow: peer link invite <hub>; then here: peer link add']),
    ...seen.map((l) => `  ${l.name.padEnd(16)} ${l.state === 'ok' ? `answers in ${l.ms} ms, Peer ${String(l.body.version).replace(/[^\w.-]/g, '').slice(0, 20)}` : `${l.state}: ${l.error}`}; may ${some(l.may, 'nothing')}, for ${repos(l.projects)}; ${l.address}; ${l.fingerprint}`),
    '', ...(into.length > 0 ? ['Followed by'] : ['No instance follows it.']),
    ...into.map((l) => `  ${l.name.padEnd(16)} ${l.expires ? `invited, not used yet: good until ${new Date(l.expires).toTimeString().slice(0, 5)}` : `since ${new Date(l.since).toISOString().slice(0, 10)}`}; may ${some(l.may, 'nothing')}, for ${repos(l.projects)}${l.fingerprint ? `; ${l.fingerprint}` : ''}`),
  ].join('\n'));
};

const VERBS = {
  invite: async (args) => {
    const { rest: [hub, ...more], found } = options(args, ['may', 'projects']); if (!hub || more.length > 0) stop(`usage: ${USAGE}`);
    const may = split(found.may) ?? ['read']; const projects = found.projects?.trim() === 'all' ? 'all' : split(found.projects) ?? [];
    const { invitation, expires } = await invite(hub, { may, projects });
    const given = following().find((l) => l.name === hub)?.projects ?? [];
    const { write, port, hosts } = machine().dashboard;
    // The invitation holds no address then: the hub's own end of the tunnel is known over there only. It takes another number, since
    // the hub's page usually has this one.
    const end = port > 64_535 ? port - 1000 : port + 1000;
    const how = hosts.length > 0 ? 'peer link add' : `open a tunnel, then follow through it:\n  ssh -N -L ${end}:127.0.0.1:${port} <this machine>\n  peer link add --at http://127.0.0.1:${end}`;
    console.log(`${LEAVES}\n\n${hub} may ${may.join(', ')}, for ${repos(given, 'no project: it sees the machine, not what it works on')}.\n${may.some((r) => !['read', 'work'].includes(r)) && !write ? 'Nothing can be changed here until: peer config set dashboard.write true\n' : ''}${may.includes('work') && machine().team.take === 'never' ? 'No work is taken here until: peer config set team.take linked\n' : ''}\n${invitation}\n\nIt serves once, until ${new Date(expires).toTimeString().slice(0, 5)}. It holds a secret: whoever has it first is the hub. On ${hub}: ${how}\nThe page must be served here: peer start, or peer dashboard.`);
  },
  here: async (args) => {
    const { rest: [folder, ...more], found } = options(args, ['as', 'may', 'projects']); if (!folder || more.length > 0) stop(`usage: ${USAGE}`); const { linkHere } = await import('./link-here.mjs');
    const l = await linkHere(folder, { as: found.as, ...(found.may ? { may: split(found.may) } : {}), ...(found.projects && found.projects.trim() !== 'all' ? { projects: split(found.projects) } : {}) });
    const answers = (await ask(l.name, { path: '/own/hello', wait: 3000 })).state === 'ok';
    console.log([`This Peer now follows ${l.name}, at ${l.address}, which knows it as ${l.me}. It may ${l.may.join(', ')}, for ${repos(l.projects)}.`, ...(answers ? [] : [`Nothing answers there yet: PEER_HOME=${l.folder} peer start, or peer dashboard`]), ...(l.may.includes('work') ? [...(l.take === 'never' ? [`It takes no work yet: PEER_HOME=${l.folder} peer config set team.take linked`] : []), ...(machine().team.give.includes(l.name) ? [] : [`Nothing is given to it yet: peer config set team.give '[${[...machine().team.give, l.name].join(', ')}]'`])] : []), `For the other way, from there to here: PEER_HOME=${l.folder} peer link here ${HOME}`].join('\n'));
  },
  add: async (args) => {
    const { rest, found } = options(args, ['as', 'at']);
    if (rest.length > 0) stop('the invitation is never an argument: it would stay in your shell\'s history. Run "peer link add" alone, then paste it. If you gave one, remove it and ask for another');
    const name = await follow({ invitation: await readSecretLine(), as: found.as, at: found.at ?? null });
    const l = followed().find((x) => x.name === name) ?? stop(`${name} was removed meanwhile`);
    console.log(`This instance now follows ${name}, at ${l.address}. It may ${l.may.join(', ')}, for ${repos(l.projects)}.\nIts link: ${l.fingerprint}. "peer link" on ${name} must show the same.`);
  },
  remove: async (args) => {
    const [name, ...more] = args; if (!name || more.length > 0) stop(`usage: ${USAGE}`);
    const [out, into] = [await removeOut(name), await removeIn(name)];
    if (!out.found && !into.found) stop(`no link is called "${name}": peer link lists them`);
    if (out.found) console.log(`This instance no longer follows ${name}. ${out.told ? 'It knows.' : `${name} could not be told: there, peer link remove ${out.me}`}`);
    if (into.found) console.log(`${name} no longer follows this instance.`);
  },
  name: async (args) => {
    const [name, ...more] = args; if (!name || more.length > 0) stop(`usage: ${USAGE}`);
    if (!isName(name)) stop('a name is lower-case letters, digits, dots and dashes');
    if (own(linksNow().out, name)) stop(`an instance followed from here is already called ${name}`);
    const all = linksNow(); if (own(all.in, name) || own(all.invites, name)) stop(`a hub that follows this instance, or is invited, is already called ${name}`);
    rename(name); console.log(`This instance is now ${name}. Those who already follow it keep the name they gave it.`);
  },
};
export const linkCommand = async ([verb, ...args] = []) => {
  try {
    if (verb === undefined) return await show();
    return await (own(VERBS, verb) ?? stop(`usage: ${USAGE}`))(args);
  } catch (e) { if (e instanceof Refused) return stop(e.message); throw e; }
};
