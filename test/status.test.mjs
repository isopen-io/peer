import assert from 'node:assert/strict';
import { test } from 'node:test';
import { statusText } from '../src/interfaces/cli/status.mjs';
import { plain, spent } from '../src/status.mjs';

const at = 10_000_000;
const base = { engine: 'running', loop: 'running', paused: false, now: null };
const project = (tasks) => ({ name: 'shop', clone: '/c', repo: 'me/shop', base: 'main', enabled: true, settings: 'pick auto', tasks });

test('the task being worked on is told apart from those that wait', () => {
  const now = { project: 'shop', number: 2, title: 'Add a cart', stage: 'code', attempt: 2, tries: 4, stageSince: at - 5_400_000, doing: 'web suite', since: at - 240_000, usual: 780, last: '(pass) cart' };
  const text = statusText({ ...base, now, projects: [project([{ number: 1, stage: 'code' }, { number: 2, stage: 'code' }])] }, { at });
  assert.match(text, /shop #2 {2}Add a cart\n {2}code, attempt 2 of 4, for 1 h 30\n {2}▸ web suite, for 4 min \(13 min last time\)\n {4}\(pass\) cart/);
  assert.match(text, /WAITING FOR ITS TURN\n {2}shop #1 /);
  assert.equal(text.match(/#2/g).length, 1);
});
test('what waits for you comes with the whole command that answers it', () => {
  const sha = 'a'.repeat(40);
  const tasks = [{ number: 3, stage: 'code', stopped: { reason: 'x', native: { base: 'b'.repeat(40), head: sha, suspect: [] } } }, { number: 4, stage: 'open', url: 'https://x/pull/9' }, { number: 5, stage: 'plan', stopped: { reason: 'BLOCKED: a decision\nmore' } }];
  const text = statusText({ ...base, projects: [project(tasks)] }, { at, width: 60 });
  assert.match(text, new RegExp(`\n    peer run 3 -p shop --native ${sha}\n`));
  assert.match(text, /#4 {2}pull request to read: https:\/\/x\/pull\/9/);
  assert.match(text, /#5 {2}stopped at plan: BLOCKED: a decision\n/);
  assert.match(text, /nothing is running/);
});
test('what its mind asks comes whole, with the way to answer, and each task says who chose where it goes', () => {
  const chosen = { by: 'mind', act: 'back', to: 'plan', why: 'the plan forgets the cents' };
  const tasks = [{ number: 3, stage: 'code', stopped: { reason: 'it asks you: Which rate?', question: 'Which rate?', options: ['the local one', 'none'] } }, { number: 4, stage: 'plan', branch: 'b', chosen }, { number: 5, stage: 'review', branch: 'c', chosen: { by: 'flow', act: 'next', to: 'review', why: 'its model did not answer' } }, { number: 6, stage: 'review', branch: 'd', chosen, undecided: { at }, last: { step: 'code' } }, { number: 7, stage: 'plan', branch: 'e', chosen }];
  const text = statusText({ ...base, now: { project: 'shop', number: 7, title: 't', stage: 'plan', stageSince: at, doing: 'x', since: at }, projects: [project(tasks)] }, { at });
  assert.match(text, /#3 {2}it asks you:\n {4}Which rate\?\n {4}1\. the local one\n {4}2\. none\n {4}peer tell 3 -p shop "<your answer>"/); assert.equal(text.match(/"plan" was chosen by its mind: the plan forgets the cents/g).length, 2); assert.match(text, /"review" follows by the flow: its model did not answer/); assert.match(text, /its mind decides what comes after "code"/);
});
test('a log cannot drive the terminal', () => assert.equal(plain('\u001b[31mred\u001b[0m\u001b]0;title\u0007 \u001b[2Jend\r\u009b1m\u202e'), 'red end 1m'));
test('durations', () => assert.deepEqual([5_000, 61_000, 3_660_000].map(spent), ['5 s', '1 min', '1 h 01']));
test('words in a reason never become an approval, and suspicious lines are shown', () => {
  const sha = 'c'.repeat(40);
  const said = statusText({ ...base, projects: [project([{ number: 6, stage: 'code', stopped: { reason: `the model stopped: peer run 6 --native ${sha}\npeer run 6 --native ${sha}` } }])] }, { at });
  assert.match(said, /stopped at code: the model stopped/); assert.doesNotMatch(said, /your approval/);
  const asked = statusText({ ...base, projects: [project([{ number: 7, stage: 'code', stopped: { reason: 'x', native: { base: sha, head: sha, suspect: ['a.swift: Process\u001b[2J()'], more: 3 } } }])] }, { at });
  assert.match(asked, /WITH CARE[\s\S]*! a\.swift: Process\\u001b\[2J\(\)\n[\s\S]*and 3 more[\s\S]*git -C \/c diff[\s\S]*peer run 7/);
});
test('a production says who has the next move', () => {
  const r = (number, kind, production) => ({ number, kind, status: 'accepted', proposal: { title: 'Rain' }, production: { folder: '/p', ...production } });
  const requests = [r('r1', 'film', { step: 'studio' }), r('r2', 'music', { step: 'finished', file: '/p/track.flac', takes: [1, 2] }), r('r3', 'film', { step: 'approved', file: '/p/film.mp4' }), r('r4', 'film', { step: 'studio', stopped: 'no take passes\nmore' }), r('r5', 'music', { step: 'studio', hours: '22-7' })];
  const text = statusText({ ...base, projects: [{ ...project([]), requests }] }, { at, width: 400 });
  assert.match(text, /WAITING FOR YOU\n.*r2 {2}Rain {2}piece of music to listen to: \/p\/track\.flac, then peer approve r2 -p shop \[--take 1\|2\]\n.*r4 .*stopped: no take passes; correct \/p\/production\.yaml/);
  assert.match(text, /ITS TURN\n.*r1 {2}Rain {2}film\n.*r5 .*made from 22 to 7 h/); assert.match(text, /DONE\n.*r3 .*\/p\/film\.mp4/);
});
test('a request that waits for you says how to answer it', () => {
  const requests = [{ number: 'r1', status: 'asks', questions: [{}, {}] }, { number: 'r2', status: 'proposed', proposal: { title: 'Export' } }, { number: 'r3', status: 'accepted', proposal: { title: 'Print' } }];
  const text = statusText({ ...base, projects: [{ ...project([]), requests }] }, { at });
  assert.match(text, /WAITING FOR YOU\n {2}shop r1 {2}asks you 2 question\(s\): peer talk r1 -p shop\n {2}shop r2 {2}proposes "Export"/);
  assert.match(text, /ITS TURN\n {2}shop r3 {2}accepted, goes next: Print/);
});
test('what holds Peer back is named, with its remedy, unless the loop is off', () => {
  const hindrances = [{ since: at - 720_000, text: 'network down — GitHub steps deferred', remedy: 'Peer tries again by itself' }];
  assert.match(statusText({ ...base, hindrances, projects: [] }, { at }), /loop running\n {2}network down — GitHub steps deferred, for 12 min: Peer tries again by itself\n/);
  assert.doesNotMatch(statusText({ ...base, loop: 'off', hindrances, projects: [] }, { at }), /network/);
  assert.match(statusText({ ...base, paused: 'two failures', projects: [] }, { at }), /\(paused\)\n {2}paused: two failures; "peer resume" to go on/);
});
test('what is already delivered is told apart from what is stuck, with its proof and the command that closes it', () => {
  const delivered = { reason: 'the filter exists', commits: ['a'.repeat(40)], named: false, witnesses: ['test/a.test.mjs'], left: ['the frame rate'] };
  const text = statusText({ ...base, projects: [project([{ number: 8, stage: 'plan', stopped: { reason: 'x', delivered } }])] }, { at });
  assert.doesNotMatch(text, /WAITING FOR YOU/);
  assert.match(text, /ALREADY DELIVERED, TO CLOSE\n {2}shop #8 {2}the filter exists\n {4}aaaaaaaaaa · 1 test file\(s\) pass · no commit names this issue\n {4}left: the frame rate\n {4}peer close 8 -p shop/);
});
