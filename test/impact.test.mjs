import assert from 'node:assert/strict';
import { test } from 'node:test';
import { affectedTests, filesNamed } from '../src/impact.mjs';
import { benchReport, dependsOn, draftProblems, flowProblems, isTest, linkDependencies, rate, readRequirements, sequence, taskOrder } from '../src/rules.mjs';

const files = (all) => new Map(Object.entries(all));
test('the tests that reach a file are found through what imports it, nearest first', () => {
  const repo = files({
    'packages/shared/src/money.ts': 'export const money = 1;',
    'packages/shared/src/index.ts': "export * from './money.js';",
    'packages/shared/src/money.test.ts': "import { money } from './money';",
    'apps/web/src/cart.tsx': "import { money } from '@shop/shared';",
    'apps/web/src/cart.test.tsx': "const { Cart } = await import('@/cart');",
    'apps/web/src/other.test.ts': "import { x } from './other';",
    'apps/web/src/other.ts': 'export const x = 1;',
  });
  const packages = { '@shop/shared': 'packages/shared' };
  assert.deepEqual(affectedTests(repo, ['packages/shared/src/money.ts'], isTest, { packages }), ['packages/shared/src/money.test.ts', 'apps/web/src/cart.test.tsx']);
  assert.deepEqual(affectedTests(repo, ['apps/web/src/other.ts'], isTest), ['apps/web/src/other.test.ts']);
});
test('python follows its modules, and swift the types a file declares', () => {
  const repo = files({
    'services/ml/src/text/clean.py': 'def clean(): pass', 'services/ml/src/api.py': 'from .text import clean\n', 'services/ml/tests/test_api.py': 'from src.api import app',
    'ios/Price.swift': 'struct PriceView: View {}', 'ios/PriceTests.swift': 'let v = PriceView()', 'ios/HomeTests.swift': 'let h = HomeView()', 'android/src/test/PriceTest.kt': 'PriceView()',
  });
  assert.deepEqual(affectedTests(repo, ['services/ml/src/text/clean.py'], isTest), ['services/ml/tests/test_api.py']);
  assert.deepEqual(affectedTests(repo, ['ios/Price.swift'], isTest), ['ios/PriceTests.swift']);
});
test('a circle of imports ends, and a changed test is not its own witness', () => {
  const repo = files({ 'a.ts': "import './b'", 'b.ts': "import './a'", 'a.test.ts': "import './a'" });
  assert.deepEqual(affectedTests(repo, ['b.ts', 'a.test.ts'], isTest), []);
  assert.deepEqual(affectedTests(repo, ['b.ts'], isTest), ['a.test.ts']);
});
test('a plan names files in full, or by an end that only one of them has', () => {
  const paths = ['src/a/index.ts', 'src/b/index.ts', 'src/b/cart.ts', '.github/ci.yml'];
  assert.deepEqual(filesNamed('Change `src/a/index.ts:12`, b/cart.ts, index.ts and e.g. nothing.', paths), ['src/a/index.ts', 'src/b/cart.ts']);
});

test('an issue waits for the open ones it names, and for no other number', () => {
  assert.deepEqual(dependsOn('See #3.\n- **Depends on:** #12, #14\nIt depends on taste.'), [12, 14]);
  const issue = (number, body) => ({ number, title: 'x', state: 'OPEN', authorAssociation: 'OWNER', labels: [{ name: 'peer' }], body });
  const rules = { issues: { required_sections: [], waiting_labels: [], priority_label: 'peer' }, selection: { skip_titles: [], skip_labels: [], native_titles: [], native_labels: [] }, seen: new Set(), pick: 'label' };
  assert.deepEqual(taskOrder([issue(1, 'Depends on: #2'), issue(2, 'Depends on: #9')], rules).map((i) => i.number), [2]);
});
test('drafts link to each other once opened, and only backwards', () => {
  const rules = { required_sections: [['Context']], waiting_labels: [] };
  const d = (text) => ({ text });
  assert.deepEqual(draftProblems([d('# A\n## Context\nx'), d('# B\n## Context\nx\nDepends on: 01')], rules), []);
  assert.match(draftProblems([d('# A\nDepends on: 01')], rules).join(), /needs a filled "Context"[\s\S]*depends on 1/);
  assert.equal(linkDependencies('Depends on: 01, 02 and #7\n01 stays', { 1: 40, 2: 41 }), 'Depends on: #40, #41 and #7\n01 stays');
});
test('the examiner says what each file proves, or its work is refused', () => {
  const read = (list, all = ['a.test.ts']) => readRequirements(JSON.stringify(list), all);
  assert.deepEqual(read([{ requirement: 'a\nb', file: './a.test.ts' }, { requirement: 'c', file: null }]).requirements, [{ requirement: 'a b', file: 'a.test.ts' }, { requirement: 'c', file: null, why: 'no reason given' }]);
  assert.match(read([{ requirement: 'a', file: 'b.test.ts' }]).problem, /not new test files: b\.test\.ts/);
  assert.match(read([{ requirement: 'a', file: null }]).problem, /does not say what these files prove/);
  assert.match(readRequirements('no').problem, /not JSON/);
});
test('the hidden checks come after the code and before the screen', () => {
  const s = (...names) => names.map((step) => ({ step }));
  assert.deepEqual(flowProblems(s('test', 'code', 'hidden', 'review', 'acceptance'), []), []);
  assert.match(flowProblems(s('hidden', 'code'), []).join(), /"hidden" comes after "code"/);
  assert.match(flowProblems(s('code', 'acceptance', 'hidden'), []).join(), /"acceptance" comes after/);
  assert.deepEqual(sequence(s('code', 'hidden')), ['ready', 'code', 'hidden', 'merge', 'pr']);
});
test('the bench says how little a few issues prove', () => {
  const { low, high } = rate(9, 30);
  assert.ok(Math.abs(low - 0.1666) < 0.001 && Math.abs(high - 0.4788) < 0.001);
  const r = (issue, pass, outcome) => ({ setup: 'a', label: 'l', issue, pass, outcome, minutes: pass });
  const [one] = benchReport([r(1, 1, 'solved'), r(1, 2, 'wrong'), r(2, 1, 'solved'), r(2, 2, 'solved'), r(3, 1, 'stopped')]);
  assert.deepEqual([one.solved, one.wrong, one.stopped, one.once, one.always], [3, 1, 1, 2, 1]);
});
test('forty thousand files, or a file written to be slow, do not hold Peer', () => {
  const many = new Map([['src/base.ts', ''], ...Array.from({ length: 40_000 }, (_, n) => [`src/f${n}.${n % 9 ? '' : 'test.'}ts`, "import './base'"])]);
  const start = Date.now();
  assert.equal(affectedTests(many, ['src/base.ts'], isTest).length, 4445);
  const hostile = [`import${' '.repeat(400_000)}`, `${' '.repeat(400_000)}from`, "from '".repeat(60_000), 'a'.repeat(400_000)];
  affectedTests(files({ 'a.ts': hostile[0], 'b.ts': hostile[2], 'c.py': hostile[1], 'd.py': hostile[3] }), ['a.ts'], isTest);
  hostile.forEach((t) => filesNamed(t, ['a.ts']));
  assert.ok(Date.now() - start < 8000, `${Date.now() - start} ms`);
});
