import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, renameSync, symlinkSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';

// Not under /tmp: the sandbox test needs a folder that is neither public nor temporary.
const home = realpathSync(mkdtempSync(join(homedir(), '.peer-test-')));
process.env.PEER_HOME = home;
const host = await import('../src/host.mjs');
const { AGENT_BOX, CODE_BOX, genuine, markBoxes, reapOrphans, useProject } = host;
const { profileFor } = await import('../src/platform/darwin.mjs');
const { MACHINE_FILE } = await import('../src/config.mjs');
const rulesOf = (box, closed) => JSON.parse(readFileSync(profileFor({ box, mark: join(box, 'mark'), work: host.P.work, state: host.P.state, closed }), 'utf8')).unsafe_macos_seatbelt_rules;
after(() => spawnSync('rm', ['-rf', home]));
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };

test('a process that hides its parent, folder and environment is still found', { skip: process.platform !== 'darwin' }, async () => {
  writeFileSync(MACHINE_FILE, 'projects: { demo: { repo: me/demo } }'); markBoxes(); useProject('demo');
  // The very rules the sandbox uses: a protection added there must not blind the search.
  const rules = `(version 1)(allow default)(deny file-write*)(allow file-write* (subpath "${CODE_BOX}"))${rulesOf(CODE_BOX).join('')}`;
  const escape = 'use POSIX; if (my $p = fork) { waitpid $p, 0; exit } setsid; if (my $q = fork) { print $q; exit } chdir "/"; close STDOUT; close STDERR; exec "/usr/bin/env", "-i", "/bin/sleep", "60"';
  const r = spawnSync('/usr/bin/sandbox-exec', ['-p', rules, '/usr/bin/perl', '-e', escape], { encoding: 'utf8' });
  const pid = Number(r.stdout);
  assert.ok(pid > 1 && alive(pid), r.stderr);
  reapOrphans();
  await new Promise((done) => setTimeout(done, 200));
  assert.equal(alive(pid), false);
});
test('a folder of the sandbox replaced by a link stops everything', () => {
  mkdirSync(AGENT_BOX, { recursive: true });
  genuine();
  renameSync(AGENT_BOX, `${AGENT_BOX}-moved`); symlinkSync(home, AGENT_BOX);
  assert.throws(genuine, /replaced by a link/);
});
// Last: from here on, this process works beside a task.
test('beside a task, the ports of its acceptance test can be neither taken nor reached', { skip: process.platform !== 'darwin' }, async () => {
  const { createServer } = await import('node:net');
  const { rmSync } = await import('node:fs');
  rmSync(AGENT_BOX, { recursive: true, force: true });
  const listening = createServer().listen(0, '127.0.0.1'); await new Promise((r) => listening.once('listening', r));
  const rules = () => `(version 1)(allow default)${rulesOf(host.AGENT_BOX, Object.values(host.PORTS).flatMap((p) => [p, p + 1, p + 2])).join('')}`;
  const tries = (script) => spawnSync('/usr/bin/sandbox-exec', ['-p', rules(), process.execPath, '-e', script], { encoding: 'utf8', cwd: home }).stdout.trim();
  const bind = (port) => tries(`require('net').createServer().on('error', (e) => { console.log(e.code); process.exit(); }).listen(${port}, '127.0.0.1', () => { console.log('ok'); process.exit(); })`);
  const reach = (port) => tries(`require('net').connect(${port}, '127.0.0.1').on('error', (e) => { console.log(e.code); process.exit(); }).on('connect', () => { console.log('ok'); process.exit(); })`);
  assert.equal(host.besideWork(), false);
  host.aside(); markBoxes();
  assert.equal(host.besideWork(), true, 'an update must not restart the model now');
  for (const port of [8130, 8131, 8132, 8140, 8141, 8142]) { assert.equal(bind(port), 'EPERM'); assert.equal(reach(port), 'EPERM'); }
  assert.equal(bind(0), 'ok'); assert.equal(reach(listening.address().port), 'ok', 'the model still answers');
  listening.close();
});
