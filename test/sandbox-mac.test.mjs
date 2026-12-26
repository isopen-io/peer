// The real sandbox of a Mac: what Apple's own libraries write in their temporary folder lands in the box, and nowhere else.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { OS } from '../src/platform.mjs';

const { withoutSandbox } = OS === 'macos' ? await import('./real-sandbox.mjs') : { withoutSandbox: 'another system' };
const skip = withoutSandbox;
const home = realpathSync(mkdtempSync(join(homedir(), '.peer-test-'))); process.env.PEER_HOME = home;
const { MACHINE_FILE } = await import('../src/config.mjs'); const host = await import('../src/host.mjs');
const root = join(home, 'projects/demo'); const clone = join(root, 'repo'); const work = join(root, 'work');
const place = (name) => (skip ? '' : spawnSync('/usr/bin/getconf', [name], { encoding: 'utf8' }).stdout.trim());
const [temp, cache] = ['DARWIN_USER_TEMP_DIR', 'DARWIN_USER_CACHE_DIR'].map(place);
const ours = (d) => readdirSync(d).filter((n) => n.startsWith('io.isopen.peer.')); const before = skip ? [] : [...ours(temp), ...ours(cache)];
after(() => { rmSync(home, { recursive: true, force: true }); if (!skip) [temp, cache].forEach((d) => ours(d).filter((n) => !before.includes(n)).forEach((n) => rmSync(join(d, n), { force: true }))); });
if (!skip) {
  writeFileSync(MACHINE_FILE, 'projects: { demo: { repo: a/b, base: main } }\n'); mkdirSync(join(clone, '.peer'), { recursive: true });
  writeFileSync(join(clone, '.peer/project.yaml'), 'zones: { app: { paths: ["src/**"], checks: [{ name: ok, run: "true" }] } }\n');
  spawnSync('/bin/sh', ['-c', `cd "${clone}" && git init -q -b main . && git add -A && git -c user.name=t -c user.email=t@t commit -qm x && git update-ref refs/remotes/origin/main HEAD && git worktree add -q --detach "${work}"`]);
  host.useProject('demo', root); process.on('exit', () => spawnSync('git', ['-C', clone, 'worktree', 'prune']));
}
// What Foundation asks the system, xcodegen and swiftc among others: 65537 and 65538 are the two folders.
const asks = 'import os; t, c = (os.path.join(os.confstr(n), "made") for n in (65537, 65538)); open(t, "w"); open(c, "w"); print(t, c)';
test('a program of the system finds a temporary folder and a cache it may write', { skip, timeout: 60_000 }, async () => {
  const r = await host.inSandbox(['/usr/bin/python3', '-I', '-c', asks]);
  assert.match(r.output, /\/T\/io\.isopen\.peer\.[0-9a-f]{16}\/made .*\/C\/io\.isopen\.peer\.[0-9a-f]{16}\/made$/m);
  for (const d of ['tmp', 'cache']) assert.ok(existsSync(join(host.CODE_BOX, d, 'made')), d);
});
test('the folders of the other programs stay closed, and so do the links and the choice of the compiler', { skip, timeout: 60_000 }, async () => {
  const name = `peer-test-${process.pid}`; const mine = ours(temp).find((n) => !before.includes(n)); assert.ok(mine);
  const script = `for d in "${temp}" "${cache}"; do for f in "$d/${name}" "$d/${mine}/xcrun_db" "$d/${mine}/XCRUN_DB-x"; do (echo x > "$f") 2>/dev/null && echo "WROTE $f"; done; rm "$d/${mine}" 2>/dev/null && echo REMOVED; done
    cd "${host.CODE_BOX}"; for d in tmp cache; do mv $d moved 2>/dev/null && echo "MOVED $d"; (echo x > $d/ok) || echo "CLOSED $d"; done; mv "${host.CODE_BOX}" "/private/tmp/opencode-pty-${process.getuid()}/moved" 2>/dev/null && echo "MOVED all"; true`;
  const { output } = await host.inSandbox(['/bin/sh', '-c', script]);
  assert.equal(output, ''); assert.ok(!existsSync(join(temp, name)) && ours(temp).includes(mine) && ours(cache).includes(mine));
});
test('a link to a Peer that is gone is forgotten; the others stay', { skip }, async () => {
  const { symlinkSync } = await import('node:fs'); const [gone, kept] = ['0', '1'].map((c) => join(temp, `io.isopen.peer.${c.repeat(15)}f`));
  symlinkSync(join(home, 'nobody/box/code/tmp'), gone); symlinkSync(join(home, 'box/other/tmp'), kept);
  const { platform } = await import('../src/platform.mjs'); platform().shell.env(join(home, 'box/third'));
  const left = ours(temp).map((n) => join(temp, n)); assert.ok(!left.includes(gone) && left.includes(kept));
});
