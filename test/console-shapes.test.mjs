// The console's answers: one place says what each holds, and says what is wrong with one that does not fit.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ANSWERS, fits, SHAPES } from '../src/interfaces/console/console-shapes.mjs';

const summary = () => ({
  name: 'tower', self: false, at: 1, link: { state: 'ok', seen: 1, ms: 12, error: null, may: ['read', 'talk'] }, os: 'linux', version: '0.1.0', role: 'writer', write: true, may: ['read'],
  machine: { tier: 48, memory: 48, sandbox: 'bubblewrap' }, loop: 'working', paused: false, now: [{ project: 'shop', name: '#12', title: 'A cart that keeps its items', stage: 'build', stages: ['plan', 'build', 'check'], stageSince: 1 }],
  held: [], waiting: 1, stopped: 0, sessions: { yours: 1, thinking: 0, accepted: 2 }, projects: [{ name: 'shop', repo: 'acme/shop', enabled: true, parts: [] }],
});

test('an answer that holds what its shape says fits', () => {
  assert.deepEqual(fits('fleet', { at: 1, instances: [summary()] }), []);
  assert.deepEqual(fits('me', { instance: { name: 'desk', version: '0.1.0', os: 'linux' }, as: { person: 'ana' }, from: 'tunnel', may: ['talk'], write: true, code: true, links: 2 }), []);
});

test('an instance that does not answer keeps its name and its link, and nothing else', () => {
  const silent = { ...summary(), at: null, link: { state: 'unreachable', seen: null, ms: null, error: 'no answer in 10 s', may: [] }, os: null, version: null, role: null, machine: null, loop: null, now: [], projects: [] };
  assert.deepEqual(fits('summary', silent), []);
});

test('a fault is said with the place where it is', () => {
  const { role, ...short } = summary();
  assert.deepEqual(fits('summary', short), ['summary.role: absent']);
  assert.deepEqual(fits('summary', { ...summary(), extra: 1 }), ['summary.extra: no shape names it']);
  assert.deepEqual(fits('summary', { ...summary(), loop: 'busy' }), ['summary.loop: expected one of working|idle|paused|off, got "busy"']);
  assert.deepEqual(fits('fleet', { at: 1, instances: [{ ...summary(), may: ['read', 'approve'] }] }), ['fleet.instances[0].may[1]: expected one of read|talk|control|admin|work|machine|terminal, got "approve"']);
  assert.deepEqual(fits('session', null), ['session: expected an object']);
});

test('who opened a session is the owner or a person, through a hub', () => {
  assert.deepEqual(fits('by?', null), []);
  assert.deepEqual(fits('by', { owner: true, hub: 'desk' }), []);
  assert.deepEqual(fits('by', { person: 'ana', hub: 'desk' }), []);
  assert.deepEqual(fits('by', { person: 'ana', hub: null }), [], 'at the page of the instance itself');
  assert.equal(fits('by', { person: 'ana' }).length, 1);
});

test('every address names a shape that exists, and every shape names shapes that exist', () => {
  for (const [address, shape] of Object.entries(ANSWERS)) assert.ok(Object.hasOwn(SHAPES, shape), `${address} → ${shape}`);
  const words = (s) => (typeof s === 'string' ? [s] : typeof s === 'function' ? [] : Object.values(s).flatMap(words));
  const kinds = ['string', 'number', 'boolean', 'any', 'object'];
  for (const word of Object.values(SHAPES).flatMap(words)) {
    const name = word.replace(/^\[|\]$|\?$/g, '').replace(/\]$/, '');
    assert.ok(name.includes('|') || kinds.includes(name) || Object.hasOwn(SHAPES, name), `no shape is named "${name}"`);
  }
});
