// Where a thing is judged, and that nothing judged elsewhere, or nowhere, is ever taken for a success here.
import assert from 'node:assert/strict';
import { test } from 'node:test';

const { asPlaced, judgedElsewhere, placementProblems, placeOf, testsNotPlayed } = await import('../src/places.mjs');
const { checkText } = await import('../src/config.mjs');
const { ciVerdict, mergeHolds } = await import('../src/trust.mjs');

const host = (os, ...programs) => ({ os, has: (p) => programs.includes(p) });
const fleet = { name: 'desk', machines: { desk: { role: 'writer', os: 'linux' }, gpu: { role: 'model', os: 'windows', url: 'x' }, mini: { role: 'writer', os: 'macos' } } };

test('a check is played here, by a job, by another machine, or by nobody, in that order', () => {
  assert.deepEqual(placeOf({}, host('linux')), { here: true });
  assert.deepEqual(placeOf({ on: ['linux', 'macos'], needs: ['make'], ci: 'x' }, host('linux', 'make'), fleet), { here: true });
  assert.deepEqual(placeOf({ on: ['macos'], ci: 'mac' }, host('linux'), fleet), { ci: 'mac' });
  assert.deepEqual(placeOf({ on: ['macos'] }, host('linux'), fleet), { fleet: 'mini', os: 'macos' }); assert.match(placeOf({ on: ['macos'], host: true }, host('linux'), fleet).nowhere, /macOS/, 'never outside the sandbox of another');
  assert.deepEqual(placeOf({ needs: ['cmake'], ci: 'linux' }, host('linux')), { ci: 'linux' });
  assert.match(placeOf({ on: ['windows'] }, host('linux'), fleet).nowhere, /runs on Windows, and this machine is Linux/, 'a machine that only serves a model plays nothing');
  assert.match(placeOf({ on: ['macos'] }, host('linux'), null).nowhere, /macOS/, 'without a way to ask them, the others do not count');
  assert.match(placeOf({ needs: ['cmake', 'ctest', 'make'] }, host('linux', 'make')).nowhere, /cmake, ctest are missing/);
  assert.match(placeOf({ needs: ['cmake'] }, host('macos'), { name: 'mini', machines: { mini: { role: 'writer', os: 'macos' } } }).nowhere, /cmake/, 'never itself');
});
test('a driver brings its own needs, and a window is driven on Linux only', () => {
  const all = host('linux', 'Xvfb', 'xdotool', 'xwd', 'tmux');
  assert.deepEqual(placeOf(asPlaced({ driver: 'desktop' }), all), { here: true }); assert.match(placeOf(asPlaced({ driver: 'desktop' }), host('linux')).nowhere, /Xvfb, xdotool, xwd/);
  assert.deepEqual(placeOf(asPlaced({ driver: 'desktop', on: ['macos'], ci: 'ui' }), { os: 'macos', has: () => true }), { ci: 'ui' }); assert.match(placeOf(asPlaced({ driver: 'desktop', on: ['macos'] }), { os: 'macos', has: () => true }).nowhere, /no way to play it/);
  assert.match(placeOf(asPlaced({ driver: 'terminal', screen: true }), host('linux')).nowhere, /tmux/); assert.deepEqual(placeOf(asPlaced({ driver: 'terminal' }), host('linux')), { here: true });
  assert.deepEqual(asPlaced({ driver: 'browser' }), { driver: 'browser' });
});
test('what has no place is listed before a task meets it, and so is what others judge', () => {
  const p = checkText('project', 'zones: { a: { paths: ["a/**"], tests: { run: "t {files}", on: [windows] }, checks: [{ name: app, run: x, on: [windows] }, { name: mac, run: x, on: [macos], ci: mac }] } }\nchecks: [{ name: lint, run: x }]\nacceptance: { targets: { ui: { driver: terminal, start: x, screen: true, when: ["a/**"] } } }');
  const problems = placementProblems(p, host('linux'), null);
  assert.equal(problems.length, 2); assert.match(problems[0], /"app" has no place to be judged: it runs on Windows/); assert.match(problems[1], /target "ui".*tmux/);
  assert.deepEqual(judgedElsewhere(p, host('linux'), null), [{ name: 'mac', place: { ci: 'mac' } }]); assert.deepEqual(testsNotPlayed(p, host('linux')), ['a']);
});
test('a setting that means nothing is refused', () => {
  const refused = (text, words) => assert.throws(() => checkText('project', text), words);
  const zone = (more) => `zones: { a: { paths: ["a/**"], checks: [{ name: x, run: x, ${more} }] } }`;
  refused(zone('on: []'), /at least one/); refused(zone('on: [bsd]'), /"bsd" is not one of linux, macos, windows/); refused(zone('needs: ["make; rm"]'), /name of a program/); refused(zone('ci: ""'), /name of a CI job/);
  refused('zones: { a: { paths: ["a/**"], tests: { run: x, ci: y } } }', /tests\.ci: a test is proven to fail on this machine/);
  const target = (more) => `acceptance: { targets: { t: { when: ["**"], ${more} } } }`;
  refused(target('driver: terminal, visual: [{ name: a }]'), /no picture to compare/); refused(target('driver: terminal, screen: true'), /start: missing/); refused(target('driver: http, start: x, base: api'), /starts with "\/"/);
  refused(target('driver: browser, start: x, base: /a'), /only for an http target/); refused(target('driver: http, start: "x {url}"'), /acceptance\.server/); refused(target('driver: simulator, start: x'), /acceptance\.server/);
  checkText('project', target('driver: terminal')); checkText('project', target('driver: http, start: "x {port}", base: /api'));
});

const run = (more) => ({ databaseId: 1, headSha: 'abc', event: 'pull_request', status: 'completed', conclusion: 'success', url: 'https://x/run/1', ...more });
const job = (name, conclusion, status = 'completed') => ({ name, conclusion, status });
const says = (jobs, runs = [run()], waited = 0) => Object.entries(ciVerdict({ runs, jobs, checks: [] }, { head: 'abc', workflow: 'ci.yml', required: ['windows'], waited }))[0];
test('a green CI is not enough: the job that was named must have succeeded on that very commit', () => {
  assert.deepEqual(says([job('windows', 'success')]), ['green', 'https://x/run/1']);
  assert.match(says([])[1], /"windows" did not judge abc: no run of the CI holds it/); assert.equal(says([])[0], 'red');
  assert.match(says([job('linux', 'success'), job('windows', 'skipped')])[1], /it was skipped/); assert.equal(says([job('windows', 'neutral')])[0], 'red');
  for (const end of ['failure', 'cancelled', 'timed_out', '']) assert.equal(says([job('windows', end)])[0], 'red', end);
  assert.match(says([job('windows', '', 'in_progress')], [run({ status: 'in_progress', conclusion: '' })])[1], /"?windows"? ?.*|CI is running/); assert.equal(says([], [run({ status: 'in_progress', conclusion: '' })])[0], 'waits');
  assert.equal(says([], [])[0], 'waits'); assert.equal(says([], [], 2 * 3_600_000)[0], 'red');
  assert.deepEqual(says([job('windows', 'skipped'), job('windows', 'success')])[0], 'green', 'one of the two events judged it'); assert.equal(says([job('windows', 'success'), job('windows', 'failure')])[0], 'red');
  assert.equal(ciVerdict({ runs: [run({ conclusion: 'failure' })], jobs: [job('windows', 'failure')], checks: [] }, { head: 'abc', workflow: 'x', required: ['windows'] }).failed.name, 'windows');
  assert.equal(ciVerdict({ runs: [run()], checks: [] }, { head: 'abc', workflow: 'x' }).green, 'https://x/run/1', 'without a named job, as before');
});
test('a proof made elsewhere is never read as a pass, whatever holds the merge', () => {
  const held = (proof) => mergeHolds({ proofs: [proof] }).some((h) => h.includes('"w" is not green'));
  assert.equal(held({ name: 'w', state: 'elsewhere', place: { ci: 'windows' } }), false, 'the job itself is asked');
  assert.equal(held({ name: 'w', state: 'elsewhere', place: { fleet: 'mini' } }), true); assert.equal(held({ name: 'w', state: 'elsewhere' }), true); assert.equal(held({ name: 'w', state: 'passes, on mini' }), false);
});
