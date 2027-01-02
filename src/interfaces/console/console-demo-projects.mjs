// The projects of the invented fleet: two at GitHub, one that is only on this machine, with its tasks and its pull requests.
// The same answers as src/interfaces/console/console-projects.mjs gives with real ones, kept in memory.

import { Stop } from '../../config.mjs';
import { nameFor } from '../../projects.mjs';
import { refuse } from '../api.mjs';

const M = 60_000; const H = 60 * M; const D = 24 * H;
const DIFF = `diff --git a/src/total.js b/src/total.js
index 3b18e51..a0c2f47 100644
--- a/src/total.js
+++ b/src/total.js
@@ -1,4 +1,9 @@
-export const total = (lines) => lines.reduce((sum, l) => sum + l.price, 0);
+// Prices are in cents: no sum is ever wrong by a rounding.
+export const total = (lines) => lines.reduce((sum, l) => sum + l.price * l.count, 0);
+
+export const change = (given, due) => {
+  if (given < due) throw new Error('not enough was given');
+  return given - due;
+};
diff --git a/test/total.test.js b/test/total.test.js
index 91c0d1e..f2b7a90 100644
--- a/test/total.test.js
+++ b/test/total.test.js
@@ -4,3 +4,6 @@ import { total } from '../src/total.js';
 test('an empty basket costs nothing', () => { assert.equal(total([]), 0); });
+test('two of the same count twice', () => { assert.equal(total([{ price: 250, count: 2 }]), 500); });
+test('the change is what is left', () => { assert.equal(change(1000, 500), 500); });
+test('too little is refused', () => { assert.throws(() => change(400, 500)); });
`;
const SHA = 'a0c2f47'.padEnd(40, '5');
export const demoProjects = ({ clock, self }) => {
  const at = clock(); const iso = (ago) => new Date(at - ago).toISOString(); const said = (by, body, ago) => ({ by, body, at: iso(ago) });
  const items = new Map([['market-stall', [
    { number: 1, kind: 'issue', title: 'A basket that adds up', state: 'closed', by: 'owner', at: iso(6 * D), labels: ['peer'], body: '## Context\nThe stall sells by the piece.\n\n## Done when\n- the total of a basket is right', comments: [said('owner', 'Delivered by #2.', 5 * D)] },
    { number: 2, kind: 'pull', title: 'A basket that adds up (#1)', state: 'merged', by: 'owner', at: iso(5 * D), head: 'peer/1-basket', base: 'main', body: 'Closes #1.\n\n## Proof\n- its tests failed before the code, and pass after', comments: [] },
    { number: 3, kind: 'issue', title: 'Say how much change to give back', state: 'open', by: 'ana', at: iso(D), labels: ['peer'], body: '## Context\nPeople pay in cash.\n\n## Done when\n- the change is shown\n- too little is refused', comments: [] },
    { number: 4, kind: 'pull', title: 'Say how much change to give back (#3)', state: 'open', draft: true, by: 'owner', at: iso(3 * H), head: 'peer/3-change', base: 'main', body: 'Closes #3.\n\n## What changes\nThe total counts how many of each, and the change is what is left of what was given.\n\n## Proof\n- 3 tests written first, which failed before the code\n- the whole suite passes, dependencies from scratch\n- 2 hidden checks pass\n- read by another session, which found nothing to stop it', comments: [said('ana', 'Prices in cents, please: no rounding.', 2 * H)] },
    { number: 5, kind: 'issue', title: 'Print a receipt', state: 'open', by: 'ana', at: iso(40 * M), labels: [], body: '## Context\nSome people ask for one.\n\n## Done when\n- a receipt fits on a 58 mm roll', comments: [] },
  ]]]);
  const linked = new Map(); const local = (name) => items.has(name) && !linked.has(name); const found = (name, n) => items.get(name)?.find((i) => i.number === n) ?? null; const open = (i) => { if (i.state !== 'open') throw new Stop(`#${i.number} is ${i.state}`); return i; };
  const act = {
    create: (title) => { const name = nameFor(title); if (!name) refuse(409, 'give the project a name with at least one letter or digit'); if (self.projects.some((p) => p.name === name)) refuse(409, `there is already a project "${name}" here`); self.projects.push({ name, repo: `here/${name}`, enabled: true, parts: [] }); items.set(name, []); return name; },
    link: (name, to) => { const busy = items.get(name).filter((i) => i.kind === 'pull' && i.state === 'open'); if (busy.length > 0) refuse(409, `pull request #${busy[0].number} is under way: merge, refuse or stop it first`); linked.set(name, to === 'github' ? `https://github.com/ana/${name}` : /^[\w.-]+\/[\w.-]+$/.test(to) ? `https://github.com/${to}` : to); },
    task: (name, { title, body, later, by }) => { if (typeof title !== 'string' || title.trim() === '') refuse(409, 'give the task a title, on one line'); const all = items.get(name); const made = { number: all.length + 1, kind: 'issue', title: title.trim(), state: 'open', by, at: new Date(clock()).toISOString(), labels: later ? [] : ['peer'], body, comments: [] }; all.push(made); return made; },
    merge: (name, n) => { const p = open(found(name, n)); Object.assign(p, { state: 'merged', draft: false }); const task = found(name, n - 1); if (task?.state === 'open') task.state = 'closed'; }, refuse: (name, n) => { open(found(name, n)).state = 'closed'; },
    say: (name, n, { words, by }) => { if (typeof words !== 'string' || words.trim() === '') refuse(409, 'say it in words'); found(name, n).comments.push({ by, body: words.trim(), at: new Date(clock()).toISOString() }); },
    take: (name, n) => { found(name, n).labels = ['peer']; }, leave: (name, n) => { found(name, n).labels = []; },
  };
  return {
    names: () => self.projects.map((p) => p.name), enabled: () => true, items: (name) => items.get(name) ?? [], one: found,
    place: (name) => { const address = linked.get(name); const { repo } = self.projects.find((p) => p.name === name); return { name, repo: address?.startsWith('https://github.com/') ? address.slice(19) : repo, base: 'main', where: local(name) ? 'here' : !address || address.startsWith('https://github.com/') ? 'github' : 'git', address: local(name) ? null : address ?? `https://github.com/${repo}` }; },
    accounts: async () => ({ git: true, identity: false, github: { state: 'ready', login: 'ana' } }),
    reach: (name) => (local(name) ? { ok: true, text: 'on this machine only: "peer connect" links it to GitHub or to a git server' } : { ok: true, text: 'GitHub: read and write' }),
    change: async (name, n) => ({ sha: SHA, text: DIFF, cut: false, files: ['src/total.js', 'test/total.test.js'] }),
    act: async (word, ...args) => act[word](...args),
  };
};
