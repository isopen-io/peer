// `peer update`, played on small copies of Peer: a server, and the folder where it is installed.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const PEER = dirname(dirname(fileURLToPath(import.meta.url)));
const root = mkdtempSync(join(tmpdir(), 'peer-update-'));
after(() => rmSync(root, { recursive: true, force: true }));
const g = (cwd, ...a) => { const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], { cwd, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
const write = (d, f, text) => { mkdirSync(dirname(join(d, f)), { recursive: true }); writeFileSync(join(d, f), text); };

const world = (name) => {
  const at = join(root, name); const work = join(at, 'work'); const app = join(at, 'home/app'); const home = join(at, 'user');
  mkdirSync(work, { recursive: true });
  ['bin/peer', 'installer-peer.sh'].forEach((f) => cpSync(join(PEER, f), join(work, f)));
  // The command as far as an update needs it.
  write(work, 'src/cli.mjs', "console.log(process.argv[2] === 'updated' ? 'FOLLOWED' : 'help');\n");
  write(work, 'package-lock.json', '1'); write(work, '.gitignore', 'node_modules\n');
  g(work, 'init', '-q', '-b', 'main'); g(work, 'add', '-A'); g(work, 'commit', '-qm', 'first');
  g(at, 'clone', '-q', '--bare', 'work', 'origin.git'); g(work, 'remote', 'add', 'origin', join(at, 'origin.git'));
  mkdirSync(join(at, 'home')); g(at, 'clone', '-q', join(at, 'origin.git'), app); mkdirSync(join(app, 'node_modules/yaml'), { recursive: true });
  write(home, '.local/bin/npm', '#!/bin/sh\necho ran >> "$HOME/npm.log"\n[ ! -f "$HOME/npm-fails" ]\n'); chmodSync(join(home, '.local/bin/npm'), 0o755);
  // Never the real ones: each says its version from a file, and an upgrade writes the next one.
  const tool = (name, body) => { write(home, `.local/bin/${name}`, `#!/bin/bash\ncd "$HOME"; echo "${name} $*" >> calls\n${body}\n`); chmodSync(join(home, '.local/bin', name), 0o755); };
  tool('brew', `case "$1 $2" in
  "list --pinned") cat pinned 2>/dev/null ;;
  "list --cask") [ -f v/codex ] && echo "codex $(cat v/codex)" ;;
  "list --versions") [ -f "v/$3" ] && echo "$3 $(cat "v/$3")" ;;
  upgrade*) for last; do :; done; [ ! -f "fails/$last" ] || { echo "Error: no bottle for $last" >&2; exit 1; }; [ ! -f "next/$last" ] || cp "next/$last" "v/$last" ;;
esac`);
  tool('claude', '[ "$1" != update ] || cp next/claude v/claude 2>/dev/null || true; echo "$(cat v/claude) (Claude Code)"');
  tool('uv', 'case "$2" in list) [ ! -f v/mflux ] || echo "mflux v$(cat v/mflux)" ;; upgrade) cp "next/$3" "v/$3" ;; esac');
  const has = (versions, at_ = 'v') => Object.entries(versions).forEach(([n, v]) => write(home, `${at_}/${n}`, v));
  has({ splash: '1.9.1', git: '2.50.1', claude: '2.1.0' });
  const calls = () => (existsSync(join(home, 'calls')) ? readFileSync(join(home, 'calls'), 'utf8') : '');
  const update = (word = 'update') => { const r = spawnSync('/bin/bash', [join(app, 'bin/peer'), word], { encoding: 'utf8', env: { ...process.env, HOME: home, PEER_HOME: join(at, 'home') } }); return { code: r.status, text: `${r.stdout}${r.stderr}` }; };
  const deliver = (files, message = 'second') => { Object.entries(files).forEach(([f, t]) => write(work, f, t)); g(work, 'add', '-A'); g(work, 'commit', '-qm', message); g(work, 'push', '-q', 'origin', 'main'); return g(work, 'rev-parse', 'HEAD'); };
  return { app, home, has, calls, update, deliver, head: () => g(app, 'rev-parse', 'HEAD'), installs: () => (existsSync(join(home, 'npm.log')) ? readFileSync(join(home, 'npm.log'), 'utf8').trim().split('\n').length : 0) };
};

test('update and upgrade take the latest version, say what changed, and install libraries only when they changed', () => {
  const w = world('plain');
  assert.match(w.update().text, /already the latest/);
  // The installer itself changes under the script that is running.
  const next = w.deliver({ 'docs/x.md': 'x', 'installer-peer.sh': `# longer\n${readFileSync(join(PEER, 'installer-peer.sh'), 'utf8')}` }, 'Say more');
  const r = w.update('upgrade');
  assert.equal(r.code, 0, r.text); assert.equal(w.head(), next); assert.match(r.text, /1 change\(s\)\n {4}Say more\nFOLLOWED/);
  assert.equal(w.installs(), 0);
  w.deliver({ 'package-lock.json': '2' });
  assert.equal(w.update().code, 0); assert.equal(w.installs(), 1);
});
test('update also brings each tool of Peer up to date; upgrade leaves them alone', () => {
  const w = world('tools');
  w.has({ splash: '1.9.2', claude: '2.2.0', mflux: '0.9', codex: '2' }, 'next'); w.has({ mflux: '0.8', codex: '1' });
  let r = w.update('upgrade');
  assert.equal(r.code, 0, r.text); assert.equal(w.calls(), ''); assert.match(r.text, /FOLLOWED/);
  r = w.update();
  assert.equal(r.code, 0, r.text);
  for (const line of [/✓ splash 1\.9\.1 → 1\.9\.2/, /· git 2\.50\.1, the latest/, /✓ codex 1 → 2/, /✓ claude 2\.1\.0 → 2\.2\.0/, /✓ mflux 0\.8 → 0\.9/]) assert.match(r.text, line);
  // Peer's tools and nothing else: no upgrade without a name, and what is not installed stays so.
  assert.doesNotMatch(w.calls(), /upgrade( --\S+)*$/m); assert.doesNotMatch(w.calls(), /upgrade.*(nono|llama)/); assert.doesNotMatch(r.text, /nono/);
  assert.match(r.text, /FOLLOWED\n$/);
});
test('a tool that cannot be updated is named, the others go on, and a pinned one is kept', () => {
  const w = world('stuck');
  w.has({ splash: '1.9.2', git: '3', nono: '2' }, 'next'); w.has({ nono: '1' }); w.has({ git: '' }, 'fails'); writeFileSync(join(w.home, 'pinned'), 'nono\n');
  const r = w.update();
  assert.equal(r.code, 1); assert.match(r.text, /✗ git stays at 2\.50\.1: Error: no bottle for git/); assert.match(r.text, /· nono 1, pinned/);
  assert.match(r.text, /✓ splash 1\.9\.1 → 1\.9\.2/); assert.match(r.text, /FOLLOWED/);
});
test('a Peer left on another branch, or that no longer starts, is updated all the same', () => {
  const w = world('astray');
  g(w.app, 'switch', '-q', '-c', 'old');
  w.deliver({ 'src/cli.mjs': 'this is not code' });
  g(w.app, 'fetch', '-q', 'origin'); g(w.app, 'merge', '-q', 'origin/main');
  const next = w.deliver({ 'src/cli.mjs': "console.log('ok');\n" }, 'Start again');
  const r = w.update();
  assert.equal(r.code, 0, r.text); assert.equal(w.head(), next); assert.equal(g(w.app, 'symbolic-ref', '--short', 'HEAD'), 'main');
});
test('a version that cannot start, or install its libraries, gives its place back', () => {
  const w = world('broken'); const before = w.head();
  w.deliver({ 'src/cli.mjs': 'this is not code' });
  let r = w.update();
  assert.equal(r.code, 1); assert.match(r.text, /does not start[\s\S]*The version before is back/); assert.equal(w.head(), before);
  w.deliver({ 'src/cli.mjs': '', 'package-lock.json': '2' });
  writeFileSync(join(w.home, 'npm-fails'), '');
  r = w.update();
  assert.equal(r.code, 1); assert.match(r.text, /cannot be installed/); assert.equal(w.head(), before);
});
test('your own work in that folder is never touched', () => {
  const w = world('mine');
  w.deliver({ 'src/cli.mjs': "console.log('new');\n" });
  write(w.app, 'src/cli.mjs', "console.log('mine');\n"); const before = w.head();
  let r = w.update();
  assert.equal(r.code, 1); assert.match(r.text, /uncommitted work/); assert.equal(w.head(), before); assert.match(readFileSync(join(w.app, 'src/cli.mjs'), 'utf8'), /mine/);
  g(w.app, 'commit', '-qam', 'mine'); const mine = w.head();
  r = w.update();
  assert.equal(r.code, 1); assert.match(r.text, /commits of its own/); assert.equal(w.head(), mine);
});
