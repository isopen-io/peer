import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { sync } from '../src/sync.mjs';

const world = () => {
  const root = mkdtempSync(join(tmpdir(), 'peer-sync-'));
  const g = (cwd, ...a) => { const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], { cwd, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
  g(root, 'init', '-q', '--bare', '-b', 'main', 'origin.git');
  const clone = (n) => { g(root, 'clone', '-q', 'origin.git', n); const d = join(root, n); g(d, 'config', 'user.name', n); g(d, 'config', 'user.email', `${n}@example.com`); return d; };
  const write = (d, f, text) => { writeFileSync(join(d, f), text); g(d, 'add', f); g(d, 'commit', '-qm', f); };
  const a = clone('a'); g(a, 'checkout', '-q', '-B', 'main'); write(a, 'shared.txt', 'one\n'); g(a, 'push', '-q', 'origin', 'main');
  return { g, write, a, b: clone('b'), root, clone };
};
const quiet = { log: () => {} };

test('sessions that push at the same moment all get through, and none loses anything', async () => {
  const { g, write, root, clone } = world();
  const all = ['c', 'd', 'e', 'f'].map(clone);
  all.forEach((d, i) => write(d, `file-${i}.txt`, `${i}`));
  await Promise.all(all.map((cwd) => sync({ cwd, tries: 20, ...quiet })));
  assert.deepEqual(g(join(root, 'origin.git'), 'ls-tree', '--name-only', 'main').split('\n'), ['file-0.txt', 'file-1.txt', 'file-2.txt', 'file-3.txt', 'shared.txt']);
});
test('uncommitted work stays as it is while others’ commits arrive', async () => {
  const { write, a, b } = world();
  write(a, 'new.txt', 'x'); await sync({ cwd: a, ...quiet });
  writeFileSync(join(b, 'shared.txt'), 'in progress\n');
  await sync({ cwd: b, ...quiet });
  assert.equal(readFileSync(join(b, 'shared.txt'), 'utf8'), 'in progress\n');
  assert.equal(readFileSync(join(b, 'new.txt'), 'utf8'), 'x');
});
test('a conflict names its files and changes nothing', async () => {
  const { g, write, a, b } = world();
  write(a, 'shared.txt', 'theirs\n'); await sync({ cwd: a, ...quiet });
  write(b, 'shared.txt', 'mine\n'); const before = g(b, 'rev-parse', 'HEAD');
  await assert.rejects(sync({ cwd: b, ...quiet }), /shared\.txt/);
  assert.equal(g(b, 'rev-parse', 'HEAD'), before); assert.equal(g(b, 'status', '--porcelain'), '');
});
test('a push refused for another reason says it at once', async () => {
  const { write, a, root } = world();
  const hook = join(root, 'origin.git/hooks/pre-receive'); writeFileSync(hook, '#!/bin/sh\necho "not allowed here"; exit 1\n'); chmodSync(hook, 0o755);
  write(a, 'x.txt', 'x');
  await assert.rejects(sync({ cwd: a, ...quiet }), /not allowed here/);
});
test('a branch that nobody pushed yet is created, and --pull says there is nothing to take', async () => {
  const { g, write, a, root } = world(); const said = []; const log = (l) => said.push(l);
  g(a, 'checkout', '-q', '-b', 'topic'); write(a, 't.txt', 't');
  await sync({ cwd: a, push: false, log }); assert.match(said.at(-1), /no branch topic yet/);
  await sync({ cwd: a, log }); assert.match(said.at(-1), /created origin\/topic/);
  assert.equal(g(join(root, 'origin.git'), 'rev-parse', 'topic'), g(a, 'rev-parse', 'HEAD'));
});
test('a clone made before the first push takes what came since, and keeps a file in its way', async () => {
  const { g, a, root } = world();
  g(root, 'init', '-q', '--bare', '-b', 'main', 'empty.git'); g(root, 'clone', '-q', 'empty.git', 'late'); const late = join(root, 'late');
  g(a, 'push', '-q', join(root, 'empty.git'), 'main');
  writeFileSync(join(late, 'shared.txt'), 'mine\n'); await assert.rejects(sync({ cwd: late, ...quiet }), /shared\.txt/); assert.equal(readFileSync(join(late, 'shared.txt'), 'utf8'), 'mine\n');
  g(late, 'clean', '-fq'); await sync({ cwd: late, ...quiet });
  assert.equal(readFileSync(join(late, 'shared.txt'), 'utf8'), 'one\n');
});
