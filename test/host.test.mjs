import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, renameSync, symlinkSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';

// Not under /tmp: the sandbox test needs a folder that is neither public nor temporary.
const home = realpathSync(mkdtempSync(join(homedir(), '.peer-test-')));
process.env.PEER_HOME = home;
const { AGENT_BOX, CODE_BOX, genuine, markBoxes, profileFor, reapOrphans, useProject } = await import('../src/host.mjs');
const { MACHINE_FILE } = await import('../src/config.mjs');
after(() => spawnSync('rm', ['-rf', home]));
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };

test('a process that hides its parent, folder and environment is still found', { skip: process.platform !== 'darwin' }, async () => {
  writeFileSync(MACHINE_FILE, 'projects: { demo: { repo: me/demo } }'); markBoxes(); useProject('demo');
  // The very rules the sandbox uses: a protection added there must not blind the search.
  const { unsafe_macos_seatbelt_rules: own } = JSON.parse(readFileSync(profileFor(CODE_BOX), 'utf8'));
  const rules = `(version 1)(allow default)(deny file-write*)(allow file-write* (subpath "${CODE_BOX}"))${own.join('')}`;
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
