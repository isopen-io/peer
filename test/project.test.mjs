// The project as a whole: what its repository shows of each phase, and the next steps that a session proposes.
import { agents, file, home, host, origin, put, seen, sh } from './scene.mjs';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const { checkText, setValue } = await import('../src/config.mjs');
const { DELIVERABLES, DISCIPLINES, disciplinesFor, missingIn, PHASES, readLead, standingLines, standingOf, stepIn } = await import('../src/practices.mjs');
const { lastStanding, practicesHere, standingHere } = await import('../src/standing.mjs');
const { lastLead, lead, leadsOn, takeStep } = await import('../src/lead.mjs'); const { turn } = await import('../src/loop.mjs');
const { cancel, note, requests } = await import('../src/requests.mjs'); const { investigate } = await import('../src/beside.mjs');

const of = (texts, more = {}) => standingOf({ files: Object.keys(texts), read: (f) => texts[f] ?? null, ...more });
const missing = (texts, more) => missingIn(of(texts, more)).map((i) => i.name);
const evidence = (texts, more) => Object.fromEntries(of(texts, more).flatMap((p) => p.items).filter((i) => i.seen).map((i) => [i.name, i.seen]));
const WORDS = 'word '.repeat(60);

test('a repository that holds no program owes no test, no CI and no set-up', () => {
  const study = missing({ 'README.md': 'x', 'studies/price.md': 'x' }); for (const n of ['tests', 'CI', 'set-up', 'conventions', 'known-flaws', 'architecture']) { assert.ok(!study.includes(n), n); assert.ok(missing({ 'a.py': 'x' }).includes(n), n); }
  assert.ok(study.includes('product'));
});
test('each phase asks only for what this kind of product needs, and names the file it saw', () => {
  assert.deepEqual(of({}).map((p) => p.phase), PHASES); const bare = missing({}); for (const n of ['screens', 'contract', 'runbook', 'monitoring', 'on-screen', 'versions']) assert.ok(!bare.includes(n), n);
  assert.ok(['screens', 'on-screen', 'versions'].every((n) => missing({}, { kinds: ['web'] }).includes(n))); assert.ok(['contract', 'runbook', 'monitoring'].every((n) => missing({}, { kinds: ['node-server'] }).includes(n)));
  const full = { 'README.md': `${WORDS}\n\`\`\`sh\nnpm install && npm start\n\`\`\``, 'docs/product.md': 'x', 'ROADMAP.md': 'x', 'docs/adr/0001-one.md': 'x', 'openapi.yaml': 'x', 'package-lock.json': '{}', '.editorconfig': '', 'test/a.test.mjs': '', '.github/workflows/ci.yml': 'run: npm test', '.github/dependabot.yml': '', LICENSE: '', 'CHANGELOG.md': '', '.github/workflows/release.yml': 'name: release', 'docs/guide.md': '', 'docs/runbook.md': '', 'src/health.mjs': "app.get('/healthz', x)", 'SECURITY.md': '' };
  assert.deepEqual(missing(full, { kinds: ['node-server'] }), []); const saw = evidence(full, { kinds: ['node-server'] });
  assert.deepEqual([saw.product, saw.scope, saw.architecture, saw['set-up'], saw.CI, saw.delivery, saw.monitoring], ['docs/product.md', 'ROADMAP.md', 'docs/adr/0001-one.md', 'README.md', '.github/workflows/ci.yml', '.github/workflows/release.yml', 'src/health.mjs']);
});
test('a roadmap says the scope better than a page that also names the product', () => { assert.equal(evidence({ 'docs/product.md': '', 'docs/roadmap.md': '' }).scope, 'docs/roadmap.md'); assert.equal(evidence({ 'docs/product.md': '' }).scope, 'docs/product.md'); });
test('a source file, an example or a dependency is no evidence of a document', () => {
  const others = { 'src/history.mjs': '', 'src/operations/index.mjs': '', 'prompts/spec.md': '', 'examples/a/LICENSE': '', 'node_modules/x/CHANGELOG.md': '', 'src/architecture.mjs': '', 'andp/event_spec.py': '', 'templates/openapi.yaml': '' };
  assert.deepEqual(evidence(others, { kinds: ['node-server'] }), {}); assert.ok(missing({ 'README.md': 'two words' }).includes('product'));
  assert.equal(evidence({}, { tags: ['v2.0.0'] }).changes, 'the tag v2.0.0');
});
test('the project says where something is, or that it does without it, and the names are checked', () => {
  const own = { elsewhere: { licence: 'on the site' }, unneeded: ['known-flaws'] }; assert.equal(evidence({}, { own }).licence, 'on the site'); assert.ok(!standingLines(of({}, { own })).join().includes('known-flaws'));
  assert.doesNotThrow(() => checkText('project', `practices: ${JSON.stringify(own)}`));
  for (const bad of ['{ unneeded: [licens] }', '{ elsewhere: { wiki: x } }', '{ elsewhere: [licence] }', '{ elsewhere: { licence: [x] } }']) assert.throws(() => checkText('project', `practices: ${bad}`), /practices/, bad);
  assert.throws(() => checkText('machine', 'lead: always'), /lead/); assert.equal(checkText('machine', '').lead, 'ask');
});
test('a session gets the practices of its product, and those of the project first', () => {
  assert.deepEqual(disciplinesFor(), ['process', 'software']); assert.deepEqual(disciplinesFor({ kinds: ['web', 'node-server'], documents: true, media: true }), DISCIPLINES);
  for (const n of [...DISCIPLINES, 'lead', 'observe']) assert.ok(readFileSync(new URL(`../practices/${n}.md`, import.meta.url), 'utf8').split('\n').length <= 25, `${n} is short`);
  const steps = readFileSync(new URL('../practices/steps.md', import.meta.url), 'utf8'); for (const kind of ['clarify', 'plan', 'spec', 'test', 'code', 'hidden', 'review', 'security', 'acceptance', 'specialist', 'goal']) { const lines = stepIn(steps, kind); assert.match(lines, /^- /, kind); assert.ok(lines.length < 900 && !lines.includes('##'), kind); } assert.equal(stepIn(steps, 'merge'), '');
  assert.ok(DELIVERABLES.every((d) => PHASES.includes(d.phase) && !d.ask.includes('"')), 'an ask is pasted between quotes');
});

const STEP = { title: 'Anyone can double a number from a terminal', text: 'Add a command that prints the double of its argument, for people who do not write JavaScript. src/double.mjs:1 has the function.', why: 'nobody can use it today', phase: 'build' };
const SAID = { state: 'One function exists, and nobody can use it without writing code.', next: [STEP, { ...STEP, title: 'The README says how to install it', phase: 'release' }] };
test('what a session proposes is read whole, or refused with every reason', () => {
  assert.equal(readLead(JSON.stringify(SAID)).next[0].kind, 'software'); assert.match(readLead('{').problem, /not JSON/); assert.match(readLead(null).problem, /Write `/); assert.match(readLead('[]').problem, /Write `/);
  const bad = readLead(JSON.stringify({ state: 'x', next: [{ ...STEP, phase: 'later', kind: 'magic', why: 3 }, STEP, null] })).problem; for (const r of [/`state`/, /`phase` is one of/, /`kind` is one of/, /`why`/, /same title/, /step 3: expected/]) assert.match(bad, r);
  assert.match(readLead(JSON.stringify({ ...SAID, next: Array(6).fill(STEP) })).problem, /1 to 5/);
});

const project = (n) => { const from = origin(`p${n}`); put(from, 'README.md', 'Doubles.'); put(from, '.peer/practices/software.md', '- OUR OWN RULE'); sh(from, 'add', '-A'); sh(from, 'commit', '-qm', 'readme'); sh(host.P.clone, 'pull', '-q', 'origin', 'main'); return from; };
const writes = (v) => file('.peer-task/lead.json', JSON.stringify(v));
// GitHub answers that there is no issue.
const github = () => { put(home, 'fake/bin/gh', "#!/bin/sh\necho '[]'\n"); chmodSync(join(home, 'fake/bin/gh'), 0o755); if (!process.env.PATH.startsWith(home)) process.env.PATH = `${home}/fake/bin:${process.env.PATH}`; };

test('the repository is read once for each state of its base branch', () => {
  agents({}); const from = project(1); const first = standingHere(); assert.equal(first.phases.find((p) => p.phase === 'verify').items.find((i) => i.name === 'tests').seen, 'test/user.test.mjs');
  assert.equal(standingHere().at, first.at); assert.match(practicesHere(), /### software\n- OUR OWN RULE/);
  put(from, 'LICENSE', 'x'); sh(from, 'add', '-A'); sh(from, 'commit', '-qm', 'licence'); sh(host.P.clone, 'pull', '-q', 'origin', 'main');
  assert.equal(standingHere().phases.find((p) => p.phase === 'release').items[0].seen, 'LICENSE'); assert.equal(lastStanding().sha, sh(from, 'rev-parse', 'HEAD'));
});
test('peer lead gives the session what Peer sees, has a wrong answer corrected, and a step becomes a request', async () => {
  const twice = join(home, 'fake/twice'); rmSync(twice, { force: true }); project(2);
  agents({ lead: `if [ -e ${twice} ]; then ${writes(SAID)}else touch ${twice}; ${writes({ ...SAID, next: [] })}fi` });
  await investigate((again) => lead('people without JavaScript', { again })); const [one, two] = seen('.prompt').filter((p) => p.includes('LEAD THE PROJECT'));
  for (const r of [/people without JavaScript/, /· licence +not seen/, /✓ tests +test\/user\.test\.mjs/, /### lead/, /OUR OWN RULE/, /Open issues:\nnone/]) assert.match(one, r); assert.match(two, /refused[\s\S]*1 to 5 steps/);
  assert.equal(lastLead().next.length, 2); const id = takeStep(1); const [r] = requests('demo'); assert.equal(r.number, id); assert.equal(r.status, 'thinking'); assert.match(r.events.find((e) => e.type === 'said').text, /^Anyone can double[\s\S]*Why now: nobody[\s\S]*Phase: build$/);
  assert.throws(() => takeStep(1), new RegExp(`already ${id}`)); assert.throws(() => takeStep(3), /proposed 2/); assert.ok(!existsSync(join(host.P.work, '.peer-task/lead.json')), 'the tree of the tasks is not touched');
});
test('by itself only when asked to, one step at a time, and not twice for the same state', async () => {
  github(); project(3); agents({ lead: writes(SAID) }); assert.equal(await turn(), 10, 'ask: the loop stays idle'); assert.equal(lastLead(), null);
  setValue('lead', 'idle'); assert.equal(await turn(), 0); const [first] = requests('demo'); assert.match(first.events.find((e) => e.type === 'said').text, /nobody asked for it yet/);
  assert.equal(await leadsOn(), false, 'it waits for an answer'); const calls = () => seen('.prompt').filter((p) => p.includes('LEAD THE PROJECT')).length; assert.equal(calls(), 1);
  cancel('demo', first.number); assert.equal(await leadsOn(), true); assert.equal(calls(), 1, 'the second step was already proposed'); const second = requests('demo').find((r) => r.number !== first.number);
  // Accepted: the next one waits until it is delivered.
  note('demo', second.number, { type: 'proposed', revision: 1, title: 'x', body: 'x' }); note('demo', second.number, { type: 'accepted', revision: 1 }); assert.equal(await leadsOn(), false);
  host.writeTask(second.number, { stage: 'closed' }); assert.equal(await leadsOn(), false, 'nothing is left of that list, and nothing moved'); assert.equal(calls(), 1);
});
test('a session that gives nothing usable is not asked again before the project moves', async () => {
  github(); const from = project(4); agents({ lead: writes({}) }); setValue('lead', 'idle'); assert.equal(await turn(), 10); assert.match(lastLead().problem, /no usable next steps/);
  const calls = () => seen('.prompt').filter((p) => p.includes('LEAD THE PROJECT')).length; assert.equal(calls(), 3); assert.equal(await turn(), 10); assert.equal(calls(), 3);
  sh(from, 'commit', '-q', '--allow-empty', '-m', 'moved'); agents({ lead: writes(SAID) }); setValue('lead', 'idle'); assert.equal(await turn(), 0); assert.equal(requests('demo').length, 1);
});
