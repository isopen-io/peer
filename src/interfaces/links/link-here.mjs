// TWO PEERS OF ONE PERSON ON ONE MACHINE, each with its own folder: `peer link here <folder>` links them without an invitation. An
// invitation proves that somebody owns both sides; here the system says it: whoever may write in both folders is that person. Both must
// belong to the user who runs this, and neither may be a link that leads elsewhere.

import { randomBytes } from 'node:crypto';
import { accessSync, constants, existsSync, lstatSync, readFileSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { checkText, HOME, machine, stop } from '../../config.mjs';
import { note } from '../console/console-journal.mjs';
import { EVERY, fingerprint, isName, nameFrom, own, rightsProblem, without } from './link-rules.mjs';
import { storeIn } from './link-store.mjs';

// The folder of a Peer that belongs to this user, its settings included. `who`: the user, null where a system has no such number.
const ownedBy = (folder, who) => {
  const s = lstatSync(folder, { throwIfNoEntry: false }); if (!s?.isDirectory()) stop(`${folder} is not a folder${s?.isSymbolicLink() ? ', it is a link to one: give the folder itself' : ''}`);
  for (const f of [folder, join(folder, 'peer.yaml'), join(folder, 'console')]) { const x = lstatSync(f, { throwIfNoEntry: false }); if (x && ((who !== null && x.uid !== who) || x.isSymbolicLink())) stop(`${f} ${x.isSymbolicLink() ? 'is a link' : 'belongs to somebody else'}: this way is only for two Peers of one person. Use "peer link invite"`); if (x && who !== null && (x.mode & 0o022) !== 0) stop(`${f} can be written by others: chmod go-w it first`); }
  try { accessSync(folder, constants.W_OK); } catch { stop(`${folder} cannot be written by you`); } return realpathSync(folder);
};
// This Peer may then give work to the other one. The other way is a link of its own, made from over there.
// → { name: what the other is called here, me: what this one is called there, address, may, projects, take, fingerprint }
export const linkHere = async (given, { as, may = ['read', 'work'], projects = 'all', who = process.getuid?.() ?? null, now = Date.now(), random = randomBytes } = {}) => {
  const folder = ownedBy(resolve(given.replace(/^~(?=[\\/]|$)/, homedir())), who); const mine = ownedBy(resolve(HOME), who); if (folder === mine) stop('this is the folder of this very Peer'); const wrong = rightsProblem(may); if (wrong) stop(wrong);
  const file = join(folder, 'peer.yaml'); if (!existsSync(file)) stop(`there is no Peer in ${folder}: it has no peer.yaml`); const theirs = checkText('machine', readFileSync(file, 'utf8')); const { port } = theirs.dashboard; const here = machine();
  if (!port) stop(`the page of that Peer needs a port of its own first: PEER_HOME=${folder} peer config set dashboard.port ${(here.dashboard.port || 8012) + 1}`); if ([here.dashboard.port, here.api.port, here.engine.port].includes(port)) stop(`both Peers are given the port ${port}: PEER_HOME=${folder} peer config set dashboard.port <another>`);
  const known = Object.values(theirs.projects).map((p) => p.repo); const repos = projects === 'all' ? EVERY : projects.map((r) => known.find((k) => k.toLowerCase() === String(r).toLowerCase()) ?? stop(`"${String(r).slice(0, 80)}" is not a repository of that Peer: ${known.join(', ') || 'none'}`));
  // Both take their name from this computer until somebody chooses one: then the folder tells them apart.
  const [us, them] = [storeIn(mine), storeIn(folder)]; const from = (f) => nameFrom(basename(f)); const self = us.selfName(); const theirName = them.named();
  const name = as ?? (theirName && theirName !== self ? theirName : from(folder)); const me = self !== theirName && theirName !== null ? self : from(mine); if (!isName(name)) stop('a name is lower-case letters, digits, dots and dashes'); if (name === self) stop(`this Peer is called ${name} too: give the other one another name, with --as`);
  const key = random(32).toString('hex'); const terms = { key, may: [...new Set(may)], projects: repos, since: now, here: true };
  const free = (all, n, words) => { if (own(all, n)) stop(words); }; free(us.linksNow().out, name, `${name} is already followed from here: peer link remove ${name}, first, or give another name with --as`);
  await them.changeLinks((s) => { free({ ...s.in, ...s.invites }, me, `${me} already follows that Peer: PEER_HOME=${folder} peer link remove ${me}, first`); return { state: { ...s, in: { ...s.in, [me]: terms } } }; }, { now });
  const link = { ...terms, address: `http://127.0.0.1:${port}`, given: true, me };
  try { await us.changeLinks((s) => { free(s.out, name, `${name} is already followed from here`); return { state: { ...s, out: { ...s.out, [name]: link } } }; }, { now }); } catch (e) { await them.changeLinks((s) => ({ state: { ...s, in: without(s.in, me) } })); throw e; }
  note({ who: 'owner', what: `linked ${name}, another Peer of this machine` }); note({ who: 'owner', hub: me, what: `${me}, another Peer of this machine, now follows this instance` }, { file: join(folder, 'console/journal.jsonl') });
  return { name, me, address: link.address, may: link.may, projects: repos, take: theirs.team.take, fingerprint: fingerprint(key), folder };
};
