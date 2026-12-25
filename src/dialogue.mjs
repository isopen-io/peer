// THE DIALOGUE: a few vague words become an issue that can be developed and verified.
//
// The model reads the repository, the pictures and the web first, then asks only what the person alone can decide.
// It works beside the task under way, in its own copy of the project and its own sandbox: nobody waits.

import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { stop } from './config.mjs';
import { aside, ensureWorkTree, fetchBase, freshNotes, gh, git, baseRef, P, policy, project, readFromAgent, readTask, say } from './host.mjs';
import { retry } from './loop.mjs';
import { ask, openIssue, readIssue } from './pipeline.mjs';
import { answerTo, exact, formatOf, fromTeam, notReady, readQuestions } from './rules.mjs';

const ROUNDS = 5;
const PICTURES = ['png', 'jpg', 'webp'];

// What a file still lacks before it can be opened. Its milestone is chosen when opening it.
export const problemsOf = (text) => {
  const [first, ...rest] = text.trim().split('\n');
  return [
    ...(/^# \S/.test(first) ? [] : ['its first line must be "# " followed by the title']),
    ...notReady({ state: 'OPEN', authorAssociation: 'OWNER', milestone: 'later', labels: [], body: rest.join('\n') }, project().issues),
  ];
};

const terminal = () => {
  const line = createInterface({ input: process.stdin, output: process.stdout });
  return { read: (q) => line.question(q), close: () => line.close() };
};

const put = async (list, decide, talk) => {
  const said = [];
  for (const q of list) {
    console.log(`\n${exact(q.question)}${q.why ? `\n  ${exact(q.why)}` : ''}`);
    q.options.forEach((o, i) => console.log(`  ${i + 1}. ${exact(o)}${i + 1 === q.recommended ? '   (recommended)' : ''}`));
    if (decide && q.options.length > 0) { said.push({ q, answer: answerTo(q, ''), by: 'Peer' }); console.log(`  → ${exact(answerTo(q, ''))}, decided by default`); continue; }
    if (!talk) { said.push({ q, answer: '', by: 'nobody' }); continue; }
    const answer = answerTo(q, await talk.read(q.options.length > 0 ? '  a number, your own words, or Enter for the recommendation: ' : '  your answer: '));
    said.push({ q, answer, by: 'the person' });
  }
  return said;
};

const told = (said) => (said.length === 0 ? '' : `## The conversation so far\n${said.map(({ q, answer, by }) => (q
  ? `- ${q.question}\n  ${answer === '' ? 'No answer: put it under "Open questions".' : by === 'Peer' ? `Decided by default, say so under "Decided by default": ${answer}` : `Answer: ${answer}`}`
  : `- The person read the issue you wrote and asks for this change: ${answer}`)).join('\n')}`);

// `talk` is null when nobody is there to answer.
export const converse = async (issue, step, { talk = null, decide = false, before = '' } = {}) => {
  const said = []; const sections = project().issues.required_sections.map(([n]) => `"## ${n}"`).join(', ');
  let draft = ''; let lacking = '';
  for (let round = 1; ; round += 1) {
    const last = round >= ROUNDS || (!talk && !decide && round > 1);
    freshNotes();
    await ask({ issue, base: '' }, { ...step, step: 'ask', kind: 'dialogue' }, [
      `Required sections, in this order: ${sections}.`, before, told(said), draft && `## The issue as you wrote it\n${draft}`, lacking,
      last ? 'Write `.peer-task/issue.md` now and ask nothing more: what nobody decided goes under "Open questions".' : '',
    ].filter(Boolean).join('\n\n'));
    const asked = readFromAgent('questions.json'); const written = readFromAgent('issue.md');
    if (written !== null) {
      const problems = problemsOf(written);
      if (problems.length > 0 && round <= ROUNDS) { draft = written; lacking = `## What this issue still lacks\n- ${problems.join('\n- ')}`; continue; }
      lacking = '';
      const change = talk ? (console.log(`\n${exact(written)}\n`), (await talk.read('Enter to accept it, or say what to change: ')).trim()) : '';
      if (change === '' || round >= ROUNDS * 2) return written;
      draft = written; said.push({ answer: change });
      continue;
    }
    if (last) { if (round > ROUNDS + 1) stop('the model wrote no issue: "peer logs ask"'); continue; }
    const list = asked === null ? null : readQuestions(asked);
    if (list === null) { lacking = 'You wrote neither a readable `.peer-task/questions.json` nor `.peer-task/issue.md`: write one of them.'; continue; }
    lacking = '';
    said.push(...await put(list, decide, talk));
  }
};

const milestoneFor = async (talk) => {
  if (!project().issues.require_milestone) return undefined;
  const list = JSON.parse(gh('api', `repos/${P.repo}/milestones?state=open&sort=due_on&direction=asc&per_page=15`)).map((m) => m.title);
  if (list.length === 0) return stop('this project wants a milestone and none is open: create one on GitHub');
  console.log('\nWhich milestone?'); list.forEach((t, i) => console.log(`  ${i + 1}. ${exact(t)}`));
  const typed = (await talk.read('  a number: ')).trim();
  return list[Number(typed) - 1] ?? stop('no milestone chosen: the issue is kept, nothing was opened');
};

export const discuss = async (words, pictures = []) => {
  if (!words) stop('say what you want between quotes, or give the number of an issue');
  pictures.forEach((f) => {
    if (!existsSync(f) || !statSync(f).isFile() || statSync(f).size > 20 * 1024 * 1024) stop(`no readable picture of at most 20 MB at ${f}`);
    if (!PICTURES.includes(formatOf(readFileSync(f)))) stop(`${f} is not a PNG, JPEG or WebP picture`);
  });
  const number = /^[1-9]\d*$/.test(words) ? Number(words) : 0;
  const issue = { ...(number ? readIssue(number) : { number: 0, title: 'request', body: words }), pictures };
  if (number && !fromTeam(issue)) stop(`the author of #${number} is not on the team: that text never reaches an agent`);
  const stopped = number ? readTask(number).stopped?.reason : undefined;
  const decide = policy().questions === 'decide';
  const talk = process.stdin.isTTY ? terminal() : null;
  try {
    aside();
    // A fetch that fails (another one is running, no network) leaves the last known state: good enough to talk.
    try { fetchBase(); } catch { say('the project could not be refreshed: working from what is here'); }
    ensureWorkTree();
    git('checkout', '-q', '--force', '--detach', baseRef()); git('clean', '-ffdxq');
    const [first] = policy().flow;
    const text = await converse(issue, { agent: first.agent, model: first.model }, { talk, decide, before: stopped ? `## Why Peer stopped on this issue\n${stopped}` : '' });
    const file = join(P.state, `issue-${number || Date.now()}.md`);
    writeFileSync(file, text);
    const keep = () => say(`kept in ${file}; ${number ? `to put it on GitHub: peer ask ${number}, in a terminal` : `to open it: peer open ${file}${project().issues.require_milestone ? ' "<milestone>"' : ''}`}`);
    if (!talk) { console.log(`\n${exact(text)}\n`); keep(); return; }
    if (!/^(y|yes|o|oui)$/i.test((await talk.read(number ? `Replace the text of #${number} on GitHub? (y/N) ` : 'Open it on GitHub? (y/N) ')).trim())) { keep(); return; }
    if (!number) { openIssue(file, await milestoneFor(talk)); return; }
    const [title, ...rest] = text.trim().split('\n');
    writeFileSync(`${file}.body`, rest.join('\n').trim());
    gh('issue', 'edit', String(number), '-R', P.repo, '--title', title.slice(2).trim(), '--body-file', `${file}.body`);
    say(`#${number} is rewritten; GitHub keeps the previous text in its history`);
    // The question that held the plan now has its answer in the issue.
    if (stopped && readTask(number).stage === 'plan') retry(number);
  } finally { talk?.close(); }
};
