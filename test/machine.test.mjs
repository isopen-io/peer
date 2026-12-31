// The machine under an instance, asked as its owner, as somebody who may only look, through a tunnel and through a hub. Sonde, the
// terminals and the other instance are invented: no setting of this machine is read or changed.
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { test } from 'node:test';

process.env.PEER_HOME = mkdtempSync(join(tmpdir(), 'peer-machine-'));
const { answering, machineWith, onlyRead, partsFor, WORDS } = await import('../src/interfaces/machine/machine.mjs');

const ID = 'a'.repeat(32); const EVERY = ['read', 'talk', 'control', 'machine', 'terminal'];
const state = (allow) => ({ version: 1, machine: { name: 'tower' }, domains: [{ id: 'network', name: 'Network', may: allow.includes('network') }], services: [{ unit: 'x', may: ['restart'] }], attention: [], may: allow.length > 0 });
const scene = ({ settings = { machine: true, terminal: true, write: true, change: ['network'] }, link = EVERY, answers = {} } = {}) => {
  const seen = { acts: [], permits: [], notes: [], asked: [] };
  const act = machineWith({
    self: () => 'desk', known: async () => null, linkTo: () => ({ may: link }), answered: (_, a) => a, look: async (key) => ({ key, name: 'This Mac', road: [] }),
    question: async (_, q) => { seen.asked.push([q.path, q.body]); return answers[q.path] ?? [404, {}]; },
    permit: (caller, what) => { seen.permits.push(what); return (at, words) => seen.notes.push(`${at}: ${words}`); },
    terms: { closeAll: () => {}, open: (t) => { seen.owner = t.whose; return { id: ID, admin: t.admin }; }, type: (id, who) => { if (who !== seen.owner) throw Object.assign(new Error('this terminal is over'), { code: 404 }); return { done: true }; } },
    inside: async () => ({ warm: async () => {}, tick: () => {}, state, act: (b, { allow, does }) => { seen.acts.push({ verb: b.verb, allow, does }); return [200, b.verb === 'set' ? { refused: null, name: 'Wi-Fi', holds: true, action: 'a1' } : { refused: null, name: 'Wi-Fi', action: b.action }]; } }),
  });
  const ask = (who, method, parts, body, name = null) => act(Object.assign(Readable.from(body ? [Buffer.from(JSON.stringify(body))] : []), { method, headers: { 'content-type': 'application/json' } }), new URL('http://x/'), who, { settings: () => settings, gone: () => false }, name, parts);
  return { ask, seen };
};
const owner = { kind: 'owner', may: [...EVERY, 'admin'] }; const tunnel = { ...owner, from: 'mac.example.net' }; const looker = { kind: 'person', person: 'leo', may: ['read', 'machine'] };
const no = (code, words = /./) => (e) => { assert.equal(e.code ?? e.status, code, e.message); assert.match(e.message, words); return true; };

test('what may change is what the owner of the machine named, for who has "control", and nothing by default', () => {
  assert.deepEqual(partsFor(owner, {}), []); assert.deepEqual(partsFor(owner, { change: ['power'], write: false }), []); assert.deepEqual(partsFor(looker, { change: ['power'], write: true }), []); assert.deepEqual(partsFor(owner, { change: ['power'], write: true }), ['power']);
  const s = onlyRead(state(['network'])); assert.equal(s.may, false); assert.equal(s.domains[0].may, false); assert.deepEqual(s.services[0].may, []);
});
test('it is looked at with one right and changed with two; a plan writes nothing', async () => {
  const { ask, seen } = scene(); assert.equal((await ask(owner, 'GET', ['machine', 'state']))[1].may, true); assert.equal((await ask(looker, 'GET', ['machine', 'state']))[1].may, false);
  await assert.rejects(ask({ ...looker, may: ['read'] }, 'GET', ['machine', 'state']), no(403)); await ask(looker, 'POST', ['machine', 'plan'], { verb: 'set' }); assert.deepEqual(seen.acts, [{ verb: 'set', allow: [], does: false }]);
  await assert.rejects(ask(looker, 'POST', ['machine', 'change'], { verb: 'set' }), no(403)); assert.equal(seen.acts.length, 1); assert.deepEqual(seen.notes, []);
});
test('closed by its owner, nothing is read; with no part named, nothing changes', async () => {
  await assert.rejects(scene({ settings: { machine: false, write: true, change: ['network'] } }).ask(owner, 'GET', ['machine', 'state']), no(403, /dashboard\.machine true/));
  const { ask, seen } = scene({ settings: { machine: true, write: true, change: [] } }); await assert.rejects(ask(owner, 'POST', ['machine', 'change'], { verb: 'set' }), (e) => e.message === WORDS.closed); assert.deepEqual(seen.acts, []);
});
test('who asked for a change answers "Keep it?" without another code; nobody else does, nor twice', async () => {
  const { ask, seen } = scene(); const say = (who, body) => ask(who, 'POST', ['machine', 'change'], body); const { settle } = (await say(tunnel, { verb: 'set' }))[1]; assert.match(settle, /^[0-9a-f]{48}$/); await say(owner, { verb: 'keep', action: 'a1', settle }); const again = (await say(tunnel, { verb: 'set' }))[1].settle;
  await say(tunnel, { verb: 'keep', action: 'a1' }).then(() => {}); const third = (await say(tunnel, { verb: 'set' }))[1].settle; await say(tunnel, { verb: 'keep', action: 'a1', settle: third }); await say(tunnel, { verb: 'keep', action: 'a1', settle: third }); assert.notEqual(again, third);
  assert.deepEqual(seen.permits, ['change', 'change', 'change', 'change', 'change', 'settle', 'change'], 'not another way in, not without the word, not twice'); assert.match(seen.notes[0], /^desk: changed on the machine: Wi-Fi$/);
  let now = 0; const holds = answering(() => now); const { settle: word } = holds.asked('a', { holds: true, action: 'x' }); const may = (who, verb, w = word) => holds.may(who, { verb, action: 'x', settle: w }); assert.equal(may('b', 'keep'), false); assert.equal(may('a', 'set'), false); assert.equal(may('a', 'keep', 'other'), false); assert.equal(may('a', 'undo'), true); now = 80_000; assert.equal(may('a', 'keep'), false);
});
test('a terminal opened on the machine is not driven through a tunnel, where opening one takes a code: here, and on a followed instance', async () => {
  const here = scene(); await here.ask(owner, 'POST', ['terminal'], {}); await here.ask(owner, 'POST', ['terminal', ID], { text: 'x' }); await assert.rejects(here.ask(tunnel, 'POST', ['terminal', ID], { text: 'x' }), no(404));
  const there = scene({ answers: { '/own/terminal': [201, { id: ID, admin: false, user: 'peer', shell: 'sh', folder: '~' }], [`/own/terminal/${ID}`]: [200, { done: true }] } });
  await there.ask(owner, 'POST', ['terminal'], {}, 'tower').catch((e) => assert.fail(e.message)); const before = there.seen.asked.length; await assert.rejects(there.ask(tunnel, 'POST', ['terminal', ID], { text: 'x' }, 'tower'), no(404)); assert.equal(there.seen.asked.length, before, 'it is not even passed on');
});
test('through a hub: the link must give "control", only known words are passed on, and an unknown answer is refused', async () => {
  const less = scene({ link: ['read', 'machine'] }); await assert.rejects(less.ask(owner, 'POST', ['machine', 'change'], { verb: 'set' }, 'tower'), no(403, /does not give "control"/)); assert.deepEqual(less.seen.asked, []);
  const { ask, seen } = scene({ answers: { '/own/machine/change': [200, 'words'] } }); await assert.rejects(ask(owner, 'POST', ['machine', 'change'], { verb: 'set', setting: 's', root: '/', evil: 1 }, 'tower'), no(502)); assert.deepEqual(seen.asked, [['/own/machine/change', { verb: 'set', setting: 's' }]]);
});
