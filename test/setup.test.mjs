// What Peer is on a machine: a companion or a backend, chosen when it is installed, and the settings that go with it.
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

process.env.PEER_HOME = mkdtempSync(join(tmpdir(), 'peer-setup-'));
const { checkText, machine, MACHINE_FILE } = await import('../src/config.mjs');
const { chooseMode, ensureMachineFile, MODES, nextSteps } = await import('../src/setup.mjs');

test('a new machine has not chosen, and says both ways to choose', () => {
  ensureMachineFile(); assert.equal(machine().mode, undefined); assert.deepEqual(Object.keys(MODES), ['companion', 'backend']);
  assert.throws(() => checkText('machine', 'mode: both'), /mode: "both" is not one of companion, backend/); assert.throws(() => chooseMode('both'), /peer setup \[companion\|backend\]/);
});
test('a companion has its page and sees its machine; nothing on the machine may be changed, and no terminal opens, before its owner says so', () => {
  chooseMode('companion'); const { mode, dashboard } = machine();
  assert.equal(mode, 'companion'); assert.deepEqual(dashboard, { port: 8012, write: true, hosts: [], machine: true, change: [], terminal: false });
  assert.match(nextSteps(machine()).join('\n'), /^peer init[^]*peer start[^]*Sonde/);
});
test('a backend listens nowhere, and is told its commands', () => {
  chooseMode('backend'); assert.equal(machine().mode, 'backend'); assert.equal(machine().dashboard.port, 0); const said = nextSteps(machine()).join('\n'); assert.match(said, /peer talk/); assert.doesNotMatch(said, /peer start/);
});
test('a port that was chosen stays, and one that is taken is left alone', () => {
  writeFileSync(MACHINE_FILE, 'dashboard: { port: 9000 }\n'); chooseMode('companion'); assert.equal(machine().dashboard.port, 9000);
  writeFileSync(MACHINE_FILE, 'api: { port: 8012 }\n'); chooseMode('companion'); assert.equal(machine().dashboard.port, 8013);
});
