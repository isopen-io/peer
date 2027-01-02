// THE CLARIFICATION of a request made without an issue: the model reads the repository, then either asks what only
// the person can say, or writes what it understood. Nothing is developed before the person accepts that text.

import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { HostFailure, policyFor, Stop, stop } from './config.mjs';
import { APP, baseRef, ensureWorkTree, fetchBase, freshNotes, git, giveAgent, inTree, isAside, lives, now, P, policy, project, readFromAgent, say, sleep, taskFolder, usePart } from './host.mjs';
import { aboutLine, fileOf, hashOf, readAbout, sameText, taskAt, TASKS, tasksWords, underWay, withoutAbout } from './change.mjs';
import { ifOnline } from './hindrance.mjs';
import { answerAsks } from './draft.mjs';
import { ask, lookedUp } from './pipeline.mjs';
import { KIND_WORDS, nameOf, QUESTIONS, readProposal, readQuestions, transcript } from './rules.mjs';
import { linesIn, ordersFrom, ordersIn, waitsFor, WHOLE, withOrders, withoutOrders } from './orders.mjs';
import { BOUNDS, criteriaOf, planText, readPieces } from './pieces.mjs';
import { formOf, piecesWritten, takenNow, takenText } from './goal.mjs';
import { loopsOf, withLoops, withoutLoops } from './shape.mjs';
import { answerForStudio } from './productions.mjs';
import { practicesHere } from './standing.mjs';
import { researchFor } from './research.mjs';
import { accept, note, requestOf, unanswered } from './requests.mjs';
import { answerQuestions } from './team/consult.mjs';

const ROUNDS = 3; const TRIES = 3;

// --- the whole of it, in pieces (docs/efforts/sama.md) ------------------------------------------------------
const cutText = (rules, taken, wants) => [Object.entries({ __GOAL__: BOUNDS.criteria, __BOXES__: BOUNDS.boxes, __MOST__: BOUNDS.first }).reduce((t, [k, v]) => t.replaceAll(k, v), readFileSync(join(APP, 'prompts/pieces.md'), 'utf8')), wants && `The person asks for a ${KIND_WORDS[wants]}: one piece is it, with \`Kind: ${wants}\`. Write it even when it is the only one.`, formOf(rules), takenText(taken)].filter(Boolean).join('\n\n');
// → { pieces } or { problem }. Without any file, one piece carries the whole of it. `wants`: a film or music that was asked for.
const cutUp = ({ title, body }, rules, taken, wants) => {
  const files = piecesWritten(BOUNDS.first); const count = criteriaOf(body).length; const small = count <= BOUNDS.boxes;
  if (count === 0 || count > BOUNDS.criteria) return { problem: `The criteria of \`request.md\` are 1 to ${BOUNDS.criteria} boxes, "- [ ] …", and there are ${count}: the pieces name them by their number.` };
  if (files.length <= 1 && !small) return { problem: `The goal has ${count} criteria: cut it into pieces of ${BOUNDS.boxes} at most, as you were told.` };
  if (files.length === 0 && !wants) return { pieces: [{ n: 1, title, kind: 'new', needs: [], serves: Array.from({ length: count }, (_, i) => i + 1), body, whole: true }] };
  const cut = files.length === 0 ? { pieces: [] } : readPieces(files, { rules, count, taken }); if (cut.problem) return cut;
  if (wants && !cut.pieces.some((p) => p.kind === wants)) return { problem: `The person asks for a ${KIND_WORDS[wants]}: one piece is it, with "Kind: ${wants}". Peer makes that one from what its file says.` };
  cut.joined.forEach(([one, other]) => say(`the same piece twice, joined: "${one}" and "${other}"`));
  return { pieces: cut.pieces };
};

// The tasks this message may be about: the one the person named, or all those under way. None when it makes an issue clear, or
// when they said it is something new.
const mayConcern = ({ issue, about, apart }) => {
  if (issue !== undefined || apart) return [];
  if (about === undefined) return underWay(P.state).slice(0, TASKS);
  const task = taskAt(P.state, about); return task ? [task] : stop(`${nameOf(about)} is not under way any more: ask for something new instead`);
};
// What the model wrote, once a program has read it. The task it names is one it was shown, and Peer writes the line that says so.
// `cut`: what this request must be cut around, when its effort asks for the whole of it.
const proposed = (tasks, forced, issues, words, effort, cut, wants) => {
  const written = readFromAgent('request.md'); const said = tasks.length > 0 ? readFromAgent('about.json') : null;
  const plain = () => {
    const read = readProposal(written, issues); if (read.problem) return read;
    const body = withoutOrders(withoutLoops(withoutAbout(read.body))); const { pieces, problem } = cut ? cutUp({ title: read.title, body }, issues, cut, wants) : {}; if (problem) return { problem };
    return { ...read, body: withOrders(withLoops(pieces ? planText(body, pieces) : body, words), words, { effort }), ...(pieces ? { goal: { body, pieces } } : {}) };
  };
  if (said === null) return forced ? { problem: `This message is about ${nameOf(tasks[0].number)}: write \`.peer-task/about.json\`.` } : written === null ? null : plain();
  const read = readAbout(said, tasks); if (read.problem) return read;
  const { task, what, why } = read; const about = { number: task.number, do: what, hash: task.hash };
  if (what === 'stop') return { title: `Stop ${nameOf(task.number)}`, body: [aboutLine(task, what), why].filter(Boolean).join('\n\n'), about };
  if (written === null) return { problem: `Write in \`.peer-task/request.md\` the whole new text of ${nameOf(task.number)}.` };
  const text = readProposal(written, issues); if (text.problem) return text;
  text.body = withOrders(withLoops(withoutAbout(text.body), words, loopsOf(task.body).limits), words, { former: task.body, effort });
  if (sameText(text, task)) return { problem: `This text of ${nameOf(task.number)} says the same as the one it has: write what the person changes, or no \`about.json\`.` };
  return { title: text.title, body: `${aboutLine(task, hashOf(text) === hashOf(task) ? 'limits' : what)}\n\n${text.body}`, about };
};

const reply = async (request) => {
  const { number, events, rounds, pictures, given, effort } = request; const forced = request.about !== undefined; const tasks = mayConcern(request);
  const { issues } = project();
  const { agent, model } = policy().flow[0];
  const sections = `Required sections of request.md, in this order: ${issues.required_sections.map(([n]) => `"## ${n}"`).join(', ')}.`;
  const words = events.filter((e) => e.type === 'said').map((e) => e.text).join('\n');
  const level = ordersFrom([...(effort ? [{ effort }] : []), ...ordersIn(words)]).effort ?? policy().effort; const alone = level === WHOLE && !waitsFor({ ...request, words });
  const silent = policy().questions === 'decide';
  const mayAsk = silent ? 'Ask nothing: this person lets you decide. Write `.peer-task/request.md` now. For each choice they could have made, take the option that fits the repository best and is easiest to undo, and say it under `## Assumptions` with its alternative.' : rounds >= ROUNDS ? 'You have asked enough questions. Write `.peer-task/request.md` now, and say under `## Assumptions` what you decided without an answer.' : alone ? `This person wants it carried to its end without being asked what you can settle. Ask only if the subject is ambiguous: two readings of it lead to different results, and neither the repository, nor what is known of the subject, nor good sense says which one is meant; or something is missing that only they have. Look for the answer first. Then ${QUESTIONS} questions at most, each with the answers you have found: the best one first, and in a few words why it is the best. Everything else you settle yourself, by the answer that serves the request best, and say it under \`## Assumptions\` with its alternative.` : `You may ask, ${QUESTIONS} questions at most. Look for the answer first: a question comes with the answers you have found.`;
  const whole = request.issue === undefined && !forced && level === WHOLE; const taken = whole ? takenNow(number) : undefined; const most = whole ? TRIES + 2 : TRIES;
  let refused = '';
  if (request.issue === undefined && !forced) await lookedUp({ issue: { number, title: 'what a person asks for', body: words } }, 'clarify', level);
  for (let attempt = 1; attempt <= most; attempt += 1) {
    // Many files are corrected in place: written again from nothing, they would each be wrong elsewhere.
    if (attempt === 1 || !whole) freshNotes();
    tasks.forEach((t) => giveAgent(fileOf(t), `# ${t.title}\n\n${t.body}\n`));
    await ask({ issue: { number, title: 'what a person asks for, and the conversation so far', body: transcript(events), pictures, given } }, { step: 'clarify', kind: 'clarify', agent, model }, [sections, tasksWords(tasks, forced), whole && practicesHere({ documents: true, media: true }), whole && cutText(issues, taken, request.wants), mayAsk, refused].filter(Boolean).join('\n\n'));
    const questions = readFromAgent('questions.json');
    const over = silent || rounds >= ROUNDS;
    // A question alone comes first: whoever asks has not decided what the message is about.
    const read = questions !== null && !over && readFromAgent('request.md') === null ? readQuestions(questions)
      : proposed(tasks, forced, issues, words, effort, taken, request.wants) ?? { problem: questions !== null ? 'No more questions: write `.peer-task/request.md`.' : 'You wrote neither `.peer-task/questions.json` nor `.peer-task/request.md`.' };
    if (!read.problem) return read.questions ? { type: 'asked', questions: read.questions } : { type: 'proposed', revision: events.filter((e) => e.type === 'proposed').length + 1, ...read };
    refused = whole ? `What you wrote is still in \`.peer-task/\`, and it is refused. Correct it in place, and remove what must go:\n${read.problem}` : read.problem;
    say(`${number}: ${read.problem.split('\n').slice(0, 2).join(' ')}`);
  }
  return { type: 'failed', text: `the model gave no usable answer after ${most} tries. Say it in other words, or with an example.` };
};

// Two programs could answer the same message: the one beside a task, and the loop between two steps.
const answering = (id) => join(taskFolder(id), 'answering');
const claimed = (id) => {
  const f = answering(id); const holder = existsSync(f) ? Number(readFileSync(f, 'utf8')) : 0;
  if (holder && holder !== process.pid && lives(holder)) return false;
  rmSync(f, { force: true });
  try { writeFileSync(f, String(process.pid), { flag: 'wx' }); return true; } catch { return false; }
};
export const clarify = async (id) => {
  if (!claimed(id)) { await sleep(3000); return requestOf(P.name, id); }
  try { return await answerOne(id); } finally { rmSync(answering(id), { force: true }); }
};
// This machine failed: the message stays unanswered, and is taken again.
const orFailed = async (work) => {
  try { return await work(); } catch (e) {
    if (!(e instanceof Stop) || e instanceof HostFailure) throw e;
    return { type: 'failed', text: e.message.slice(0, 2000) };
  }
};
// Its own tree, always the base branch: a task may be waiting in the other one.
const fromRepository = (request) => inTree('ask', () => orFailed(async () => {
  rmSync(join(P.common, 'worktrees', basename(P.work), 'index.lock'), { force: true });
  // Beside a task, both may refresh at once: the last known state is good enough to talk.
  try { ifOnline(fetchBase); } catch (e) { if (!isAside()) throw e; }
  ensureWorkTree();
  git('checkout', '-q', '-f', '--detach', baseRef()); git('clean', '-ffdxq');
  return reply(request);
}));
// A film or a piece of music has no step of its own here: what the web says of it goes to the session that writes its plan.
// Its model needs no repository: one that cannot be reached today holds nothing.
const webFor = async ({ number, events, effort, of }) => {
  const words = events.filter((e) => e.type === 'said').map((e) => e.text).join('\n'); const issue = { number, title: 'what a person asks for', body: words };
  try { await lookedUp({ issue }, 'plan', ordersFrom([...(effort ? [{ effort }] : []), ...ordersIn(words)]).effort ?? policy().effort); } catch (e) { if (!(e instanceof Stop)) throw e; say(`${number}: no research on the web, ${e.message.split('\n')[0].slice(0, 200)}`); }
  return researchFor(issue, of, 'plan');
};
const answerIn = (request) => (request.kind ? orFailed(async () => answerForStudio(request, { web: await webFor(request), said: transcript(request.events), silent: Boolean(request.of) || policy().questions === 'decide' })) : fromRepository(request));
const answerOne = async (id) => {
  const request = requestOf(P.name, id);
  if (request.status !== 'thinking') return request;
  now({ project: P.name, number: id, title: 'your request', stage: 'clarify', doing: request.kind ? `thinking about your ${KIND_WORDS[request.kind]}` : 'reading the repository' });
  // Another part may be at work: this answer takes the models of its own, then gives them back.
  const before = P.part;
  usePart(request.part);
  const said = await answerIn(request).finally(() => usePart(before));
  note(P.name, id, { ...said, read: request.events.length });
  say(`${id}: ${{ asked: 'questions for you', proposed: 'a proposal for you', failed: 'no answer' }[said.type]}`);
  return said.type === 'proposed' ? startAlone(requestOf(P.name, id)) : requestOf(P.name, id);
};
// What the effort "sama" proposes starts by itself, and the person is told. A piece was accepted with its goal.
const startAlone = (r) => {
  if (r.status !== 'proposed') return r; const { revision, body, about } = r.proposal; const words = r.events.filter((e) => e.type === 'said').map((e) => e.text).join('\n');
  const whole = (ordersFrom(linesIn(body)).effort ?? policyFor(P.name, r.part).effort) === WHOLE; if (!r.of && !whole) return r;
  const why = r.of ? null : waitsFor({ ...r, words, body, about }); if (why) { say(`${r.number} waits for your word, although its effort is "${WHOLE}": ${why}`); return r; }
  const after = accept(P.name, r.number, revision, { alone: true }); if (!r.of) say(`${r.number} starts by itself (effort ${WHOLE}). "peer hold ${r.number}" stops it, "peer drop ${r.number}" gives it up`);
  return after;
};

// Everyone who waits for an answer, oldest first. A failure here never stops the task that lets them in.
export const answerAll = async () => {
  for (const { number } of unanswered(P.name)) {
    try { await clarify(number); } catch (e) { say(`${number}: not answered yet, ${e.message.slice(0, 300)}`); }
  }
  await answerAsks(); await answerQuestions();
};
