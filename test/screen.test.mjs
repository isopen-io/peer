import assert from 'node:assert/strict';
import { test } from 'node:test';
import { playSteps } from '../src/acceptance.mjs';
import { summarise } from '../tools/screen.mjs';

const fake = (screens) => { const done = []; let at = 0; return { done, tool: async (port, verb, ...rest) => { if (verb === 'read') return { ok: true, text: screens[Math.min(at, screens.length - 1)] }; done.push([verb, ...rest].join(' ')); at += verb === 'tap' ? 1 : 0; return { ok: true, text: 'ok' }; } }; };

test('steps follow the screen, and "done" ends them when a session is already open', async () => {
  const steps = [{ if: ['home'], done: true }, { if: ['welcome'], tap: 'signIn' }, { wait: ['name'] }, { tap: 'name', type: '{username}' }];
  const out = fake(['welcome', 'name field']);
  await playSteps(1, steps, { username: 'ada' }, out.tool);
  assert.deepEqual(out.done, ['tap signIn', 'tap name', 'type ada']);
  const open = fake(['home']);
  await playSteps(1, steps, { username: 'ada' }, open.tool);
  assert.deepEqual(open.done, []);
});
test('a password is never typed when no masked field is on screen', async () => {
  const out = fake(['TextField (1,2) "name"']);
  await assert.rejects(playSteps(1, [{ secure_field: true, password: true }], { username: 'ada', keychain: 'none' }, out.tool), /no masked field/);
  assert.deepEqual(out.done, []);
});
test('an app tree keeps what is named and on screen', () => {
  const tree = "Attributes: Application, 0x1\n Window, 0x2, {{0.0, 0.0}, {400.0, 800.0}}\n  Button, 0x3, {{10.0, 20.0}, {20.0, 20.0}}, identifier: 'go', label: 'Go on'\n  Button, 0x4, {{10.0, 2000.0}, {20.0, 20.0}}, label: 'Far'\nPath to element:\n";
  assert.equal(summarise(tree), 'Button (20,30) "Go on" [go]');
});
