// Two Peers of one person on one machine, linked from their folders: whose folders they are, what each is called, what is written.
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';

const box = realpathSync(mkdtempSync(join(homedir(), '.peer-test-here-'))); after(() => rmSync(box, { recursive: true, force: true })); const mine = join(box, '.peer'); process.env.PEER_HOME = mine;
const made = (name, text) => { const at = join(box, name); mkdirSync(at, { mode: 0o755 }); chmodSync(at, 0o755); if (text !== undefined) { writeFileSync(join(at, 'peer.yaml'), text); chmodSync(join(at, 'peer.yaml'), 0o644); } return at; }; const PROJECTS = 'projects: { shop: { repo: me/shop }, other: { repo: me/other } }';
made('.peer', `dashboard: { port: 8112 }\n${PROJECTS}\n`); const other = made('.peer-b', `dashboard: { port: 8113 }\nteam: { take: linked }\n${PROJECTS}\n`); const { linkHere } = await import('../src/interfaces/links/link-here.mjs'); const { storeIn } = await import('../src/interfaces/links/link-store.mjs');
const links = (at) => JSON.parse(readFileSync(join(at, 'console/links.json'), 'utf8')); const unix = process.platform !== 'win32';

test('a folder that is not this person\'s, or that others may write in, is not linked this way', { skip: !unix && 'no such rights here' }, async () => {
  await assert.rejects(linkHere(other, { who: process.getuid() + 1 }), /belongs to somebody else: this way is only for two Peers of one person/); chmodSync(other, 0o777); await assert.rejects(linkHere(other), /can be written by others: chmod go-w it first/); chmodSync(other, 0o755); chmodSync(join(other, 'peer.yaml'), 0o666); await assert.rejects(linkHere(other), /peer\.yaml can be written by others/); chmodSync(join(other, 'peer.yaml'), 0o644);
  const sly = made('.peer-sly'); symlinkSync(join(other, 'peer.yaml'), join(sly, 'peer.yaml')); await assert.rejects(linkHere(sly), /peer\.yaml is a link/); symlinkSync(other, join(box, 'way')); await assert.rejects(linkHere(join(box, 'way')), /is not a folder, it is a link to one/); await assert.rejects(linkHere(join(box, 'nothing')), /is not a folder/); assert.ok(!existsSync(join(other, 'console')), 'nothing was written there');
});

test('what cannot work is said with its remedy, before anything is written', async () => {
  await assert.rejects(linkHere(made('.peer-empty')), /there is no Peer in/); await assert.rejects(linkHere(made('.peer-closed', PROJECTS)), /needs a port of its own first: PEER_HOME=.*\.peer-closed peer config set dashboard\.port 8113/); await assert.rejects(linkHere(made('.peer-same', `dashboard: { port: 8112 }\n${PROJECTS}\n`)), /both Peers are given the port 8112/); await assert.rejects(linkHere(made('.peer-wrong', 'mode: 7\n')), /mode/); await assert.rejects(linkHere(other, { may: ['admin'] }), /never administers/); await assert.rejects(linkHere(other, { projects: ['me/none'] }), /not a repository of that Peer: me\/shop, me\/other/);
});

test('both take the name of this computer until somebody chooses: their folders tell them apart', async () => {
  const l = await linkHere(other, { projects: ['ME/shop'] }); assert.deepEqual([l.name, l.me, l.address, l.may, l.projects, l.take], ['peer-b', 'peer', 'http://127.0.0.1:8113', ['read', 'work'], ['me/shop'], 'linked']); const [out, into] = [links(mine).out['peer-b'], links(other).in.peer]; assert.equal(out.key, into.key); assert.equal(out.me, 'peer'); assert.deepEqual(links(mine).in, {}); assert.deepEqual(links(other).out, {});
  if (unix) assert.deepEqual([statSync(join(other, 'console/links.json')).mode & 0o077, statSync(join(other, 'console')).mode & 0o077], [0, 0]); assert.match(readFileSync(join(other, 'console/journal.jsonl'), 'utf8'), /peer, another Peer of this machine, now follows this instance/); assert.ok(!readFileSync(join(mine, 'console/journal.jsonl'), 'utf8').includes(out.key));
  await assert.rejects(linkHere(other), /peer-b is already followed from here: peer link remove peer-b/); await assert.rejects(linkHere(other, { as: 'second' }), /peer already follows that Peer/); assert.deepEqual(Object.keys(links(mine).out), ['peer-b'], 'half a link is not left behind');
  storeIn(other).rename('tower'); const named = made('.peer-c', `dashboard: { port: 8114 }\n${PROJECTS}\n`); storeIn(named).rename('attic'); assert.deepEqual([(await linkHere(named)).name, links(named).in[links(mine).out.attic.me].may], ['attic', ['read', 'work']]);
});
