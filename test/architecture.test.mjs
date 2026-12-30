// The backend, which runs on every node, and the interfaces, which people use: two sides, and one door between them.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, normalize, relative, sep } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url)); const src = join(root, 'src'); const word = (f) => f.split(sep).join('/');
const files = readdirSync(src, { recursive: true }).filter((f) => f.endsWith('.mjs')).map(word); const inside = (f) => f.startsWith('interfaces/');
const named = (f) => [...readFileSync(join(src, f), 'utf8').matchAll(/(['"])(\.{1,2}\/[\w./-]+\.mjs)\1/g)].map(([, , p]) => word(relative(src, normalize(join(src, dirname(f), p)))));

test('nothing of the backend imports an interface: only the entry and the list of what lives beside the loop name one', () => {
  assert.ok(files.filter(inside).length > 20); assert.ok(files.filter((f) => !inside(f)).length > 50);
  assert.deepEqual(files.filter((f) => !inside(f) && named(f).some(inside)).sort(), ['cli.mjs', 'seams.mjs']);
  // What each file names is there: a file that moves takes its names along.
  files.forEach((f) => named(f).filter((p) => !p.startsWith('..')).forEach((p) => assert.ok(files.includes(p), `${f} names ${p}`)));
});

const folder = mkdtempSync(join(tmpdir(), 'peer-node-')); after(() => rmSync(folder, { recursive: true, force: true }));
test('a node works with no interface at all: every file of the backend loads, and the entry still takes the words of a service', () => {
  const app = join(folder, 'app'); for (const d of ['src', 'prompts', 'templates', 'tools', 'package.json']) cpSync(join(root, d), join(app, d), { recursive: true });
  rmSync(join(app, 'src/interfaces'), { recursive: true }); symlinkSync(join(root, 'node_modules'), join(app, 'node_modules'), 'junction');
  const node = (...args) => spawnSync(process.execPath, args, { cwd: app, encoding: 'utf8', env: { ...process.env, PEER_HOME: join(folder, 'home') } });
  const all = node('--input-type=module', '-e', files.filter((f) => !inside(f) && f !== 'cli.mjs').map((f) => `await import('./src/${f}');`).join('\n')); assert.equal(all.status, 0, all.stderr);
  // Never "reap" here: it stops the programs that live in Peer's sandbox, and from a temporary folder others look like them.
  for (const word of ['turn', 'serve-checks']) assert.match(node('src/cli.mjs', word, 'nobody').stderr, /STOPPED: unknown project "nobody"/); assert.match(node('src/cli.mjs', 'status').stderr, /interfaces/);
});
test('without settings nothing is looked for, so nothing of another program is ever stopped', () => {
  const at = join(folder, 'empty'); const r = spawnSync(process.execPath, ['--input-type=module', '-e', `import * as p from '${pathToFileURL(join(root, 'src/platform.mjs'))}'; p.platform().sandbox.strays = () => { throw new Error('looked'); }; (await import('${pathToFileURL(join(root, 'src/host.mjs'))}')).reapOrphans();`], { encoding: 'utf8', env: { ...process.env, PEER_HOME: at } });
  assert.equal(r.status, 0, r.stderr);
});
