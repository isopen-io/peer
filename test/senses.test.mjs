// Each kind of file goes to a model made for it. Where there is none, the session says that it does not support that kind.
import { ACCEPT, agents, file, home, host, origin, put, RIGHT, seen, VISIBLE } from './scene.mjs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { after, before, test } from 'node:test';

const { clarify } = await import('../src/clarify.mjs');
const { machine } = await import('../src/config.mjs');
const { readable, sendFile } = await import('../src/files.mjs');
const { soundIn } = await import('../src/heard.mjs');
const { runTask } = await import('../src/pipeline.mjs');
const { accept, answer, note, openRequest, requests } = await import('../src/requests.mjs');
const { plainPicture } = await import('../src/rules.mjs');
const { forFilm, missingProgram, needsAnother, notSupported, readers, sayReaders, senseOf } = await import('../src/senses.mjs');
const { officeProgram } = await import('../src/scripts.mjs');
const { mayLook } = await import('../src/sight.mjs');
const { readTask } = host;

const made = (name, ...args) => { try { execFileSync('ffmpeg', ['-v', 'error', '-y', ...args, join(home, name)]); return readFileSync(join(home, name)); } catch { return null; } };
const TONE = made('tone.mp3', '-f', 'lavfi', '-i', 'sine=d=2'); const FILM = made('film.mp4', '-f', 'lavfi', '-i', 'testsrc=d=2:s=128x96', '-f', 'lavfi', '-i', 'sine=d=2', '-shortest', '-pix_fmt', 'yuv420p'); const MUTE = made('mute.mp4', '-f', 'lavfi', '-i', 'testsrc=d=1:s=128x96', '-pix_fmt', 'yuv420p'); const skip = !(TONE && FILM && MUTE) && 'ffmpeg is not here';
const asked = []; let url; const eyes = createServer((q, r) => { let all = ''; q.on('data', (d) => { all += d; }); q.on('end', () => { const { messages = [] } = JSON.parse(all || '{}'); const content = messages.at(-1)?.content; r.setHeader('connection', 'close'); r.setHeader('content-type', 'application/json'); if (!Array.isArray(content)) return r.end('{"choices":[]}'); asked.push(content.length - 1); return r.end(JSON.stringify({ choices: [{ message: { content: 'coloured bars' } }] })); }); });
before(async () => { await new Promise((done) => eyes.listen(0, '127.0.0.1', done)); url = `http://127.0.0.1:${eyes.address().port}`; put(home, 'ear.sh', `cp "$1" ${home}/heard.wav; echo x >> ${home}/ears; echo 'the blue one, please' > "$2/words.txt"\n`); }); after(() => eyes.close());
const EAR = () => `  ear: { kind: transcript, file: txt, run: "sh ${home}/ear.sh {audio} {folder}" }\n`;
const has = ({ sees = true, hears = true } = {}) => `models:\n  reader: { kind: text, model: blind-one, url: "${url}" }\n  watcher: { kind: text, model: eyes-one, url: "${url}", vision: true }\n${EAR()}  lost: { kind: transcript, file: txt, run: "no-such-ear {audio} {folder}", install: "get the ear" }\nuse: { text: reader${sees ? ', vision: watcher' : ''}${hears ? `, transcript: ${hears === true ? 'ear' : hears}` : ''} }\n`;
const nth = (name, ways) => `mkdir -p ${home}/fake/times; echo x >> ${home}/fake/times/${name}; case $(wc -l < ${home}/fake/times/${name} | tr -d ' ') in\n${ways.map((w, i) => `${i === ways.length - 1 ? '*' : i + 1}) ${w.trimEnd()}\n;;`).join('\n')}\nesac`;
const world = (name, extra, scripts = {}) => {
  agents({}); origin(name); put(home, 'fake/bin/gh', '#!/bin/sh\ncase "$1 $2" in "pr list"|"api "*) echo \'[]\';; "pr create") echo https://x/pull/1;; *) exit 1;; esac\n'); chmodSync(join(home, 'fake/bin/gh'), 0o755); if (!process.env.PATH.startsWith(`${home}/fake/bin:`)) process.env.PATH = `${home}/fake/bin:${process.env.PATH}`;
  rmSync(join(home, 'fake/times'), { recursive: true, force: true }); rmSync(join(home, 'ears'), { force: true }); asked.length = 0; agents({ test: file('test/double.test.mjs', VISIBLE), code: file('src/double.mjs', RIGHT), review: ACCEPT, examiner: file('.peer-task/hidden.json', '[]'), ...scripts }, { extra });
};
const give = (name, bytes) => sendFile('demo', { name, bytes }).id;
const start = (name, ...given) => { const { number } = openRequest('demo', name, undefined, { given }); note('demo', number, { type: 'proposed', revision: 1, read: 2, title: name, body: '## Context\nsrc/double.mjs returns 0\n\n## Done when\n- [ ] double(x) is twice x' }); accept('demo', number, 1); return number; };
const prompts = (words) => seen('.prompt').filter((p) => p.includes(words));

test('a film and a sound are known by what they hold, not by their name', { skip }, () => {
  for (const [name, bytes, format, kind] of [['a.mp3', TONE, 'mp3', 'sound'], ['a.txt', TONE, 'mp3', 'sound'], ['a.mp4', FILM, 'mp4', 'video'], ['a.mov', FILM, 'mov', 'video'], ['a.m4a', FILM, 'm4a', 'sound']]) assert.deepEqual(readable(name, bytes), { format, kind, notes: [] }, name);
  assert.throws(() => readable('a.mp3', Buffer.from('hello')), /none of what Peer reads: [\s\S]*a film[\s\S]*a sound/); assert.deepEqual(readable('a.txt', Buffer.from('ID3 is a tag')).format, 'txt');
});
test('what is not installed is told from what is, and what cannot be told is not said', () => {
  for (const command of ['sh x', 'A=1 sh x', `cd ${home} && sh x`, 'echo x', 'sh -c "no-such-x && y"', '$X y', 'x/y z']) assert.equal(missingProgram(command), null, command);
  for (const [command, why] of [['no-such-x a', 'no-such-x'], ['~/no-such/x a', '~/no-such/x'], ['cd /no-such && sh x', '/no-such'], [`cd ${home} && ./no-such a`, './no-such'], ['sh x && no-such-x', 'no-such-x']]) assert.equal(missingProgram(command), why, command);
});
test('each kind has its reader, or the reason why nobody reads it', () => {
  world('kinds', has()); assert.deepEqual(readers(machine()).picture, { by: 'watcher' }); assert.equal(senseOf('docx'), null); if (!skip) assert.deepEqual([readers(machine()).film, readers(machine()).sound], [{ by: 'watcher' }, { by: 'ear' }]); assert.equal(needsAnother([], ['x.png'], machine()), true); assert.equal(needsAnother([{ format: 'docx' }], [], machine()), false); assert.equal(needsAnother([{ format: 'mp3' }], [], machine()), true);
  const all = [{ name: 'a.docx', format: 'docx' }, { name: 'b.png', format: 'png' }, { name: 'c.mp4', format: 'mp4' }, { name: 'd.mp3', format: 'mp3' }]; if (!skip) assert.equal(notSupported(all, machine()), null);
  world('none', has({ sees: false, hears: false })); const no = notSupported(all, machine()); assert.match(no, /does not support pictures \(b\.png\)[\s\S]*does not support films \(c\.mp4\)[\s\S]*does not support sounds \(d\.mp3\): no model that listens/); assert.doesNotMatch(no, /a\.docx/); assert.match(sayReaders(machine()), /words, Office files, PDF +reader\n {2}pictures[^\n]*not supported: /);
  world('lost', has({ hears: 'lost' })); assert.match(notSupported(skip ? all.filter((f) => f.format !== 'mp4') : all, machine()), /^This session does not support sounds \(d\.mp3\): lost is not installed here \(no-such-ear\)\. Install it: get the ear\.$/);
  assert.match(mayLook(false, true), /or what is said in a sound or a film, write/); assert.doesNotMatch(mayLook(true), /sound/);
});
test('a file that nobody here reads is refused when it is sent, and nothing is opened for it', { skip }, () => {
  world('refused', has({ sees: false, hears: false })); const before = requests('demo').length; const sound = give('call.mp3', TONE); const picture = give('p.png', plainPicture([1, 2, 3]));
  assert.throws(() => openRequest('demo', 'x', undefined, { given: [sound] }), /This session does not support sounds \(call\.mp3\)[\s\S]*Choose such a model and send it again, or ask without this file/); assert.throws(() => openRequest('demo', 'x', undefined, { files: [join(home, 'shown.png')].filter((f) => { writeFileSync(f, plainPicture([1, 2, 3])); return true; }) }), /does not support pictures \(shown\.png\)/); assert.equal(requests('demo').length, before);
  const { number } = openRequest('demo', 'words alone'); assert.throws(() => answer('demo', number, 'and this', { given: [picture] }), /does not support pictures \(p\.png\)/); assert.equal(requests('demo').at(-1).events.length, 2);
  const list = [{ name: 'p.png', format: 'png' }, { name: 'a.mp3', format: 'mp3' }]; const use = (run) => ({ models: { move: { kind: 'video', run } }, use: { video: 'move' } }); assert.deepEqual(forFilm(list, use('sh x {image}')).map((f) => f.name), ['a.mp3']); for (const run of ['sh x', 'no-such-x {image}']) assert.equal(forFilm(list, use(run)).length, 2, run);
});
test('a sound is heard by the model that listens, once, and every session gets its words', { skip, timeout: 60_000 }, async () => {
  world('heard', has()); const n = start('heard', give('call.mp3', TONE)); await runTask(n); assert.equal(readTask(n).stage, 'open', readTask(n).stopped?.reason);
  assert.equal(readFileSync(join(home, 'ears'), 'utf8'), 'x\n'); assert.equal(readFileSync(join(home, 'heard.wav')).toString('latin1', 0, 4), 'RIFF', 'what Peer wrote again, not what was sent'); assert.equal(asked.length, 0);
  for (const step of ['THE CODE.', 'THE REVIEW']) assert.match(prompts(step)[0], /given-1\.md`: "call\.mp3", a sound, as a model heard it/); assert.match(readFileSync(join(host.P.work, '.peer-task/given-1.md'), 'utf8'), /2\.\d s\.\nThe words that ear heard in it, which may be wrong in places:[\s\S]*the blue one, please/);
});
test('a film takes two models, one for its pictures and one for its words, and a session may ask for both again', { skip, timeout: 60_000 }, async () => {
  const ask = file('.peer-task/look.json', JSON.stringify([{ file: 'given-1.mp4', question: 'which colour?' }, { file: 'docs/note.mp3', question: 'who speaks?' }]));
  world('film', has(), { code: nth('code', [`mkdir -p docs; cp ${home}/tone.mp3 docs/note.mp3\n${ask}`, `rm -r docs\n${file('src/double.mjs', RIGHT)}`]) }); const n = start('film', give('visit.mp4', FILM)); await runTask(n); assert.equal(readTask(n).stage, 'open', readTask(n).stopped?.reason);
  assert.deepEqual(asked, [3, 3]); assert.match(readFileSync(join(host.P.work, '.peer-task/given-1.md'), 'utf8'), /## What it shows, from its beginning, its middle and its end[\s\S]*coloured bars[\s\S]*## What is heard in it[\s\S]*the blue one, please/);
  const [, again] = prompts('THE CODE.'); assert.match(again, /## given-1\.mp4[^\n]*\nYou asked: which colour\?\ncoloured bars\n[\s\S]*> the blue one, please[\s\S]*## docs\/note\.mp3\nYou asked: who speaks\?\n[\s\S]*> the blue one, please/);
  // Without an ear, a film is still seen, and nobody pretends to have heard it.
  world('deaf', has({ hears: false })); const m = start('deaf', give('visit.mp4', FILM)); await runTask(m); assert.equal(readTask(m).stage, 'open'); assert.match(readFileSync(join(host.P.work, '.peer-task/given-1.md'), 'utf8'), /Nobody heard it: no model that listens/); assert.equal(existsSync(join(home, 'ears')), false);
});
test('a film without a sound says so, and a file that only looks like a sound is no sound', { skip }, async () => {
  assert.deepEqual(await soundIn(MUTE), { problem: 'it holds no sound', silent: true }); assert.match((await soundIn(Buffer.from('ID3#EXTM3U\nfile:///etc/passwd'))).problem, /holds no sound|no sound that can be read/); assert.match((await soundIn(Buffer.from('#EXTM3U'))).problem, /no sound that can be read/);
});
test('a scanned PDF is known for one when it is opened, and the session answers that nobody here sees its pages', { skip: !officeProgram() && 'LibreOffice is not here', timeout: 60_000 }, async () => {
  const scan = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >>\nendobj\ntrailer << /Root 1 0 R /Size 4 >>\n%%EOF\n');
  world('scan', has({ sees: false }), { clarify: 'true' }); const r = await clarify(openRequest('demo', 'type it again', undefined, { given: [give('scan.pdf', scan)] }).number); assert.equal(r.status, 'failed'); assert.match(r.why, /does not support pages that are pictures \(scan\.pdf\): no model that sees/); assert.equal(seen('.prompt').length, 0);
  world('read', has()); const id = openRequest('demo', 'type it again', undefined, { given: [give('scan.pdf', scan)] }).number; await clarify(id).catch(() => null); assert.match(seen('.prompt')[0], /"scan\.pdf" could not be read as words[^\n]*ask for `given-1\.pdf`/);
});
test('the pictures of an issue that nobody sees do not stop it, and its pull request says so', { timeout: 60_000 }, async () => {
  world('issue', has({ sees: false })); const body = '## Context\nsrc/double.mjs returns 0\n![a](https://user-images.githubusercontent.com/1/x.png)\n\n## Done when\n- [ ] double(x) is twice x'; writeFileSync(join(home, 'issue.json'), JSON.stringify({ number: 7, title: 'Double', body, state: 'open', author_association: 'OWNER', user: { login: 'me' }, labels: [{ name: 'ready' }], milestone: null }));
  put(home, 'fake/bin/gh', `#!/bin/sh\ncase "$1 $2" in "pr list") echo '[]';; "api repos/me/demo/issues/7") cat ${home}/issue.json;; "api "*) echo '[]';; "pr create") echo https://x/pull/1; while [ $# -gt 0 ]; do [ "$1" = --body-file ] && cp "$2" ${home}/pr.md; shift; done;; *) exit 0;; esac\n`);
  const real = globalThis.fetch; globalThis.fetch = async (at, ...more) => (String(at).startsWith('https://user-images') ? new Response(plainPicture([1, 2, 3])) : real(at, ...more));
  try { await runTask(7); } finally { globalThis.fetch = real; } assert.equal(readTask(7).stage, 'open', readTask(7).stopped?.reason); assert.match(prompts('THE CODE.')[0], /1 picture\(s\) that your model cannot see: do not guess/); assert.match(readFileSync(join(home, 'pr.md'), 'utf8'), /This session does not support pictures \(picture 1 of the issue\)[\s\S]{0,200}done without it/);
});
