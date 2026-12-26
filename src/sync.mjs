// STAYING TOGETHER: several sessions push to the same branch, and none waits for another.
//
// There is no lock and no turn to take. Whoever pushes second merges what the first one sent, then pushes: git refuses
// a push that would lose work, so the race settles itself. The merge is computed aside, then laid down in one gesture:
// uncommitted work is never touched, and a conflict changes nothing.

import { spawnSync } from 'node:child_process';
import { stop } from './config.mjs';

const pause = (ms) => new Promise((r) => setTimeout(r, ms));

export const sync = async ({ cwd = process.cwd(), push = true, tries = 6, log = console.log } = {}) => {
  // Its messages are read below: git speaks English here, whatever the language of this Mac.
  const g = (...args) => { const r = spawnSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env: { ...process.env, LC_ALL: 'C' } }); return { code: r.status ?? 1, text: (r.stdout ?? '').trim(), error: (r.stderr ?? '').trim() }; };
  const must = (...args) => { const r = g(...args); return r.code === 0 ? r.text : stop(`git ${args[0]}: ${r.error || r.text}`); };
  const branch = g('symbolic-ref', '--short', 'HEAD').text || stop('no branch is checked out here');
  const remote = `refs/remotes/origin/${branch}`;
  for (let turn = 1; turn <= tries; turn += 1) {
    const got = g('fetch', '-q', '--no-tags', 'origin', `+refs/heads/${branch}:${remote}`);
    // A branch that nobody has pushed yet: the first one creates it. If two do at once, the second finds it and goes on.
    if (/couldn't find remote ref/.test(got.error)) {
      if (!push) { log(`origin has no branch ${branch} yet: nothing to take`); return; }
      const sent = g('push', '-q', '-u', 'origin', `HEAD:refs/heads/${branch}`);
      if (sent.code === 0) { log(`created origin/${branch} with your commits`); return; }
      if (!/\[rejected\]|cannot lock ref|incorrect old value/.test(sent.error)) stop(`your commits are safe here, but the server refuses them:\n${sent.error}`);
      await pause(200 + Math.random() * 800 * turn);
      continue;
    }
    if (got.code !== 0) stop(`git fetch: ${got.error || got.text}`);
    // A clone made before anybody pushed has no commit yet: it simply takes theirs.
    if (g('rev-parse', '-q', '--verify', 'HEAD').code !== 0) { must('merge', '-q', '--ff-only', remote); log(`received ${must('rev-list', '--count', 'HEAD')} commit(s) from origin/${branch}`); return; }
    const head = must('rev-parse', 'HEAD'); const theirs = must('rev-parse', remote);
    if (g('merge-base', '--is-ancestor', theirs, head).code !== 0) {
      let next = theirs;
      if (g('merge-base', '--is-ancestor', head, theirs).code !== 0) {
        const m = g('merge-tree', '--write-tree', '--name-only', '--no-messages', head, theirs);
        if (m.code !== 0) stop(`you and another session changed the same lines; nothing was modified:\n${m.text.split('\n').slice(1).map((f) => `  ${f}`).join('\n')}\nCommit your work, then: git merge origin/${branch}`);
        next = must('commit-tree', m.text, '-p', head, '-p', theirs, '-m', `Merge origin/${branch}`);
      }
      const laid = g('read-tree', '-m', '-u', head, next);
      if (laid.code !== 0) {
        if (/index\.lock/.test(laid.error) && turn < tries) { await pause(500 + Math.random() * 1500); continue; }
        stop(`uncommitted work here overlaps what just arrived; nothing was modified. Commit it, then sync again.\n${laid.error}`);
      }
      must('update-ref', 'HEAD', next, head);
      log(`received ${must('rev-list', '--count', `${head}..${theirs}`)} commit(s) from origin/${branch}`);
    }
    const mine = Number(must('rev-list', '--count', `${remote}..HEAD`));
    if (!push || mine === 0) { log(mine === 0 ? `up to date with origin/${branch}` : `up to date; ${mine} commit(s) of yours not pushed`); return; }
    const sent = g('push', '-q', 'origin', `HEAD:refs/heads/${branch}`);
    if (sent.code === 0) { log(`pushed ${mine} commit(s) to origin/${branch}`); return; }
    if (!/\[rejected\]|cannot lock ref|incorrect old value/.test(sent.error)) stop(`your commits are safe here, but the server refuses them:\n${sent.error}`);
    // Someone pushed in between: a short random delay keeps two sessions from meeting again.
    await pause(200 + Math.random() * 800 * turn);
  }
  stop(`origin/${branch} moved ${tries} times in a row: run "peer sync" again`);
};
