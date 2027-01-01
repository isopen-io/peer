// AN OFFICE FILE MADE BY A SCRIPT that a model wrote, with the libraries of the trade. The script runs in the sandbox, in an
// empty folder; its file is read before anybody opens it, then turned into pages that whoever judges it can look at.

import { closeSync, constants, existsSync, fstatSync, lstatSync, mkdirSync, mkdtempSync, openSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import { settings } from './ask.mjs';
import { HOME } from './config.mjs';
import { APP, inFolder, now, run } from './host.mjs';
import { fileProblems } from './office/any.mjs';
import { errorsIn, inspect, seal } from './office/inspect.mjs';
import { isMedia } from './rules.mjs';
import { known, libraries, needsOf, unknownNeeds } from './toolbox.mjs';

export const SCRIPTED = ['docx', 'pptx', 'xlsx'];
const MOST = 50 * 1024 ** 2; const MINUTES = 5;
// A file that hostile code left: never through a link, never a pipe that would hold Peer.
export const taken = (folder, name) => {
  const at = join(folder, name); if (!lstatSync(at, { throwIfNoEntry: false })?.isFile()) return null; const fd = openSync(at, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try { const s = fstatSync(fd); return s.isFile() && s.size <= MOST ? readFileSync(fd) : null; } finally { closeSync(fd); }
};
export const inside = async (work) => { mkdirSync(join(HOME, 'made'), { recursive: true }); const at = mkdtempSync(join(HOME, 'made', 'script-')); try { return await work(at); } finally { rmSync(at, { recursive: true, force: true }); } };
const environment = (libs) => ({ PYTHONPATH: libs.path.join(delimiter), PYTHONDONTWRITEBYTECODE: '1', PYTHONNOUSERSITE: '1', PYTHONHASHSEED: '0', PYTHONIOENCODING: 'utf-8', MPLBACKEND: 'Agg', LANG: 'C.UTF-8' });
export const OFFICE = ['soffice', 'libreoffice', '/Applications/LibreOffice.app/Contents/MacOS/soffice'];
let office; export const officeProgram = () => { office ??= OFFICE.find((n) => run(n, ['--version'], { timeout: 60_000 }).code === 0) ?? ''; return office || null; };

// Runs one of Peer's own readings on a file, there too: a library that opens a hostile file is not trusted either.
// `fetch`: whether the library may be fetched now, which takes the whole program for as long as it lasts.
const reading = (names, files, args, { fetch = true } = {}) => inside(async (at) => {
  const all = settings(); const libs = await libraries(names, fetch ? all : { ...all, toolbox: { ...all.toolbox, download: all.toolbox.download === 'never' ? 'never' : 'ask' } }); if (libs.problem) return { problem: libs.problem };
  Object.entries(files).forEach(([n, b]) => writeFileSync(join(at, n), b));
  const r = await inFolder([libs.program, '-s', join(APP, 'tools/office.py'), ...args], { work: at, read: libs.read, env: environment(libs), minutes: MINUTES });
  return r.code === 0 ? { text: r.output.trim(), pages: readdirSync(at).filter((f) => /^page-\d+\.png$/.test(f)).sort((a, b) => parseInt(a.slice(5), 10) - parseInt(b.slice(5), 10)).map((f) => taken(at, f)).filter(Boolean) } : { problem: r.output.trim().slice(-600) };
});
const LIBRARY = { docx: 'python-docx', pptx: 'python-pptx', xlsx: 'openpyxl', pdf: 'pypdfium2' };
// What an existing file holds, in words, for the model that will change it or start from it. `rows`: of each table, at most.
export const outlineOf = (bytes, file, { rows = 60, fetch } = {}) => reading([LIBRARY[file]], { [`file.${file}`]: bytes }, ['outline', `file.${file}`, String(rows)], { fetch });
// A design is what a browser shows of it. It has no address to reach there, and loads nothing.
const BROWSERS = ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium', '/opt/google/chrome/chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'];
const drawn = async (bytes, file) => {
  const program = BROWSERS.find((f) => existsSync(f)); if (!program) return { problem: 'no Chrome is here to show it' };
  return inside(async (at) => {
    writeFileSync(join(at, `file.${file}`), bytes);
    const r = await inFolder([program, '--headless', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--no-first-run', `--user-data-dir=${join(at, 'profile')}`, '--window-size=1280,1600', `--screenshot=${join(at, 'page.png')}`, `file://${join(at, `file.${file}`)}`], { work: at, minutes: 2, read: program.startsWith('/Applications') ? [program.split('/Contents/')[0]] : [] });
    const page = taken(at, 'page.png'); return page ? { pages: [page], count: 1, errors: [] } : { problem: `the browser showed nothing of it: ${r.output.trim().slice(-300)}` };
  });
};
export const PAGED = [...SCRIPTED, 'odt', 'ods', 'odp', 'rtf', 'pdf', 'html', 'svg'];
// Its pages as pictures, and what its formulas give, as LibreOffice shows them. → { pages, count, errors } or { problem }
export const seen = async (bytes, file, most = 8) => {
  if (isMedia('image', bytes)) return { pages: [bytes], count: 1, errors: [] }; if (!PAGED.includes(file)) return { pages: [], count: 0, errors: [], problem: `nothing here shows a .${file} file: nobody has seen it` };
  if (['html', 'svg'].includes(file)) return drawn(bytes, file);
  if (file === 'pdf') { const r = await reading(['pypdfium2'], { 'file.pdf': bytes }, ['pages', 'file.pdf', String(most)]); return r.problem ? { problem: `its pages could not be drawn: ${r.problem}` } : { pages: r.pages, count: Number(r.text.split('\n')[0]) || 0, errors: [] }; }
  const program = officeProgram(); if (!program) return { problem: 'LibreOffice is not here, so nobody saw its pages: brew install --cask libreoffice, or your system\'s package' };
  const made = await inside(async (at) => {
    writeFileSync(join(at, `file.${file}`), bytes); const go = (to, out) => inFolder([program, `-env:UserInstallation=file://${join(at, 'profile')}`, '--headless', '--convert-to', to, '--outdir', join(at, out), join(at, `file.${file}`)], { work: at, minutes: MINUTES, read: program.startsWith('/Applications') ? ['/Applications/LibreOffice.app'] : [] });
    const r = await go('pdf', 'shown'); if (file === 'xlsx') await go('xlsx', 'counted');
    return { pdf: taken(join(at, 'shown'), 'file.pdf'), counted: file === 'xlsx' ? taken(join(at, 'counted'), 'file.xlsx') : null, output: r.output };
  });
  if (!made.pdf) return { problem: `LibreOffice cannot open it: ${made.output.trim().slice(-300)}`, broken: true };
  const { parts } = made.counted ? inspect(made.counted, 'xlsx') : {}; const r = await reading(['pypdfium2'], { 'file.pdf': made.pdf }, ['pages', 'file.pdf', String(most)]);
  return { pdf: made.pdf, errors: parts ? errorsIn(parts) : [], pages: r.pages ?? [], count: Number(r.text?.split('\n')[0]) || 0, ...(r.problem ? { problem: `its pages could not be drawn: ${r.problem}` } : {}) };
};

const HEAD = 'its first lines say what it needs:\n# /// script\n# dependencies = ["python-pptx"]\n# ///';
// `bare`: Python alone may be enough, which it never is for an office file.
export const scriptProblems = (script, { bare = false } = {}) => {
  if (!script?.trim()) return ['it is empty']; if (script.length > 200_000) return [`${script.length} characters, 200000 at most`];
  const needs = needsOf(script); if (needs === null || (needs.length === 0 && !bare)) return [bare ? HEAD.replace('["python-pptx"]', '[]') : HEAD];
  const wrong = unknownNeeds(needs); return wrong.length > 0 ? [`this computer has no ${wrong.join(', ')}, and fetches nothing outside its list. It has: ${Object.entries(known()).map(([n, s]) => `${n} (${s})`).join('; ')}. Only the owner of this computer can add another one`] : [];
};
// → { bytes, parts }, { problems } that the author of the script corrects, or { absent }: the tools cannot be had here.
// `given`: the files it finds beside it, by name; `repository`: a folder it may only read.
export const runScript = async (script, file, { given = {}, repository, ai = true, title } = {}) => {
  const office = SCRIPTED.includes(file); const wrong = scriptProblems(script, { bare: !office }); if (wrong.length > 0) return { problems: wrong };
  const libs = await libraries(needsOf(script)); if (libs.problem) return { absent: libs.problem };
  return inside(async (at) => {
    writeFileSync(join(at, 'make.py'), script);
    for (const [n, b] of Object.entries(given)) { mkdirSync(join(at, n, '..'), { recursive: true }); writeFileSync(join(at, n), b); }
    now({ doing: `making a .${file} file` });
    const r = await inFolder([libs.program, '-s', 'make.py', `result.${file}`], { work: at, read: [...libs.read, ...(repository ? [repository] : [])], env: { ...environment(libs), ...(repository ? { REPOSITORY: repository } : {}) }, minutes: MINUTES });
    if (r.code !== 0) return { problems: [`the script fails:\n${r.output.trim().split('\n').slice(-15).join('\n').slice(0, 2500)}`] };
    const bytes = taken(at, `result.${file}`); if (!bytes) return { problems: [`it wrote no file at sys.argv[1], which is result.${file}, or one above ${MOST / 1024 ** 2} MB`] };
    if (!office) { const problems = fileProblems(bytes, file); return problems.length > 0 ? { problems } : { bytes }; }
    const { parts, problems } = inspect(bytes, file); return problems.length > 0 ? { problems } : { bytes: seal(parts, { ai, title }), parts };
  });
};
