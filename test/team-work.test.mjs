// Peers that work for each other on this machine, for real: who gives, who makes, what is proven again, and everything that goes wrong on the way.
import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import { hands, until, world } from './team-hands.mjs';
import { git } from './team-peers.mjs';

let origin; let laptop; let tower;
const WORK = (letter, more = {}) => ({ title: `Make ${letter}`, goal: `The shop says ${letter}.`, criteria: [`${letter}() gives "${letter}"`], zones: [`src/${letter}/**`, `test/${letter}/**`], commit: git(laptop.clone, 'rev-parse', 'origin/main'), ...more });
const handed = async (to, letter, more, options) => { const g = await laptop.do('give.offerTo', [to.name], WORK(letter, more), { project: 'shop', ...options }); assert.equal(g.bids[to.name].able, true, JSON.stringify(g.bids)); const a = await laptop.do('give.award', g.id, to.name); assert.equal(a.state, 'given', a.why); return { id: g.id, ...await to.do('desk.taken', a.award.task) }; };

before(async () => {
  origin = world(); [laptop, tower] = await Promise.all([hands('laptop', { origin, team: '{ give: [tower] }' }), hands('tower', { origin, plan: true, team: '{ take: linked }' })]); await laptop.ok('link', 'here', tower.home);
});

test('work that was given is made like any other, from its commit and in its files, and ends with a delivery', async () => {
  const t = await handed(tower, 'a'); const r = await tower.turn(); assert.equal(r.code, 0, r.text); const task = tower.task(t.request); assert.equal(task.stage, 'closed', r.text); assert.equal((await tower.do('desk.taken', t.id)).state, 'delivered');
});
