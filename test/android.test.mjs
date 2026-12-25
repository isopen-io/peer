import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chmodSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { escapeText, findNode, keyCode, parseDevices, parseTree, treeNodes } from '../tools/android.mjs';
import { screen } from '../tools/screen.mjs';

const XML = `<?xml version='1.0' encoding='UTF-8' standalone='yes' ?>
<hierarchy rotation="0">
<node index="0" text="Sign in" resource-id="me.meeshy.app:id/signIn" class="android.widget.Button" package="me.meeshy.app" content-desc="" clickable="true" bounds="[10,20][110,60]" />
<node index="1" text="" resource-id="me.meeshy.app:id/password" class="android.widget.EditText" package="me.meeshy.app" content-desc="Password" password="true" clickable="true" bounds="[10,100][210,140]" />
<node index="2" text="Hello &amp; welcome" resource-id="" class="android.widget.TextView" package="me.meeshy.app" content-desc="" clickable="false" bounds="[0,0][100,20]" />
</hierarchy>`;

test('a uiautomator dump becomes lines the model reads, masked fields first-class', () => {
  assert.equal(parseTree(XML), 'Button (60,40) "Sign in" [me.meeshy.app:id/signIn]\nSecureTextField (110,120) [me.meeshy.app:id/password] hint "Password"\nTextView (50,10) "Hello & welcome"');
  assert.equal(parseTree('<hierarchy/>'), 'no named element on screen');
});

test('tap finds a node by text, identifier or description, exactly or by a part', () => {
  const nodes = treeNodes(XML);
  assert.equal(findNode(nodes, 'Sign in')?.x, 60);
  assert.equal(findNode(nodes, 'me.meeshy.app:id/password')?.y, 120);
  assert.equal(findNode(nodes, 'Passw', false)?.password, true);
  assert.equal(findNode(nodes, 'sign', false)?.text, 'Sign in');
  assert.equal(findNode(nodes, 'missing'), null);
});

test('keys map to Android key events and typed text is escaped for adb', () => {
  assert.equal(keyCode('Enter'), 66);
  assert.equal(keyCode('66'), '66');
  assert.equal(keyCode('Nope'), null);
  assert.equal(escapeText('hello world'), 'hello%sworld');
  assert.equal(parseDevices('List of devices attached\nemulator-5554\tdevice\n0a1b\toffline\n').join(','), 'emulator-5554');
});

test('the driver speaks the screen language through a fake adb', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'peer-android-test-'));
  const tree = join(folder, 'tree.xml'); writeFileSync(tree, XML);
  const log = join(folder, 'log.jsonl'); const fake = join(folder, 'adb');
  writeFileSync(fake, `#!/usr/bin/env node
import { appendFileSync, copyFileSync, writeFileSync } from 'node:fs';
const args = process.argv.slice(2);
if (args[0] === 'devices') { console.log('List of devices attached\\nfake-1\\tdevice'); process.exit(0); }
const rest = args[0] === '-s' ? args.slice(2) : args;
if (rest[0] === 'get-state') { console.log('device'); process.exit(0); }
if (rest[0] === 'shell' && rest[1] === 'uiautomator') { writeFileSync(process.env.FAKE_ADB_TREE, ${JSON.stringify(XML)}); process.exit(0); }
if (rest[0] === 'pull' && rest[1].endsWith('peer-window.xml')) { copyFileSync(process.env.FAKE_ADB_TREE, rest[2]); process.exit(0); }
if (rest[0] === 'pull' && rest[1].endsWith('peer-screen.png')) { writeFileSync(rest[2], 'PNG'); process.exit(0); }
if (rest[0] === 'shell' && rest[1] === 'input') { appendFileSync(process.env.FAKE_ADB_LOG, JSON.stringify(rest.slice(2)) + '\\n'); process.exit(0); }
process.exit(0);
`);
  chmodSync(fake, 0o755);
  const port = 18300 + Math.floor(Math.random() * 200);
  const child = spawn('node', [join(import.meta.dirname, '../tools/android.mjs'), JSON.stringify({ device: 'fake-1', port, adb: fake })], { env: { ...process.env, FAKE_ADB_TREE: tree, FAKE_ADB_LOG: log }, stdio: 'ignore' });
  try {
    for (let i = 0; i < 50 && !(await screen(port, 'wait', '0')).ok; i += 1) await new Promise((r) => setTimeout(r, 100));
    const { text } = await screen(port, 'read');
    assert.match(text, /SecureTextField \(110,120\)/);
    assert.equal((await screen(port, 'tap', 'Sign in')).text.trim(), 'ok');
    assert.equal((await screen(port, 'type', 'hello world')).text.trim(), 'ok');
    assert.equal((await screen(port, 'key', 'Enter')).text.trim(), 'ok');
    const shot = join(folder, 'screen.png');
    assert.equal((await screen(port, 'shot', shot)).text.trim(), 'ok');
    assert.equal(readFileSync(shot, 'utf8'), 'PNG');
    assert.deepEqual(readFileSync(log, 'utf8').trim().split('\n').map(JSON.parse), [['tap', '60', '40'], ['text', 'hello%sworld'], ['keyevent', '66']]);
  } finally { child.kill(); }
  assert.ok(existsSync(folder));
});
