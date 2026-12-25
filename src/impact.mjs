// THE MAP: which existing tests reach the files a task changes. Pure functions, no input or output.
//
// Telling a small model which tests its change may break prevents more regressions than telling it to be careful.
// The map is read from the imports, so it can miss a test: it chooses what is played FIRST, never what is left out.

import { posix } from 'node:path';

const { dirname, join, basename } = posix;
const SCRIPT = /\.[cm]?[jt]sx?$/;
export const READABLE = /\.([cm]?[jt]sx?|py|swift|kt|java|go|rs|rb)$/;

const unique = (list) => [...new Set(list)];
const all = (text, re) => [...text.matchAll(re)].map((m) => m.slice(1).find(Boolean));
const scriptImports = (text) => all(text, /(?:\bfrom\s{0,9}|\bimport\s{0,9}\(?\s{0,9}|\brequire\s{0,9}\(\s{0,9}|\bmock\s{0,9}\(\s{0,9})(?:'([^'\n]{1,300})'|"([^"\n]{1,300})")/g);
const pythonImports = (text) => [
  ...all(text, /^[ \t]{0,40}import[ \t]{1,9}([\w.]{1,300})/gm),
  ...[...text.matchAll(/^[ \t]{0,40}from[ \t]{1,9}([\w.]{1,300})[ \t]{1,9}import[ \t]{1,9}\(?([\w ,*\n]{1,3000})/gm)].flatMap(([, from, names]) => [from, ...names.split(/[,\n]/).map((n) => n.trim().split(/\s+/)[0]).filter((n) => /^\w+$/.test(n)).map((n) => (from.endsWith('.') ? `${from}${n}` : `${from}.${n}`))]),
];
// In a language whose files do not import each other by path, a test reaches a file when it names a type declared there.
const declared = (text) => unique(all(text, /\b(?:class|struct|enum|protocol|interface|object|actor|trait|type|module|func|fn)[ \t]{1,9}([A-Z]\w{3,80})\b/g));

const tongue = (p) => ({ java: 'kt' })[p.split('.').at(-1)] ?? p.split('.').at(-1);

const ENDINGS = ['', '.ts', '.tsx', '.mts', '.js', '.jsx', '.mjs', '.cjs', '/index.ts', '/index.tsx', '/index.js', '/index.mjs'];
const oneOf = (files, stem) => {
  const bare = stem.replace(/\.[cm]?jsx?$/, '');
  return [...ENDINGS.map((e) => `${stem}${e}`), ...(bare === stem ? [] : ENDINGS.slice(1).map((e) => `${bare}${e}`))].find((f) => files.has(f));
};
const above = (folder) => (folder === '.' || folder === '/' ? ['.'] : [folder, ...above(dirname(folder))]);

const scriptTarget = (files, packages, from, spec) => {
  if (spec.startsWith('.')) return oneOf(files, join(dirname(from), spec));
  const name = Object.keys(packages).find((n) => spec === n || spec.startsWith(`${n}/`));
  if (name) {
    const rest = spec.slice(name.length + 1);
    return [rest, `src/${rest}`, ...(rest === '' ? ['index', 'src/index'] : [])].map((r) => oneOf(files, join(packages[name], r))).find(Boolean);
  }
  // `@/x` or `~/x`: by habit, the source folder of the nearest package.
  const alias = spec.match(/^[@~]\/(.+)$/);
  return alias ? above(dirname(from)).flatMap((d) => [join(d, 'src', alias[1]), join(d, alias[1])]).map((s) => oneOf(files, s)).find(Boolean) : undefined;
};
const pythonTarget = (files, from, spec) => {
  const dots = spec.match(/^\.*/)[0].length;
  const path = spec.slice(dots).replaceAll('.', '/');
  const roots = dots > 0 ? [join(dirname(from), ...Array(dots - 1).fill('..'))] : above(dirname(from)).flatMap((d) => [d, join(d, 'src')]);
  return roots.flatMap((r) => [`${join(r, path)}.py`, join(r, path, '__init__.py')]).find((f) => files.has(f));
};

// The tests that reach one of the changed files, nearest first. `files` maps each path to its text; `packages` maps
// the name of a package of the repository to its folder.
export const affectedTests = (files, changed, isTest, { packages = {}, depth = 6 } = {}) => {
  const users = new Map();
  const uses = (from, to) => { if (to && to !== from) { const list = users.get(to); if (list) list.push(from); else users.set(to, [from]); } };
  const named = [];
  files.forEach((text, path) => {
    if (SCRIPT.test(path)) scriptImports(text).forEach((s) => uses(path, scriptTarget(files, packages, path, s)));
    else if (path.endsWith('.py')) pythonImports(text).forEach((s) => uses(path, pythonTarget(files, path, s)));
    else if (isTest(path)) named.push([path, new Set(text.match(/\b[A-Z]\w{3,}\b/g) ?? [])]);
  });
  const far = new Map(changed.map((p) => [p, 0]));
  for (let ring = changed, d = 1; ring.length > 0 && d <= depth; d += 1) {
    ring = unique(ring.flatMap((p) => users.get(p) ?? [])).filter((p) => !far.has(p));
    ring.forEach((p) => far.set(p, d));
  }
  changed.filter((p) => !SCRIPT.test(p) && !p.endsWith('.py') && files.has(p)).forEach((p) => {
    const types = declared(files.get(p));
    named.filter(([t]) => tongue(t) === tongue(p)).forEach(([t, words]) => { if (!far.has(t) && types.some((n) => words.has(n))) far.set(t, 1); });
  });
  const stems = changed.map((p) => basename(p).split('.')[0].toLowerCase()).filter((s) => s.length > 3 && s !== 'index');
  const namesake = (p) => (stems.some((s) => basename(p).toLowerCase().startsWith(s)) ? 0 : 1);
  return [...far].filter(([p]) => isTest(p) && !changed.includes(p)).sort(([a, x], [b, y]) => x - y || namesake(a) - namesake(b) || a.localeCompare(b)).map(([p]) => p);
};

// The files of the repository that a plan names, written in full or, when only one file answers, by their end.
export const filesNamed = (text, paths) => {
  const words = unique(text.slice(0, 200_000).split(/[^\w@./+-]+/)).filter((w) => w.length < 300 && /[\w+-]\.[A-Za-z]{1,6}\.?$/.test(w)).map((w) => w.replace(/^\.\//, '').replace(/\.$/, ''));
  const known = new Set(paths);
  const byName = new Map();
  paths.forEach((p) => { const list = byName.get(basename(p)); if (list) list.push(p); else byName.set(basename(p), [p]); });
  return unique(words.flatMap((w) => {
    if (known.has(w)) return [w];
    const ends = (byName.get(basename(w)) ?? []).filter((p) => p.endsWith(`/${w}`));
    return ends.length === 1 ? ends : [];
  }));
};
