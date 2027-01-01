// The projects on the page, with the real programs behind them: made from nothing, a task, a change read then merged, a link.
import { home, sh } from './scene.mjs';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { test } from 'node:test';

const { projectsHere, projectsRoute } = await import('../src/interfaces/console/console-projects.mjs'); const { fits } = await import('../src/interfaces/console/console-shapes.mjs');
const { homeOrigin } = await import('../src/projects.mjs'); const { storeIn } = await import('../src/forge.mjs');
const OWNER = { kind: 'owner', from: 'here', may: ['read', 'talk', 'control', 'admin'] }; const person = (...may) => ({ kind: 'person', person: 'ana', from: 'here', may });
const here = projectsHere(); const journal = [];
const as = (caller, more = {}) => (method, path, body) => projectsRoute(Object.assign(Readable.from(body ? [Buffer.from(JSON.stringify(body))] : []), { method, headers: { 'content-type': 'application/json' } }), new URL(path, 'http://x'), caller, { here, write: true, instance: 'desk', permit: (_, what) => { journal.push(what); return (to, words) => journal.push(words); }, ...more });
const refused = (code) => (e) => { assert.equal(e.code, code, e.message); return true; }; const own = as(OWNER);

test('from nothing to a merged pull request and a link, by the page alone', async () => {
  const [code, made] = await own('POST', '/projects', { title: 'Market stall', kind: 'node', about: 'Adds up a basket' }); assert.deepEqual([code, made.name, made.where, fits('home', made)], [201, 'market-stall', 'here', []]);
  const [, all] = await own('GET', '/projects.json'); assert.deepEqual(fits('projects', all), []); assert.ok(all.projects.some((p) => p.name === 'market-stall')); assert.equal(typeof all.accounts.git, 'boolean');
  const [, task] = await own('POST', '/projects/market-stall/tasks', { title: 'Receipt', body: '## Done when\n- it prints', later: true }); assert.equal(task.number, 1);
  // A branch that Peer would have made, and its pull request.
  const bare = homeOrigin('market-stall'); const copy = join(home, 'copy'); sh(home, 'clone', '-q', bare, copy); sh(copy, 'checkout', '-qb', 'peer/1'); mkdirSync(join(copy, 'src'), { recursive: true }); writeFileSync(join(copy, 'src/receipt.js'), 'export const receipt = 1;\n'); sh(copy, 'add', '-A'); sh(copy, 'commit', '-qm', 'Print'); sh(copy, 'push', '-q', 'origin', 'peer/1');
  const sha = sh(copy, 'rev-parse', 'HEAD'); const { add } = storeIn(join(home, 'projects/market-stall/forge')); const pull = add({ kind: 'pull', title: 'Receipt (#1)', body: 'Closes #1.', by: 'Peer', head: 'peer/1', base: 'main', draft: true, labels: [] });
  const [, one] = await own('GET', `/projects/market-stall/${pull.number}`); assert.deepEqual([one.change.sha, one.change.files, fits('one', one)], [sha, ['src/receipt.js'], []]); assert.match(one.change.text, /\+export const receipt/);
  await assert.rejects(own('POST', `/projects/market-stall/${pull.number}/merge`, {}), refused(400)); await assert.rejects(own('POST', `/projects/market-stall/${pull.number}/merge`, { sha: '0'.repeat(40) }), refused(409)); await own('POST', `/projects/market-stall/${pull.number}/merge`, { sha }); assert.match(sh(bare, 'show', 'main:src/receipt.js'), /receipt/);
  const other = join(home, 'server.git'); sh(home, 'init', '-q', '--bare', '-b', 'main', other); const [, linked] = await own('POST', '/projects/market-stall/link', { to: other }); assert.equal(linked.where, 'git'); assert.match(sh(other, 'show', 'main:src/receipt.js'), /receipt/); assert.ok(journal.some((w) => /^merged #/.test(w)) && journal.includes('project') && journal.includes('decide'));
});
test('nobody else makes, reads or merges anything there', async () => {
  for (const path of ['/projects.json', '/projects/market-stall', '/projects/market-stall/1']) { await assert.rejects(as(person('talk'))('GET', path), refused(403), path); assert.equal(await as({ kind: 'link', hub: 'atlas', may: ['read', 'talk', 'control'] })('GET', path), null, 'a link is told nothing'); }
  await assert.rejects(as(person('read', 'talk', 'control'))('POST', '/projects', { title: 'x' }), refused(403)); await assert.rejects(as(person('read', 'talk'))('POST', '/projects/market-stall/1/refuse', {}), refused(403)); await assert.rejects(as(OWNER, { write: false })('POST', '/projects', { title: 'x' }), refused(403));
  for (const title of ['', ' ', 'a\nb', 'x'.repeat(81), 3]) await assert.rejects(own('POST', '/projects', { title }), refused(400)); await assert.rejects(own('POST', '/projects', { title: 'x', kind: '__proto__' }), refused(400)); for (const path of ['/projects/nope', '/projects/..%2f..', '/projects/market-stall/99', '/projects/market-stall/..%2f1']) await assert.rejects(own('GET', path), refused(404), path); assert.ok(!existsSync(join(home, 'projects/x')));
});
