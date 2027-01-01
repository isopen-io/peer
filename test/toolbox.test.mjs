// The tools of the trade: a script says what it needs, Peer fetches that and nothing else, and its own maker comes after.
import { agents, ACCEPT, examiner, file, home, host, origin, put, seen, sh } from './scene.mjs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { after, before, test } from 'node:test';

const { checkText, MACHINE_FILE } = await import('../src/config.mjs');
const { askedFor, libraries, needsOf, unknownNeeds } = await import('../src/toolbox.mjs');
const { runScript, scriptProblems, seen: look } = await import('../src/scripts.mjs');
const { make } = await import('../src/make.mjs'); const { runTask } = await import('../src/pipeline.mjs'); const { inspect } = await import('../src/office/inspect.mjs');
const { clarify } = await import('../src/clarify.mjs'); const { accept, openRequest } = await import('../src/requests.mjs');

const script = (body, needs = '"openpyxl"') => `# /// script\n# requires-python = ">=3.10"\n# dependencies = [\n#   ${needs},\n# ]\n# ///\nimport sys\n${body}\n`;
const BOOK = script("import openpyxl\nw = openpyxl.Workbook(); s = w.active; s.title = 'Costs'\ns.append(['Item', 'Price']); s.append(['A', 10]); s.append(['Total', '=SUM(B2:B2)'])\nw.save(sys.argv[1])");
writeFileSync(MACHINE_FILE, '{}\n');
let absent; before(async () => { absent = (await libraries(['openpyxl'])).problem; });
const needsTools = (t) => { if (absent) t.skip(absent); return Boolean(absent); };

test('a script names what it needs, and only what is in the list is fetched', () => {
  assert.deepEqual(needsOf(script('', '"Python_Pptx>=1.0", \'openpyxl\', "pillow"')), ['python-pptx', 'openpyxl', 'pypdfium2']); assert.equal(needsOf('import os'), null);
  assert.match(scriptProblems('import os')[0], /first lines say what it needs/); assert.deepEqual(scriptProblems(script('', '"lxml==5.3.0", "capstone"')), [], 'any package, unless the owner says otherwise'); assert.deepEqual(needsOf(script('', '"lxml==5.3.0", "openpyxl==3.1.0", "Pandas[excel]>=2"')), ['lxml==5.3.0', 'openpyxl', 'pandas']); writeFileSync(MACHINE_FILE, 'toolbox: { packages: listed }\n'); assert.match(scriptProblems(script('', '"evil", "openpyxl"'))[0], /no evil, and fetches nothing outside its list\. It has: python-docx/);
  assert.equal(askedFor().evil.times, 1); assert.deepEqual(unknownNeeds(['reportlab'], { toolbox: { python: ['reportlab==4.2.5'] } }), []);
  assert.equal(checkText('machine', 'toolbox: { download: ask, python: [reportlab==4.2.5] }').toolbox.download, 'ask'); assert.equal(checkText('machine', '').toolbox.download, 'auto');
  for (const p of ['reportlab', '"x==1 --index-url=http://e"', '"-r==1"']) assert.throws(() => checkText('machine', `toolbox: { python: [${p}] }`), /exact version/, p);
  for (const n of ['python-docx', 'python-pptx', 'openpyxl', 'matplotlib', 'pypdfium2']) { const list = readFileSync(new URL(`../toolbox/${n}.txt`, import.meta.url), 'utf8'); assert.ok(list.split(/\n(?=[a-z])/).every((p) => /==[\w.]+/.test(p) && /--hash=sha256:[0-9a-f]{64}/.test(p)), `${n}: each package has its version and its hash`); }
});
test('nothing is fetched when this machine says so', async () => {
  assert.match((await libraries(['openpyxl'], { toolbox: { download: 'never', python: [] } })).problem, /"never"/);
  assert.match((await libraries(['matplotlib'], { toolbox: { download: 'ask', python: [] } })).problem, /not here yet[\s\S]*peer toolbox add matplotlib|no Python 3\.10/);
});
test('a script makes the file, and what it gets wrong is said', { timeout: 120_000 }, async (t) => {
  if (needsTools(t)) return;
  const { bytes } = await runScript(BOOK, 'xlsx', { title: 'Costs of 2027' }); const { parts, problems } = inspect(bytes, 'xlsx'); assert.deepEqual(problems, []);
  assert.match(parts['docProps/core.xml'].toString(), /<dc:title>Costs of 2027<\/dc:title><dc:creator><\/dc:creator><cp:keywords>AI-generated/);
  const wrong = async (body) => (await runScript(script(body), 'xlsx')).problems.join('\n');
  assert.match(await wrong('raise ValueError("no such column")'), /the script fails:[\s\S]*no such column/); assert.match(await wrong('pass'), /wrote no file/);
  assert.match(await wrong("import os; os.symlink('/etc/passwd', sys.argv[1])"), /wrote no file/); assert.match(await wrong("open(sys.argv[1], 'w').write('hello')"), /not an office file/);
  // Seen only where LibreOffice is.
  const view = await look(bytes, 'xlsx'); if (view.problem) return t.diagnostic(view.problem); assert.equal(view.count, 1); assert.deepEqual(view.errors, []);
  return assert.match((await look((await runScript(BOOK.replace('=SUM(B2:B2)', '=B2/0'), 'xlsx')).bytes, 'xlsx')).errors[0], /"Costs" B3 shows #DIV\/0!/);
});

// A model that answers what the test wrote, one answer after the other.
const answers = []; const asked = []; const model = createServer((q, r) => { let b = ''; q.on('data', (d) => { b += d; }); q.on('end', () => { r.setHeader('connection', 'close'); r.setHeader('content-type', 'application/json'); const { messages } = JSON.parse(b || '{}'); const probe = messages?.length === 1; if (!probe) asked.push(messages); r.end(JSON.stringify({ choices: [{ message: { content: probe ? 'ok' : answers.shift() ?? 'nothing' } }] })); }); });
before(() => new Promise((done) => { model.listen(0, '127.0.0.1', done); })); after(() => model.close());
const machine = (more = '') => writeFileSync(MACHINE_FILE, `models:\n  far: { kind: text, model: x, url: "http://127.0.0.1:${model.address().port}", vision: true }\nuse: { document: far }\n${more}`);
test('peer make has the script corrected, looks at the pages, and keeps the script beside the file', { timeout: 120_000 }, async (t) => {
  if (needsTools(t)) return; machine(); asked.length = 0;
  answers.push(`\`\`\`python\n${BOOK.replace('openpyxl.Workbook', 'openpyxl.Book')}\`\`\``, BOOK, 'RIGHT'); const out = join(home, 'a.xlsx'); await make('excel', 'our costs', { out });
  assert.match(asked[1].at(-1).content, /is refused:[\s\S]*has no attribute 'Book'/); assert.equal(readFileSync(`${out}.py`, 'utf8'), BOOK); assert.equal(JSON.parse(readFileSync(`${out}.json`, 'utf8')).by, 'a script of the model');
  if (asked[2]) { assert.equal(asked[2].at(-1).content[1].type, 'image_url'); assert.equal(asked.length, 3); }
  // A file that exists is changed by a script that opens it.
  answers.length = 0; answers.push(script("import openpyxl\nw = openpyxl.load_workbook('before.xlsx'); w.active['A2'] = 'Changed'\nw.save(sys.argv[1])"), 'RIGHT'); asked.length = 0; await make('sheet', 'rename A', { from: out, out: join(home, 'b.xlsx') });
  assert.match(asked[0][1].content, /B3='=SUM\(B2:B2\)'/); assert.match(Object.values(inspect(readFileSync(join(home, 'b.xlsx')), 'xlsx').parts).join('\n'), /Changed/);
  await assert.rejects(make('sheet', '', { from: out, out: join(home, 'c.xlsx') }), /what to change/);
});
test('an author that reads words alone has the pages looked at by another model, and corrects what it says', { timeout: 120_000 }, async (t) => {
  if (needsTools(t)) return; machine(); writeFileSync(MACHINE_FILE, readFileSync(MACHINE_FILE, 'utf8').replace('vision: true }', 'vision: true }\n  blind: { kind: text, model: y, url: "http://127.0.0.1:' + model.address().port + '" }').replace('use: { document: far }', 'use: { document: blind, vision: far }'));
  asked.length = 0; answers.length = 0; answers.push(BOOK, 'Page 1: the total is cut on the right', BOOK.replace("'Price'", "'Cost'"), 'RIGHT'); const out = join(home, 'blind.xlsx'); await make('sheet', 'our costs', { out }); const first = (await look(readFileSync(out), 'xlsx')); if (first.problem) return t.diagnostic(first.problem);
  assert.equal(asked.length, 4); assert.deepEqual(asked.map((m) => Array.isArray(m.at(-1).content)), [false, true, false, true], 'the pictures go to the one that sees alone'); assert.match(asked[1][0].content, /You are the eyes of somebody/); assert.match(asked[2].at(-1).content, /says:\nPage 1: the total is cut/);
  assert.match(readFileSync(`${out}.py`, 'utf8'), /'Cost'/);
});
test('without these tools, or when the model does not manage, Peer makes the file from a text', { timeout: 120_000 }, async () => {
  machine('toolbox: { download: never }\n'); answers.length = 0; asked.length = 0; answers.push(BOOK, 'sheets: 3', 'sheets:\n  - { name: A, columns: [{ header: X }], rows: [[one]] }'); const out = join(home, 'own.xlsx'); await make('sheet', 'x', { out });
  assert.ok(existsSync(`${out}.yaml`) && !existsSync(`${out}.py`)); assert.match(asked[2].at(-1).content, /it needs "sheets"/); assert.match(asked[1][0].content, /description of a workbook, in YAML/);
});

test('a request for documents alone becomes a pull request that holds them, with what they are made from', { timeout: 120_000 }, async (t) => {
  if (needsTools(t)) return;
  const list = (source) => JSON.stringify([{ path: 'docs/costs.xlsx', kind: 'sheet', words: 'what it costs', source }, { path: 'docs/offer.docx', kind: 'document', words: 'the offer', source: 'offer.md' }, { path: 'docs/flow.mmd', kind: 'diagram', words: 'who asks whom', source: 'flow.mmd' }]);
  const plan = `if [ -e ${home}/fake/twice ]; then s="$(cat <<'X'\n${BOOK}X\n)"; else touch ${home}/fake/twice; s='import openpyxl'; fi\n${file('.peer-task/plan.md', 'MEDIA ONLY\n- the offer: docs/offer.docx')}${file('.peer-task/assets.json', list('costs.py'))}printf '%s\\n' "$s" > .peer-task/costs.py\n${file('.peer-task/offer.md', '# Our offer\nTen days.')}${file('.peer-task/flow.mmd', 'sequenceDiagram\n  A->>B: hi')}`;
  agents({ plan, clarify: file('.peer-task/request.md', '# The offer is written\n\n## Context\nx\n\n## Done when\n- [ ] it says ten days'), examiner, review: ACCEPT }); rmSync(join(home, 'fake/twice'), { force: true });
  const from = origin('papers'); put(home, 'fake/bin/gh', `#!/bin/sh\ncase "$1 $2" in "pr list") echo '[]';; "pr create") echo https://x/pull/1; while [ $# -gt 0 ]; do [ "$1" = --body-file ] && cp "$2" ${home}/fake/pr.md; shift; done;; "api repos/me/demo/issues?state=open"*) echo '[]';; *) exit 1;; esac\n`); chmodSync(join(home, 'fake/bin/gh'), 0o755); process.env.PATH = `${home}/fake/bin:${process.env.PATH}`;
  writeFileSync(join(host.P.root, 'project.yaml'), `${sh(from, 'show', 'HEAD:.peer/project.yaml')}\n`);
  const { number } = openRequest('demo', 'an offer'); accept('demo', number, (await clarify(number)).proposal.revision); await runTask(number);
  const task = host.readTask(number); assert.equal(task.stage, 'open'); assert.equal(task.work, 'media');
  assert.deepEqual(host.git('diff', '--name-only', `${task.base}...HEAD`).split('\n').sort(), ['docs/costs.xlsx', 'docs/costs.xlsx.py', 'docs/flow.mmd', 'docs/offer.docx', 'docs/offer.docx.md']);
  const prompts = (w) => seen('.prompt').filter((p) => p.includes(w)); assert.match(prompts('Step: THE PLAN').at(-1), /costs\.py: its first lines say what it needs/); assert.match(prompts('THE REVIEW').at(-1), /docs\/costs\.xlsx: Peer made it from `docs\/costs\.xlsx\.py`\. Read that file whole/);
  const committed = spawnSync('git', ['-C', host.P.work, 'show', 'HEAD:docs/costs.xlsx'], { encoding: 'buffer' }).stdout; assert.deepEqual(inspect(committed, 'xlsx').problems, []);
  const body = readFileSync(join(home, 'fake/pr.md'), 'utf8'); assert.match(body, /## Documents[\s\S]*no macro, no link to another file[\s\S]*`docs\/offer\.docx`: document, `the offer`\. Made from `docs\/offer\.docx\.md`/); assert.match(body, /Open each document above/); assert.doesNotMatch(body, /Made by generators/);
  // What the page lists of it, and gives.
  const { madeBytes, madeOf } = await import('../src/made.mjs'); const made = madeOf('demo'); assert.deepEqual(made.map((m) => [m.id, m.session, m.name, m.kind, m.source, m.url]), [[`${number}.1`, number, 'costs.xlsx', 'sheet', 'docs/costs.xlsx.py', 'https://x/pull/1'], [`${number}.3`, number, 'offer.docx', 'document', 'docs/offer.docx.md', 'https://x/pull/1'], [`${number}.5`, number, 'flow.mmd', 'diagram', null, 'https://x/pull/1']]);
  assert.deepEqual(madeBytes('demo', `${number}.1`), committed); assert.equal(made[0].size, committed.length);
});
