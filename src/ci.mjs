// `peer ci`: the checks of .peer/project.yaml, played on a CI runner. No model, no sandbox, no GitHub, no setting of yours.
//
// One description serves both: what Peer plays before it opens a pull request, and what the CI plays after. A job that
// was meant to judge something and could not is a failure, and so is one that played nothing: a green that judged
// nothing is worse than a red.

import { spawn } from 'node:child_process';
import { existsSync, lstatSync, readFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { checkText, readProjectFile, stop } from './config.mjs';
import { hasProgram } from './elsewhere.mjs';
import { APP, run } from './host.mjs';
import { detectKinds, starterFor } from './kinds.mjs';
import { inPlace, placeOf } from './places.mjs';
import { OS } from './platform.mjs';
import { fill, filesFor, quote, reaches, visible, zonesOf } from './rules.mjs';

// The shell of each system, and how it is given a name of a file.
export const shellOf = (os) => (os === 'windows'
  ? { cmd: 'cmd.exe', args: (line) => ['/d', '/s', '/c', `"${line}"`], verbatim: true, quoted: (f) => (/["%\r\n]/.test(f) ? stop(`a file name that cmd.exe cannot be given: ${f}`) : `"${f}"`) }
  : { cmd: '/bin/sh', args: (line) => ['-c', line], verbatim: false, quoted: quote });

const tracked = (root) => { const r = run('git', ['-c', 'core.quotePath=false', 'ls-files', '-z'], { cwd: root }); return r.code === 0 ? r.raw.split('\0').filter(Boolean) : stop(`${root} is not a git repository: ${r.output.trim().slice(-300)}`); };
const isFile = (root) => (p) => lstatSync(join(root, p), { throwIfNoEntry: false })?.isFile() ?? false;
// A command line has a limit: many files are played in several times.
const LINE = 24_000;
export const linesFor = (c, files, quoted) => {
  if (!c.files) return [c.run];
  const mine = filesFor(files, c);
  if (mine.length === 0) return [];
  const groups = mine.reduce((all, f) => { const last = all.at(-1); if (last && last.join(' ').length + f.length < LINE) last.push(f); else all.push([f]); return all; }, []);
  return groups.map((g) => fill(c.run, { files: g.map(quoted).join(' '), dot_files: g.map((f) => quoted(f.startsWith('..') ? f : `./${f}`)).join(' ') }, { quoted: false }));
};

// What this job does with each check: → { c, play } | { c, left: why } | { c, fail: why }.
export const planOf = (list, host, job) => list.map((c) => {
  const here = inPlace(c, host);
  // It says nothing of where it belongs: `jobsFor` gives it to the job of Linux, and another system was never meant for it.
  if (job && !c.ci && !c.on && host.os !== 'linux') return { c, left: 'judged by the job "linux"' };
  if (job && c.ci && c.ci !== job) return { c, left: `judged by the job "${c.ci}"` };
  if (here) return { c, play: true };
  const { nowhere: why } = placeOf({ ...c, ci: undefined }, host, null);
  // Named for this job, or expected on this system: nobody else would say that it was not played.
  if ((job && c.ci === job) || (!c.ci && (!c.on || c.on.includes(host.os)))) return { c, fail: why };
  return { c, left: c.ci ? `judged by the job "${c.ci}"` : why };
});
const listOf = ({ zones, checks }, only) => [...(only ?? Object.keys(zones)).flatMap((z) => zones[z].checks ?? []), ...checks];
// The jobs that a change needs, for a workflow that starts no other. What names no job is played by the one of its system.
export const jobsFor = (project, changed) => {
  const list = listOf(project, changed && zonesOf(changed, project.zones)).filter((c) => !changed || !c.files || filesFor(changed, c).length > 0);
  return [...new Set(list.map((c) => c.ci ?? (!c.on || c.on.includes('linux') ? 'linux' : c.on[0])))].sort();
};

const play = (line, { cwd, shell }) => new Promise((done) => {
  let output = '';
  const p = spawn(shell.cmd, shell.args(line), { cwd, stdio: ['ignore', 'pipe', 'pipe'], windowsVerbatimArguments: shell.verbatim });
  const hear = (to) => (b) => { to.write(b); if (output.length < 64_000_000) output += b; };
  p.stdout.setEncoding('utf8'); p.stderr.setEncoding('utf8');
  p.stdout.on('data', hear(process.stdout)); p.stderr.on('data', hear(process.stderr));
  p.on('error', (e) => done({ code: 127, output: `${output}\n${e.message}` }));
  p.on('close', (code) => done({ code: code ?? 1, output }));
});

const fileOf = (named) => {
  const file = resolve(named ?? '.peer/project.yaml');
  if (!existsSync(file)) stop(`${file} is missing: "peer kinds" prints a first one`);
  // Its patterns are read from the folder that holds `.peer`.
  return { file, root: basename(dirname(file)) === '.peer' ? dirname(dirname(file)) : dirname(file) };
};
export const ci = async ({ job, file: named, jobs = false, base, host = { os: OS, has: (name) => hasProgram(name, process.env.PATH ?? '') } } = {}) => {
  const { file, root } = fileOf(named); const project = readProjectFile(file);
  if (jobs) {
    let changed;
    if (base) { const r = run('git', ['diff', '--name-only', '-z', '--no-renames', '--relative', `${base}...HEAD`], { cwd: root }); if (r.code !== 0) stop(`the change cannot be read from ${base}: ${r.output.trim().slice(-300)}`); changed = r.raw.split('\0').filter(Boolean); }
    return console.log(JSON.stringify(jobsFor(project, changed)));
  }
  const shell = shellOf(host.os); const files = tracked(root).filter(isFile(root));
  const plan = planOf(listOf(project), host, job); const failed = plan.filter((p) => p.fail).map(({ c, fail }) => `${c.name}: it could not be played, ${fail}`);
  Object.entries(project.zones).filter(([, z]) => z.human_only).forEach(([n, z]) => console.log(`– ${n}: left to a person, ${z.human_only}`));
  plan.filter((p) => p.left).forEach(({ c, left }) => console.log(`– ${c.name}: not played here, ${left}`));
  const due = plan.filter((p) => p.play).map(({ c }) => ({ c, lines: linesFor(c, files, shell.quoted) }));
  due.filter((d) => d.lines.length === 0).forEach(({ c }) => console.log(`– ${c.name}: no file for it`));
  const mine = due.filter((d) => d.lines.length > 0); let played = 0;
  if (mine.length > 0 && project.prepare) {
    console.log(`\n▸ prepare: ${project.prepare.run}`);
    if ((await play(project.prepare.run, { cwd: root, shell })).code !== 0) return stop('the preparation failed: nothing was judged');
  }
  for (const { c, lines } of mine) {
    for (const [i, line] of lines.entries()) {
      const name = lines.length > 1 ? `${c.name} (${i + 1} of ${lines.length})` : c.name;
      console.log(`\n▸ ${name}`);
      const began = Date.now(); const r = await play(line, { cwd: join(root, c.cwd ?? ''), shell });
      const ended = reaches(c.ends, r.output); const ok = (c.accept ?? [0]).includes(r.code) && ended;
      console.log(`${ok ? '✓' : '✗'} ${name} (code ${r.code}, ${Math.round((Date.now() - began) / 1000)} s)`);
      if (!ok) failed.push(`${name}: ${ended ? `code ${r.code}` : `it stops before "${c.ends}"`}`);
    }
    played += 1;
  }
  if (failed.length > 0) return stop(`${failed.length} check(s) refuse this commit:\n${failed.map((f) => `  - ${f}`).join('\n')}`);
  if (played === 0) return stop(`nothing was played${job ? ` by the job "${job}"` : ''}: this says nothing of the commit`);
  return console.log(`\n${played} check(s) pass on ${host.os}`);
};

// --- what a folder holds ----------------------------------------------------------------------------
const HEAVY = 500_000;
export const starterIn = (folder) => {
  const root = resolve(folder); const files = tracked(root);
  const read = (p) => { const s = lstatSync(join(root, p), { throwIfNoEntry: false }); return s?.isFile() && s.size < HEAVY ? readFileSync(join(root, p), 'utf8') : null; };
  const found = detectKinds(files, read);
  if (found.length === 0) return { found, text: null };
  const text = starterFor(found, { files, read });
  // A name in the repository must not make a file that Peer then refuses.
  checkText('project', text);
  return { found, text };
};
export const workflowFor = (base) => readFileSync(join(APP, 'templates/workflows/peer-ci.yml'), 'utf8').replaceAll('__BASE__', JSON.stringify(base));
export const kinds = (folder = '.') => {
  const { found, text } = starterIn(folder);
  if (!text) return stop('nothing known here: describe the project by hand, from templates/project.yaml');
  found.forEach((k) => console.error(visible(`${k.kind}${k.root ? ` in ${k.root}` : ''}: ${k.why}`)));
  // The starter alone goes to the output: it can be sent to a file.
  return console.log(`\n${visible(text)}`.trimStart());
};
