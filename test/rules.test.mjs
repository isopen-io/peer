import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  assertsFailure, branchName, escapingLines, filesFor, fill, flowProblems, hasName, hooksFor, isTest, journalEntry, journalProblems, lostNetwork, matches, missingReview, newFailures, reaches, nextStep, notReady, overBudget, placeholdersIn, protectedPaths,
  compactPlan, decidedIn, journalSection, readAcceptance, readProposal, readReview, resumeBrief, sensitiveReasons, sequence, signatures, stageNotes, stripJournalSection, taskOrder, taskToResume, unannounced, zonesOf,
} from '../src/rules.mjs';
import { MACHINE_DEFAULTS, PROJECT_DEFAULTS } from '../src/config.mjs';

const rules = { ...PROJECT_DEFAULTS.issues, require_milestone: true };
const issue = (over = {}) => ({
  number: 12, title: 'The thread keeps its place', state: 'OPEN', authorAssociation: 'MEMBER', milestone: { title: 'Stable', dueOn: '2027-01-02' },
  labels: [], body: '## Context\nIt jumps.\n\n## Done when\n- [ ] It keeps its place.\n', ...over,
});

test('what can switch a check off is closed to the model, for each kind of product', () => {
  const closed = ['.cargo/config.toml', 'crates/a/.cargo/config', 'clippy.toml', '.clippy.toml', 'rust-toolchain', 'rust-toolchain.toml', 'rustfmt.toml', '.config/nextest.toml', 'deny.toml', 'go.work', 'go.work.sum', '.golangci.yml', 'ruff.toml', 'pkg/.ruff.toml', 'mypy.ini', '.mypy.ini', '.flake8', '.pylintrc', '.coveragerc',
    'pyrightconfig.json', 'uv.toml', 'uv.lock', 'pytest.toml', 'usercustomize.py', 'pytest.ini', 'conftest.py', 'tox.ini', 'setup.cfg', 'analysis_options.yaml', 'dart_test.yaml', 'test/flutter_test_config.dart', 'pubspec_overrides.yaml', 'Directory.Build.rsp', 'MSBuild.rsp', '.config/dotnet-tools.json', '.editorconfig', '.globalconfig', 'a.runsettings', 'a.ruleset',
    'xunit.runner.json', 'stylecop.json', '.checkpatch.conf', 'rules.mk', '.clang-tidy', 'CTestCustom.cmake', 'src/test/resources/junit-platform.properties', 'gradle/libs.versions.toml', 'gradle.properties', 'lint.xml', 'detekt.yml', '.swiftlint.yml', '.swift-version', 'App.xctestplan', 'App.xcodeproj/xcshareddata/xcschemes/App.xcscheme',
    '.mocharc.json', '.taprc', 'spec/support/jasmine.json', 'jest.preset.js', 'ava.config.mjs', 'biome.json', '.oxlintrc.json', 'deno.json', 'jsconfig.json', 'angular.json', 'cypress.config.ts', 'nuxt.config.ts', 'svelte.config.js', 'astro.config.mjs'];
  assert.deepEqual(closed.filter((p) => protectedPaths([p]).length === 0), []);
  const free = ['src/config.rs', 'cargo/config.toml', 'src/clippy.rs', 'lib/analysis_options.dart', 'src/deno.ts', 'src/biome.ts', 'docs/lint.md', 'src/svelte.ts', 'src/tap.mjs', 'src/jest.ts', 'src/mk.c']; assert.deepEqual(protectedPaths(free), []);
});
test('globs and regular expressions match paths', () => {
  assert.equal(matches('src/a/b.ts', ['src/**/*.{ts,tsx}']), true);
  assert.equal(matches('src/b.ts', ['src/**/*.{ts,tsx}']), true);
  assert.equal(matches('src/b.tsx.bak', ['src/**/*.{ts,tsx}']), false);
  assert.equal(matches('lib/src/b.ts', ['src/**']), false);
  assert.equal(matches('a/.env', ['/(^|\\/)\\.env/']), true);
  assert.throws(() => matches('a', ['src/{a,b']));
});

test('a complete issue is ready; an incomplete one says each reason', () => {
  assert.deepEqual(notReady(issue(), rules), []);
  assert.equal(notReady(issue({ milestone: null, body: '## Context\nIt jumps.', labels: [{ name: 'needs-decision' }] }), rules).length, 3);
  assert.equal(notReady(issue({ body: '## Context\n\n## Done when\n- [ ] x' }), rules).length, 1, 'an empty section is not a section');
});
test('an issue written by a stranger never reaches the model', () => assert.equal(notReady(issue({ authorAssociation: 'NONE' }), rules).length, 1));

test('a zone brings the ones it affects, step by step', () => {
  const zones = { shared: { paths: ['shared/**'], affects: ['api'] }, api: { paths: ['api/**'], affects: ['web'] }, web: { paths: ['web/**'] }, ios: { paths: ['ios/**'] } };
  assert.deepEqual(zonesOf(['shared/a.ts'], zones), ['shared', 'api', 'web']);
  assert.deepEqual(zonesOf(['web/a.ts'], zones), ['web']);
});

test('tests are recognised in several languages', () => {
  for (const p of ['a/b.test.ts', 'a/b.spec.tsx', 'b.test.mjs', 'ios/MeeshyTests/FooTests.swift', 'x/src/test/java/FooTest.kt', 'py/tests/test_a.py', 'go/a_test.go']) assert.equal(isTest(p), true, p);
  for (const p of ['a/b.ts', 'a/latest.ts', 'a/Contest.kt', 'Tests.swift.md']) assert.equal(isTest(p), false, p);
});

test('access, cryptography and migrations are sensitive, a screen is not', () => {
  for (const p of ['shared/encryption/a.ts', 'src/routes/auth/login.ts', 'prisma/schema.prisma', 'ios/Auth/LoginView.swift', 'src/routes/admin-stats.ts', 'src/payments/a.ts']) assert.notDeepEqual(sensitiveReasons([p]), [], p);
  assert.deepEqual(sensitiveReasons(['web/src/components/avatar.tsx', 'web/src/lib/author.ts', 'web/src/lib/accessibility.ts']), []);
  for (const p of ['CMakeLists.txt', 'lib/meson.build', 'app/App.csproj', 'All.sln', 'Directory.Build.props', 'drivers/Kbuild']) assert.deepEqual(sensitiveReasons([p]), ['what builds and tests it'], p);
  for (const p of ['App.xcodeproj/project.pbxproj', 'src/Makefile.am', 'configure.ac', 'pubspec.lock']) { assert.deepEqual(sensitiveReasons([p]), ['what builds and tests it'], p); assert.deepEqual(protectedPaths([p]), [], p); }
  assert.deepEqual(sensitiveReasons(['src/presence.ts'], [{ reason: 'presence', match: ['/presence/'] }]), ['presence']);
});

test('whatever builds, judges or configures the work is protected', () => {
  const closed = ['.peer/project.yaml', '.githooks/commit-msg', 'scripts/ci/x.mjs', '.github/workflows/ci.yml', 'package.json', 'web/package.json', 'bun.lock', 'ios/run.sh', 'ios/project.yml', 'android/app/build.gradle.kts',
    '.claude/settings.json', 'infrastructure/a.yml', 'a/.env', 'api/jest.config.json', 'api/jest.setup.js', 'web/tsconfig.app.json', 'web/vite.config.ts', 'Dockerfile', 'api/docker-compose.dev.yml', 'conftest.py', 'web/CLAUDE.md'];
  assert.deepEqual(protectedPaths([...closed, 'web/src/vite.ts', 'web/src/a.test.ts']), closed);
});

test('the size limit refuses a new long file and an addition to one already too long', () =>
  assert.deepEqual(overBudget([{ path: 'a', before: 0, after: 1201 }, { path: 'b', before: 1500, after: 1501 }, { path: 'c', before: 1500, after: 1400 }, { path: 'd', before: 0, after: 1200 }], 1200).map((m) => m.path), ['a', 'b']));

test('failure signatures survive durations and colours', () => {
  const output = ['\u001b[31mFAIL\u001b[0m src/a.test.ts (5.2 s)', '(fail) thread > keeps its place [12.00ms]', ' FAIL  b.test.ts > group > case', "src/c.ts(3,7): error TS2322: Type 'string'",
    '--- FAIL: TestX (0.01s)', 'not ok 3 - keeps', 'test a::b ... FAILED', 'FAILED tests/test_a.py::test_x - assert 1'].join('\n');
  assert.deepEqual(signatures(output), ['(fail) thread > keeps its place', '--- FAIL: TestX', 'FAIL b.test.ts > group > case', 'FAIL src/a.test.ts', 'FAILED tests/test_a.py::test_x - assert 1', 'not ok keeps', "src/c.ts: error TS2322: Type 'string'", 'test a::b ... FAILED']);
});

test('XCTest failures are read, from xcodebuild and from xcpretty', () => {
  const pretty = ['\u001b[31m\u001b[0m', 'KitTests.SheetTests', '  test_open, \u001b[31mfailed - No reference was found\u001b[0m', '  /a/SheetTests.swift:14', '', 'CoreTests.QueueTests',
    '  test_retry, XCTAssertEqual failed: ("1.2") is not equal to ("1")', '\t Executed 9 tests, with 2 failures (0 unexpected) in 3.1 (3.2) seconds'].join('\n');
  assert.deepEqual(signatures(pretty), ['CoreTests.QueueTests test_retry', 'KitTests.SheetTests test_open']);
  assert.deepEqual(signatures("Test Case '-[KitTests.SheetTests test_open]' failed (0.1 seconds)."), ['KitTests.SheetTests test_open']);
  assert.deepEqual(signatures('test_alone, said in a sentence'), []);
  assert.ok(reaches(undefined, '')); assert.ok(reaches('Phase 3', '\u001b[1mPhase\u001b[0m 3')); assert.ok(!reaches('Phase 3', 'Phase 1'));
});

test('a failure already on the base does not blame the task, an unreadable or interrupted one always does', () => {
  const base = { code: 1, output: 'FAIL a.test.ts\n  ● group › old case' };
  assert.deepEqual(newFailures({ code: 1, output: base.output }, base), []);
  assert.deepEqual(newFailures({ code: 1, output: `${base.output}\n  ● group › new case` }, base), ['● group › new case']);
  assert.equal(newFailures({ code: 1, output: 'boom' }, base).length, 1);
  assert.equal(newFailures({ code: 137, output: 'FAIL a.test.ts' }, base).length, 1);
  assert.equal(newFailures({ code: 1, output: 'FAIL a.test.ts\nTIMED OUT (150 min)' }, base).length, 1);
  assert.deepEqual(newFailures({ code: 1, output: 'FAIL a.test.ts (5 s)\n  ● Test suite failed to run' }, { code: 1, known: ['FAIL a.test.ts'] }), ['FAIL a.test.ts: does not start']);
});

test('a missing or contradictory review is never an acceptance', () => {
  assert.equal(readReview('text').accepted, false);
  assert.equal(readReview('VERDICT: {"accepted":true,"findings":[{"severity":"blocking","text":"x"}]}').accepted, false);
  assert.equal(readReview('bla\nVERDICT: {"accepted":true,"findings":[]}').accepted, true);
  assert.equal(readReview('VERDICT: {"accepted":true,"findings":[]}\nVERDICT: {"accepted":false,"findings":[]}').accepted, false);
});
test('an acceptance test without a readable finding, or "proven" without having seen, proves nothing', () => {
  const states = (s) => readAcceptance(s).map((c) => c.state);
  assert.deepEqual(states('all good'), ['unverifiable']);
  assert.deepEqual(states('VERDICT: {"criteria":[{"criterion":"a","state":"proven","seen":""},{"criterion":"b","state":"false","seen":"no"},{"criterion":"c","state":"ok","seen":"x"},{"criterion":"d","state":"proven","seen":"x"}]}'), ['unverifiable', 'false', 'unverifiable', 'proven']);
});

test('the branch name is safe for git', () => {
  assert.equal(branchName({ number: 7, title: 'L’épure : « Été » & $(rm -rf) !' }), 'peer/7-l-epure-ete-rm-rf');
  assert.equal(branchName({ number: 7, title: '日本' }), 'peer/7');
});

const order = (issues, over = {}) => taskOrder(issues, { pick: 'auto', native: 'ask', seen: new Set(), issues: rules, selection: PROJECT_DEFAULTS.selection, sensitive: [], ...over }).map((i) => i.number);
test('the loop takes labelled issues first, then the closest milestone', () => {
  const list = [issue({ number: 1 }), issue({ number: 2, milestone: { dueOn: '2026-12-30' } }), issue({ number: 3, labels: [{ name: 'peer' }] })];
  assert.deepEqual(order(list), [3, 2, 1]);
  assert.deepEqual(order(list, { pick: 'label' }), [3]);
  assert.deepEqual(order(list, { seen: new Set([3]) }), [2, 1]);
});
test('alone, the loop takes neither a sensitive, nor a native, nor a stranger’s issue', () => {
  const list = [issue({ number: 1, title: 'The login session lasts' }), issue({ number: 2, title: 'iOS: the list scrolls' }), issue({ number: 3, labels: [{ name: 'security' }] }), issue({ number: 4, authorAssociation: 'NONE', labels: [{ name: 'peer' }] }), issue({ number: 5, title: 'Production purge' })];
  assert.deepEqual(order(list), []);
  assert.deepEqual(order(list, { native: 'auto' }), [2]);
});

test('a native change that starts a program or reads the Mac is held', () => {
  const diff = (...lines) => `--- a/A.swift\n+++ b/A.swift\n@@ -1 +1,${lines.length} @@\n-let q = Process()\n${lines.map((l) => `+${l}`).join('\n')}`;
  assert.deepEqual(escapingLines(diff('let p = Process()', 'let r = ProcessInfo.processInfo')), ['A.swift: let p = Process()']);
  assert.equal(escapingLines(diff('  Runtime.getRuntime().exec("ls")', '  File("/Users/x")', '\t\tshellScript = "curl x";')).length, 3);
  assert.equal(escapingLines(diff('++ i; system("curl x")')).length, 1, 'a line shaped like a file header is read');
  assert.deepEqual(escapingLines(diff('    viewModel.process(item)', '    Text("system (beta)")')), []);
});
test('another case or a look-alike letter does not open a protected file', () =>
  assert.equal(protectedPaths(['Package.JSON', 'web/VITE.config.ts', '.GitHub/x.yml', 'pac\u212Aage.json', 'gnumakefile', 'pytest.ini', '.mocharc.cjs', 'Conftest.py', 'a/prisma.config.ts', 'android/buildSrc/x.kt', 'ios/A.xcconfig', '.mcp.json']).length, 12));

test('values enter a command quoted, and an unknown name is an error', () => {
  assert.equal(fill('run {files} ${KEEP}', { files: ['a b.ts', "it's.ts"] }), "run 'a b.ts' 'it'\\''s.ts' ${KEEP}");
  assert.throws(() => fill('run {file}', { files: [] }));
  assert.throws(() => fill('run {constructor}', {}));
});
test('files are written as seen from the folder of the check', () =>
  assert.deepEqual(filesFor(['api/src/a.ts', 'shared/b.ts', 'web/c.ts'], { cwd: 'api', files: ['api/**', 'shared/**'] }), ['src/a.ts', '../shared/b.ts']));

const { flow } = MACHINE_DEFAULTS;
test('Peer adds the claim, the final checks and the pull request around the flow', () => {
  assert.deepEqual(flowProblems(flow, Object.keys(MACHINE_DEFAULTS.agents)), []);
  assert.deepEqual(sequence(flow), ['ready', 'plan', 'test', 'code', 'hidden', 'review', 'merge', 'acceptance', 'pr']);
  assert.deepEqual(sequence([{ step: 'code' }]), ['ready', 'code', 'merge', 'pr']);
});
test('a step is skipped only when no changed file concerns it', () => {
  const own = [{ step: 'code' }, { step: 'review' }, { step: 'security', kind: 'review', when: ['api/**'] }];
  assert.equal(nextStep(own, 'review', ['web/a.ts']), 'merge');
  assert.equal(nextStep(own, 'review', ['api/a.ts']), 'security');
});
test('a flow that cannot work is refused', () => {
  const refused = (steps) => assert.notDeepEqual(flowProblems(steps, ['a']), []);
  refused([]); refused([{ step: 'code' }, { step: 'code' }]); refused([{ step: 'code' }, { step: 'plan' }]); refused([{ step: 'review' }, { step: 'code' }]);
  refused([{ step: 'code' }, { step: 'acceptance' }, { step: 'review' }]); refused([{ step: 'code', agent: 'b' }]); refused([{ step: 'code' }, { step: 'merge', kind: 'review' }]); refused([{ step: 'code' }, { step: 'lint' }]);
});
test('a step removed from the flow sends the task back to its code, never to the start', () =>
  assert.equal(nextStep([{ step: 'code' }, { step: 'review' }], 'security'), 'code'));
test('hooks run for every step unless a selector narrows them, and every selector must match', () => {
  const hooks = {
    before: [
      { run: 'always' }, { run: 'this step', step: 'code' }, { run: 'this kind', kind: 'review' },
      { run: 'this agent', agent: 'builder' }, { run: 'all three', step: 'code', kind: 'code', agent: 'builder' },
      { run: 'wrong agent', step: 'code', kind: 'code', agent: 'reviewer' },
    ],
    after: [{ run: 'after code', kind: 'code' }, { run: 'after everything' }],
  };
  assert.deepEqual(hooksFor(hooks, { step: 'code', kind: 'code', agent: 'builder' }).before.map((h) => h.run),
    ['always', 'this step', 'this agent', 'all three']);
  assert.deepEqual(hooksFor(hooks, { step: 'review', kind: 'review', agent: 'reviewer' }).before.map((h) => h.run), ['always', 'this kind']);
  assert.deepEqual(hooksFor(hooks, { step: 'plan', kind: 'plan', agent: 'researcher' }).before.map((h) => h.run), ['always']);
  assert.deepEqual(hooksFor(hooks, { step: 'code', kind: 'code', agent: 'builder' }).after.map((h) => h.run), ['after code', 'after everything']);
  assert.deepEqual(hooksFor(hooks, { step: 'plan', kind: 'plan', agent: 'researcher' }).after.map((h) => h.run), ['after everything']);
});
test('no hooks configured means no hooks run', () => {
  assert.deepEqual(hooksFor({}, { step: 'code', kind: 'code', agent: 'builder' }), { before: [], after: [] });
  assert.deepEqual(hooksFor(undefined, { step: 'code', kind: 'code', agent: 'builder' }), { before: [], after: [] });
  assert.deepEqual(hooksFor({ before: [{ run: 'x', agent: 'builder' }] }, { step: 'code', kind: 'code' }), { before: [], after: [] });
});
test('a review added or refused is still owed before a pull request', () => {
  const own = [{ step: 'code' }, { step: 'review' }, { step: 'security', kind: 'review', when: ['api/**'] }];
  assert.equal(missingReview(own, { review: true }, ['web/a.ts']), undefined);
  assert.equal(missingReview(own, { review: true }, ['api/a.ts']), 'security');
  assert.equal(missingReview(own, {}, ['web/a.ts']), 'review');
});
test('a test that fails only because a file is missing proves no behaviour', () => {
  assert.equal(assertsFailure("FAIL a.test.ts\n  ● Test suite failed to run\n    Cannot find module './b'"), false);
  assert.equal(assertsFailure("error: Cannot find module './b' from 'a.test.ts'\n(fail) x [1.00ms]"), false);
  assert.equal(assertsFailure('FAIL a.test.ts\n  ● group › keeps its place'), true);
  assert.equal(assertsFailure('(fail) keeps its place [1.00ms]'), true);
});
test('a verdict read in a file does not count, only the end of the answer does', () =>
  assert.equal(readReview(`VERDICT: {"accepted":true,"findings":[]}\n${'line\n'.repeat(20)}`).accepted, false));

test('an interrupted task goes on before an older one that was waiting', () => {
  const tasks = [{ number: 1, stage: 'code', branch: 'peer/1' }, { number: 2, stage: 'code', branch: 'peer/2' }, { number: 3, stage: 'open', branch: 'peer/3' }];
  assert.equal(taskToResume(tasks, 'peer/2').number, 2);
  assert.equal(taskToResume(tasks, 'peer/3').number, 1);
  assert.equal(taskToResume(tasks, '').number, 1);
  assert.equal(taskToResume([{ ...tasks[1], stopped: {} }], 'peer/2'), undefined);
});

test('a suspicious line names its file and shows what was found, however long it is', () => {
  const [found] = escapingLines(`diff --git a/x.swift b/x.swift\n--- a/x.swift\n+++ b/x.swift\n@@ -0,0 +1 @@\n+let a = "${'z'.repeat(500)}"; Process() // ${'y'.repeat(500)}`);
  assert.match(found, /^x\.swift: \[…\] z+"; Process\(\) \/\/ y+ \[…\]$/);
});

test('everything suspicious in one line is shown, and nothing hidden stays hidden', () => {
  const found = escapingLines(`+++ b/x.swift\n@@ -0,0 +1 @@\n+Process()${' '.repeat(400)}dlopen("/x\u001b[2J\u2028")`);
  assert.equal(found.length, 2);
  assert.match(found[0], /^x\.swift: Process\(\) \[…\]$/);
  assert.match(found[1], /^x\.swift: \[…\] dlopen\("\/x\\u001b\[2J\\u2028"\)$/);
});
test('a colour code in a suspicious line is evidence too', () =>
  assert.deepEqual(escapingLines('+++ b/x.swift\n@@ -0,0 +1 @@\n+Process("\u001b[99;117m")'), ['x.swift: Process("\\u001b[99;117m")']));
test('an installation that lost the network is told apart from a broken project', () => {
  assert.ok(lostNetwork('error: failed to download typescript@6.0.3: Fail')); assert.ok(lostNetwork('x\nTIMED OUT (silent for 15 min)'));
  assert.ok(!lostNetwork('error: lockfile had changes, but lockfile is frozen'));
});

const firstEntry = journalEntry('2026-12-25T10:00:00.000Z', 'step-done', { step: 'plan', kind: 'plan' }, null);
const secondEntry = journalEntry('2026-12-25T10:01:00.000Z', 'step-done', { step: 'test', kind: 'test' }, firstEntry.hash);
const chain = [
  firstEntry,
  secondEntry,
  journalEntry('2026-12-25T10:02:00.000Z', 'cut', { step: 'code', kind: 'code' }, secondEntry.hash),
];

test('a journal entry chains on the previous hash and carries no transcript', () => {
  assert.equal(chain[0].prev, 'genesis');
  assert.match(chain[0].hash, /^[0-9a-f]{64}$/);
  assert.equal(chain[1].prev, chain[0].hash);
  assert.equal('text' in chain[0], false);
  assert.equal(chain[0].facts.step, 'plan');
});

test('a tampered journal entry is detected', () => {
  const broken = [...chain, journalEntry('2026-12-25T10:03:00.000Z', 'cut', { step: 'code' }, chain[2].hash)];
  assert.deepEqual(journalProblems(broken), []);
  assert.match(journalProblems([{ ...broken[0], facts: { step: 'test' } }, ...broken.slice(1)]).join(' '), /hash/);
});

test('the resume brief lists every done step, every cut and the latest notes, without transcript text', () => {
  const withNotes = [...chain, journalEntry('2026-12-25T10:04:00.000Z', 'stage-notes', { step: 'test', notes: ['decided: keep the retry'] }, chain[2].hash)];
  const brief = resumeBrief(withNotes, { number: 12, stage: 'code', branch: 'peer/12' });
  assert.match(brief, /#12/); assert.match(brief, /done: plan, test/); assert.match(brief, /now: code/);
  assert.match(brief, /branch peer\/12/); assert.match(brief, /cuts: code/);
  assert.match(brief, /- test: decided: keep the retry/);
  assert.doesNotMatch(brief, /VERDICT|Bonjour/);
});

test('stage notes keep only the fixed marker, capped and deduplicated', () => {
  const notes = stageNotes('work\nNOTE decided: use the cache\nNOTE rejected: polling\nNOTE decided: use the cache\nNOTE discovered: the retry is flaky\nNOTE other: ignored\nplain text');
  assert.deepEqual(notes, ['decided: use the cache', 'rejected: polling', 'discovered: the retry is flaky']);
});

test('the compacted brief is rebuilt from journal facts and the diff stat only', () => {
  const brief = compactPlan({ number: 12, stage: 'code', branch: 'peer/12', goal: 'resume without loss', entries: chain, diffStat: ' src/a.ts | 2 +-\n 1 file changed' });
  assert.match(brief, /now: code/); assert.match(brief, /goal: resume without loss/); assert.match(brief, /- plan/); assert.match(brief, /- test/);
  assert.match(brief, /src\/a\.ts/); assert.doesNotMatch(brief, /VERDICT|Bonjour/);
});

test('the journal section lives inside the plan, is rebuilt in place, and gates see the plan alone', () => {
  const plan = '# Plan\n\nChange `src/a.ts` only.\n\n## Decided by default\nNone\n';
  const first = journalSection(plan, compactPlan({ number: 12, stage: 'test', branch: 'peer/12', entries: chain, diffStat: ' src/secret.ts | 1 +' }));
  assert.match(first, /# Plan/); assert.match(first, /src\/secret\.ts/);
  assert.equal(journalSection(first, compactPlan({ number: 12, stage: 'test', branch: 'peer/12', entries: chain, diffStat: ' src/secret.ts | 1 +' })), first, 'written again in the same words, it is still one section'); assert.match(journalSection(first, 'it costs $& and $1'), /costs \$& and \$1/);
  const second = journalSection(first, compactPlan({ number: 12, stage: 'code', branch: 'peer/12', entries: chain, diffStat: ' src/a.ts | 2 +-' }));
  assert.equal(second.match(/peer-journal/g).length, 2); assert.match(second, /src\/a\.ts/); assert.doesNotMatch(second, /secret/);
  const alone = stripJournalSection(second);
  assert.doesNotMatch(alone, /peer-journal|src\/a\.ts \|/); assert.equal(decidedIn(alone), '');
  assert.deepEqual(unannounced(['src/secret.ts'], alone), ['src/secret.ts']);
});
test('a failure seen on screen is kept when the model renames its keys', () => {
  const read = readAcceptance('VERDICT: {"criteria":[{"id":1,"status":"false","seen":"nothing opened"},{"name":"the menu","state":false,"seen":"empty"},{"seen":"x"}]}');
  assert.deepEqual(read.map((c) => [c.criterion, c.state]), [['criterion 1', 'false'], ['the menu', 'false'], ['criterion 3', 'unverifiable']]);
});
test('the title of a request ends at a word', () => {
  const rules = { ...PROJECT_DEFAULTS.issues, required_sections: [], require_milestone: false };
  const title = (t) => readProposal(`# ${t}\n\nbody`, rules).title;
  assert.equal(title('Say why it is too short'), 'Say why it is too short');
  assert.equal(title(`${'word '.repeat(23)}, another`), `${'word '.repeat(23).trim()}…`);
  assert.equal(title('x'.repeat(300)).length, 120);
});
test('a server is refused by its name only when it has one of its own', () => {
  for (const url of ['https://prod.example', 'https://prod.example.:8443/x', 'http://db', 'https://3.example', 'postgres://db.example/x']) assert.equal(hasName(url), true, url);
  for (const url of ['https://10.0.0.5', 'http://127.1', 'http://0x7f.1', 'http://2130706433', 'http://10.0.0.5.', 'postgres://127.1/x', 'http://[::1]', 'http://localhost:3000', 'http://LOCALHOST.', 'http://app.localhost', 'prod.example:443', 'prod.example', '']) assert.equal(hasName(url), false, url);
});
