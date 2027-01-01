// The documentation: each page has its folder, the index names it, and no link leads nowhere.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, normalize, relative } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url))); const read = (f) => readFileSync(join(ROOT, f), 'utf8');
const under = (d) => readdirSync(join(ROOT, d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? under(`${d}/${e.name}`) : [`${d}/${e.name}`]));
const ours = ['README.md', 'CLAUDE.md', ...['docs', 'roadmap', 'tools', 'examples'].flatMap(under).filter((f) => f.endsWith('.md') && !f.includes('node_modules'))];
const linksOf = (f) => [...read(f).replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '').matchAll(/\]\(([^)\s]+)\)/g)].map((m) => m[1]).filter((l) => !/^[a-z]+:|^\/\//i.test(l));
// The anchor that GitHub gives a title.
const anchors = (f) => { const seen = new Map(); return new Set(read(f).replace(/```[\s\S]*?```/g, '').split('\n').filter((l) => /^#{1,6}\s/.test(l)).map((l) => { const a = l.replace(/^#+\s+/, '').trim().replace(/\]\([^)]*\)/g, '').toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-'); const n = seen.get(a) ?? 0; seen.set(a, n + 1); return n === 0 ? a : `${a}-${n}`; })); };

test('no link of a page leads nowhere, nor to a title that is not there', () => {
  const lost = ours.flatMap((f) => linksOf(f).flatMap((l) => {
    const [path, title] = l.split('#'); const to = path === '' ? f : normalize(join(dirname(f), decodeURIComponent(path))); if (!existsSync(join(ROOT, to))) return [`${f} → ${l}`];
    return title && to.endsWith('.md') && !anchors(to).has(title) ? [`${f} → ${l}: no such title`] : [];
  }));
  assert.deepEqual(lost, []);
});
test('each page is in the folder of its question, and the index names it', () => {
  const beside = readdirSync(join(ROOT, 'docs')).filter((n) => !statSync(join(ROOT, 'docs', n)).isDirectory()); assert.deepEqual(beside, ['README.md', 'project.md'], 'a page has a folder; project.md only shows the way to older products');
  const named = new Set(linksOf('docs/README.md').map((l) => normalize(join('docs', l)))); assert.deepEqual(under('docs').filter((f) => f.endsWith('.md') && !['docs/README.md', 'docs/project.md'].includes(f) && !named.has(f)), []);
});
test('the code and its help name pages that are there', () => {
  const lost = execFileSync('git', ['ls-files', 'src', 'templates', 'tools', 'prompts', 'CLAUDE.md'], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter((f) => /\.(mjs|js|md|yaml)$/.test(f) && existsSync(join(ROOT, f)) && !/^src\/(practices|interfaces\/console\/console-demo-fleet)\.mjs$/.test(f))
    .flatMap((f) => [...read(f).matchAll(/(?<![\w/.-])docs\/[\w/-]+\.md/g)].map((m) => m[0]).filter((p) => !existsSync(join(ROOT, p))).map((p) => `${relative('.', f)}: ${p}`));
  assert.deepEqual(lost, []);
});
