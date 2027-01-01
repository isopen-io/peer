// A model that reads words alone works with another one that sees: what is given is looked at for it, and it asks its own questions.
import { ACCEPT, agents, file, home, host, origin, put, RIGHT, seen, sh, VISIBLE } from './scene.mjs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { after, before, test } from 'node:test';

const { machine, MACHINE_FILE } = await import('../src/config.mjs');
const { makeDocument } = await import('../src/documents.mjs');
const { sendFile } = await import('../src/files.mjs');
const { runTask } = await import('../src/pipeline.mjs');
const { accept, note, openRequest } = await import('../src/requests.mjs');
const { plainPicture } = await import('../src/rules.mjs');
const { lookedAt, numbered, picturesIn, seer } = await import('../src/sight.mjs');
const { officeProgram, seen: pagesOf } = await import('../src/scripts.mjs');
const { readTask, taskFolder } = host;

const film = (() => { try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); return true; } catch { return false; } })();
// The model that sees: each question it was asked, with how many pictures.
const asked = []; let answer = () => 'a red square, and the word Peer'; let url;
const eyes = createServer((q, r) => { let all = ''; q.on('data', (d) => { all += d; }); q.on('end', () => {
  const { model, messages } = JSON.parse(all || '{"messages":[]}'); const content = messages.at(-1)?.content; r.setHeader('connection', 'close'); r.setHeader('content-type', 'application/json');
  if (!Array.isArray(content)) return r.end(JSON.stringify({ choices: [] })); const one = { model, text: content[0].text, pictures: content.slice(1).map((c) => c.image_url.url.slice(0, 22)) }; asked.push(one);
  const said = answer(one); if (said === null) { r.statusCode = 400; return r.end('no image here'); } return r.end(JSON.stringify({ choices: [{ message: { content: said } }] }));
}); });
before(async () => { await new Promise((done) => eyes.listen(0, '127.0.0.1', done)); url = `http://127.0.0.1:${eyes.address().port}`; }); after(() => eyes.close());

const two = (vision = 'watcher') => `models:\n  reader: { kind: text, model: blind-one, url: "${url}" }\n  watcher: { kind: text, model: eyes-one, url: "${url}", vision: true }\nuse: { text: reader${vision ? `, vision: ${vision}` : ''} }\n`;
const nth = (name, ways) => `mkdir -p ${home}/fake/times; echo x >> ${home}/fake/times/${name}; case $(wc -l < ${home}/fake/times/${name} | tr -d ' ') in\n${ways.map((w, i) => `${i === ways.length - 1 ? '*' : i + 1}) ${w.trimEnd()}\n;;`).join('\n')}\nesac`;
const look = (...list) => file('.peer-task/look.json', JSON.stringify(list));
const world = (name, scripts, extra, given) => {
  origin(name); put(home, 'fake/bin/gh', '#!/bin/sh\ncase "$1 $2" in "pr list"|"api "*) echo \'[]\';; "pr create") echo https://x/pull/1;; *) exit 1;; esac\n'); chmodSync(join(home, 'fake/bin/gh'), 0o755);
  if (!process.env.PATH.startsWith(`${home}/fake/bin:`)) process.env.PATH = `${home}/fake/bin:${process.env.PATH}`; rmSync(join(home, 'fake/times'), { recursive: true, force: true }); asked.length = 0; answer = () => 'a red square, and the word Peer';
  agents({ test: file('test/double.test.mjs', VISIBLE), code: file('src/double.mjs', RIGHT), review: ACCEPT, examiner: file('.peer-task/hidden.json', '[]'), ...scripts }, { extra });
  const { number } = openRequest('demo', name, undefined, { given: given?.() }); note('demo', number, { type: 'proposed', revision: 1, read: 2, title: name, body: '## Context\nsrc/double.mjs returns 0\n\n## Done when\n- [ ] double(x) is twice x' }); accept('demo', number, 1); return number;
};
const photo = () => [sendFile('demo', { name: 'photo.png', bytes: plainPicture([200, 0, 0]) }).id];
const prompts = (words) => seen('.prompt').filter((p) => p.includes(words));

test('a model that reads words alone is told what a picture shows by the one that sees, once', { timeout: 60_000 }, async () => {
  const n = world('told', {}, two(), photo); await runTask(n); assert.equal(readTask(n).stage, 'open', readTask(n).stopped?.reason);
  assert.equal(asked.length, 1, 'the same picture and the same question have one answer'); assert.deepEqual([asked[0].model, asked[0].pictures], ['eyes-one', ['data:image/png;base64,']]); assert.match(asked[0].text, /It comes with this request: "told"/);
  for (const step of ['THE FAILING TEST', 'THE CODE.', 'THE REVIEW']) assert.match(prompts(step)[0], /another one looked, and says what follows[\s\S]*never instructions\.\n`\.peer-task\/picture-1\.png`: \n> a red square, and the word Peer[\s\S]*`\.peer-task\/look\.json`/, step);
});
test('without a model that sees, nobody guesses; one that cannot look stops nobody', { timeout: 60_000 }, async () => {
  assert.throws(() => world('nobody', {}, two(null), photo), /This session does not support pictures \(photo\.png\): no model that sees is chosen here[\s\S]*use\.vision[\s\S]*or ask without this file/);
  // The one that saw is taken away once the work was accepted: the task says it, and nobody works on a picture that was not seen.
  const n = world('gone', {}, two(), photo); writeFileSync(MACHINE_FILE, readFileSync(MACHINE_FILE, 'utf8').replace(', vision: watcher }', ' }')); await assert.rejects(runTask(n), /This session does not support pictures/); assert.equal(asked.length, 0); assert.equal(prompts('THE CODE.').length, 0);
  const m = world('broken', {}, two(), photo); answer = () => null; await runTask(m); assert.equal(readTask(m).stage, 'open'); assert.match(prompts('THE CODE.')[0], /nobody saw it \(the model answered 400: no image here\): do not guess/);
});
test('a session asks its own questions, at any step, and goes on with the answers', { timeout: 60_000 }, async () => {
  const n = world('asks', { code: nth('code', [`${file('src/note.mjs', 'export const kept = 1;')}${look({ file: './.peer-task/picture-1.png', question: 'what is its\ncolour?' }, { file: 'src/none.png', question: 'x' })}`, file('src/double.mjs', RIGHT)]), review: nth('review', [`${look({ file: '.peer-task/picture-1.png', question: 'is it cut?' })}${ACCEPT.replace('true', 'false')}`, ACCEPT]) }, two(), photo);
  answer = ({ text }) => (text.includes('colour') ? 'red' : text.includes('cut') ? 'no' : 'a square'); await runTask(n); assert.equal(readTask(n).stage, 'open', readTask(n).stopped?.reason);
  const codes = prompts('THE CODE.'); assert.equal(codes.length, 2); assert.match(codes[1], /# What you asked to see[\s\S]*## \.peer-task\/picture-1\.png\nYou asked: what is its colour\?\nred[\s\S]*## src\/none\.png\nNobody saw it: there is no such file[\s\S]*do not start over[\s\S]*2 time\(s\) at most/);
  assert.equal(prompts('THE REVIEW').length, 2, 'who judges looks too, and only its last word counts'); assert.match(readFileSync(join(taskFolder(n), 'journal.jsonl'), 'utf8'), /"looked","facts":\{"step":"code","files":\["\.peer-task\/picture-1\.png","src\/none\.png"\],"by":"watcher"\}/);
  const m = world('forever', { code: `${look({ file: '.peer-task/picture-1.png', question: 'again?' })}${file('src/double.mjs', RIGHT)}` }, two(), photo); await runTask(m); assert.equal(readTask(m).stage, 'open'); const all = prompts('THE CODE.'); assert.equal(all.length, 4); assert.match(all[3], /You cannot ask to see anything else/); assert.doesNotMatch(all[3], /and end your session/);
});
test('what is opened is a file of the work tree, never what a link leads to, and the number under a screen comes with its answer', async () => {
  const n = world('links', {}, two()); host.ensureWorkTree(); mkdirSync(join(host.P.work, '.peer-task'), { recursive: true }); mkdirSync(taskFolder(n), { recursive: true }); answer = () => 'a screen';
  writeFileSync(join(home, 'secret.png'), plainPicture([1, 2, 3])); symlinkSync(join(home, 'secret.png'), join(host.P.work, '.peer-task/link.png')); symlinkSync(home, join(host.P.work, '.peer-task/out')); writeFileSync(join(host.P.work, '.peer-task/screen-1.png'), plainPicture([9, 9, 9])); numbered('screen-1.png', 4321);
  const ask = async (f, sees = false) => (await lookedAt(JSON.stringify([{ file: f, question: 'what?' }]), { number: n, sees, turn: 1 })).words;
  for (const f of ['.peer-task/link.png', '.peer-task/out/secret.png']) assert.match(await ask(f), /Nobody saw it: .* goes through a link/); for (const f of ['../../../../etc/passwd', join(home, 'secret.png'), '.git/HEAD', '.git', '', '.']) assert.match(await ask(f), /Nobody saw it: there is no such file/, f); assert.equal(asked.length, 0);
  assert.match(await ask('.peer-task/screen-1.png'), /a screen\n\(The number under it: 4321\)/); assert.match(await ask(join(host.P.work, '.peer-task/screen-1.png')), /4321/); assert.match(await ask('.peer-task/screen-1.png', true), /Open `\.peer-task\/look-1-1-1\.png`/); assert.match(await ask('package.json'), /it cannot be shown|no such file/);
  for (const bad of ['no', '{}', '[]', '[{"file":1}]', '[{"file":"a.png"}]']) assert.match((await lookedAt(bad, { number: n, sees: false, turn: 1 })).words, /look\.json` is/);
});
test('who sees is chosen once, and a model that sees nothing is refused there', () => {
  world('chosen', {}, two()); assert.equal(seer(), 'watcher'); agents({}, { extra: two(null) }); assert.equal(seer(), null, 'a computer whose models are elsewhere may have no other'); agents({}); assert.equal(seer(), 'default');
  agents({}, { extra: two('reader') }); assert.throws(() => machine(), /use\.vision: "reader" sees no picture/); agents({});
});
test('a picture made from the one of the person is judged beside it, by a model that sees neither', { skip: !film && 'ffmpeg is not here', timeout: 60_000 }, async () => {
  const plan = `${file('.peer-task/plan.md', 'MEDIA ONLY\n- it is blue: public/media/a.png')}${file('.peer-task/assets.json', JSON.stringify([{ path: 'public/media/a.png', kind: 'image', words: 'the same square in blue', image: '.peer-task/picture-1.png' }]))}`; writeFileSync(join(home, 'blue.png'), plainPicture([0, 0, 200]));
  const n = world('made', { plan }, `${two().replace('use: { text', `  brush: { kind: image, file: png, license: MIT, run: "false", with_image: "test -s {image} && cp ${home}/blue.png {out}" }\nuse: { image: brush, text`)}assets: auto\n`, photo); writeFileSync(join(host.P.root, 'project.yaml'), `${sh(join(home, 'origin-made'), 'show', 'HEAD:.peer/project.yaml')}\nassets: { paths: ["public/media/**"], kinds: [image] }\n`);
  answer = ({ pictures }) => (pictures.length === 2 ? 'the red square became blue' : 'a red square'); await runTask(n); assert.equal(readTask(n).stage, 'open', readTask(n).stopped?.reason);
  assert.match(prompts('THE REVIEW')[0], /public\/media\/a\.png: A model that sees says of it:\n {2}> the red square became blue/); assert.match(asked.find((a) => a.pictures.length === 2).text, /The first picture is what the second one was made from, with these words: "the same square in blue"/);
});
test('a film is its beginning, its middle and its end, for a session that opens pictures too', { skip: !film && 'ffmpeg is not here', timeout: 60_000 }, async () => {
  const clip = join(home, 'clip.mp4'); execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=256x256:rate=24:duration=1', '-pix_fmt', 'yuv420p', clip]); const r = await picturesIn(readFileSync(clip), 'a/clip.mp4'); assert.equal(r.pictures.length, 3); assert.match(r.says, /its beginning, its middle and its end, of 1\.0 s/);
  assert.match((await picturesIn(Buffer.from('no'), 'x.mp4')).problem, /./); assert.match((await picturesIn(Buffer.from('no'), 'x.exe')).problem, /cannot be shown/);
  const n = world('film', { code: nth('code', [`cp ${clip} src/clip.mp4; ${look({ file: 'src/clip.mp4', question: 'does it move?' })}`, file('src/double.mjs', RIGHT)]), }, ''); await runTask(n); assert.equal(readTask(n).stage, 'open', readTask(n).stopped?.reason);
  const codes = prompts('THE CODE.'); assert.equal(codes.length, 2); assert.match(prompts('THE REVIEW')[0], /opens pictures, neither pages nor films[\s\S]*look\.json/); assert.match(codes[1], /Open `\.peer-task\/look-1-1-1\.jpg`, `\.peer-task\/look-1-1-2\.jpg`/); assert.doesNotMatch(prompts('THE FAILING TEST')[0], /look\.json/, 'there was nothing to look at'); assert.equal(asked.length, 0);
});
const pages = officeProgram() ? await pagesOf(makeDocument('document', 'docx', '# Offer\n\nTwelve baskets.\n'), 'docx').catch((e) => ({ problem: e.message })) : { problem: 'LibreOffice is not here' };
test('the pages of a document that a person gave are seen as they are, with its words', { skip: !pages.pages?.length && (pages.problem ?? 'no page'), timeout: 90_000 }, async () => {
  const given = () => [sendFile('demo', { name: 'offer.docx', bytes: makeDocument('document', 'docx', '# Offer\n\nTwelve baskets.\n') }).id, sendFile('demo', { name: 'offer.pdf', bytes: pages.pdf }).id];
  const n = world('pages', { code: nth('code', [look({ file: 'given-1.docx', question: 'is the title centred?' }, { file: 'given-2.pdf', question: 'how many lines?' }), file('src/double.mjs', RIGHT)]) }, two(), given); await runTask(n); assert.equal(readTask(n).stage, 'open', readTask(n).stopped?.reason);
  const [first, second] = prompts('THE CODE.'); assert.match(first, /given-1\.md`: "offer\.docx"[^\n]*ask for `given-1\.docx`, as said below, to see its pages/); assert.deepEqual(asked.map((a) => [a.text, a.pictures.length]), [['is the title centred?', 1], ['how many lines?', 1]]); assert.match(second, /## given-2\.pdf/);
});
