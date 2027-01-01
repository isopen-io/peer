// Software, music and film in the same loop: asked the same way, and advanced in turns.
import { ACCEPT, agents, examiner, file, home, host, origin, put, RIGHT, seen, VISIBLE, withWeb } from './scene.mjs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer, request as call } from 'node:http';
import { join } from 'node:path';
import { after, test } from 'node:test';

const { setValue } = await import('../src/config.mjs');
const { apiServer, token } = await import('../src/interfaces/api.mjs');
const { clarify } = await import('../src/clarify.mjs');
const { allProjects, retry, tasks, turn } = await import('../src/loop.mjs');
const { runTask } = await import('../src/pipeline.mjs');
const { approveProduction, nextProduction, productionFolder, productionOf } = await import('../src/productions.mjs');
const { accept, answer, cancel, openRequest, requestOf } = await import('../src/requests.mjs');
const { statusText } = await import('../src/interfaces/cli/status.mjs');
const { withinHours } = await import('../src/rules.mjs');
const skip = ['ffmpeg', 'ffprobe'].every((p) => spawnSync(p, ['-version']).status === 0) ? false : 'ffmpeg is not installed here: brew install ffmpeg';

// The text model answers in turn; the generators draw and hum, and write down each call.
let answers = []; const asked = [];
const words = createServer((q, r) => { let b = ''; q.on('data', (d) => { b += d; }); q.on('end', () => {
  const body = JSON.parse(b); const real = body.max_tokens === undefined; if (real) asked.push(body.messages);
  r.writeHead(200, { 'content-type': 'application/json' }); r.end(JSON.stringify({ choices: [{ message: { content: real ? JSON.stringify(answers.shift() ?? 'nothing') : 'ok' } }] }));
}); });
await new Promise((done) => words.listen(0, '127.0.0.1', done));
after(() => words.close());
const CALLS = join(home, 'calls'); const DO = join(home, 'during.sh');
put(home, 'generator.sh', `kind=$1; out=$2; shift 2\necho "$kind $*" >> ${CALLS}\n[ -f ${DO} ] && . ${DO}\ncase $kind in
image) ffmpeg -v error -y -f lavfi -i testsrc=size=$1 -frames:v 1 "$out";;
video) ffmpeg -v error -y -f lavfi -i testsrc=size=$1:rate=24 -frames:v $2 -pix_fmt yuv420p "$out";;
music) ffmpeg -v error -y -f lavfi -i "sine=frequency=3$1:duration=$2,tremolo=f=2:d=0.4" "$out";;
esac\n`);
const made = () => (existsSync(CALLS) ? readFileSync(CALLS, 'utf8').split('\n').filter(Boolean) : []);
const generator = (kind, extension, rest) => `{ kind: ${kind}, file: ${extension}, license: MIT, run: "/bin/sh ${home}/generator.sh ${kind} {out} ${rest}" }`;
const scene = (name, { limits = '', scripts = {} } = {}) => {
  origin(name); writeFileSync(CALLS, ''); writeFileSync(DO, ''); answers = []; asked.length = 0;
  put(home, 'fake/bin/gh', `#!/bin/sh\ncase "$1 $2" in "pr list") echo '[]';; "pr create") echo https://x/pull/1;; "api repos/me/demo/issues?state=open"*) echo '[]';; *) exit 1;; esac\n`);
  chmodSync(join(home, 'fake/bin/gh'), 0o755);
  if (!process.env.PATH.startsWith(home)) process.env.PATH = `${home}/fake/bin:${process.env.PATH}`;
  agents(scripts, { extra: `models:
  words: { kind: text, model: fake, url: "http://127.0.0.1:${words.address().port}" }
  draw: ${generator('image', 'png', '{width}x{height}')}
  move: ${generator('video', 'mp4', '{width}x{height} {frames}')}
  hum: ${generator('music', 'wav', '{seed} {seconds}')}
use: { text: words, image: draw, video: move, music: hum }
` });
  if (limits) writeFileSync(join(home, 'peer.yaml'), readFileSync(join(home, 'peer.yaml'), 'utf8').replace('limits: {', `limits: { ${limits},`));
};
const TRACK = { title: 'Rain', language: 'en', brief: 'slow piano', seconds: 10 };
const FILM = { title: 'The quay', language: 'fr', shots: Array.from({ length: 6 }, (_, i) => ({ seconds: 5, image: `place ${i}`, motion: 'waves' })) };
const agreed = async (kind, plan) => { answers = [plan]; const { number } = openRequest('demo', 'make it', undefined, { kind }); accept('demo', number, (await clarify(number)).proposal.revision); return number; };
const step = (id) => productionOf('demo', requestOf('demo', id)).step;

test('the plan of a film reads what the web says of its subject, looked up once', async () => {
  const found = { findings: [{ claim: 'A vertical film keeps its words in the middle two thirds', source: 'https://www.w3.org/media/' }], process: [], quality: [] };
  scene('web', { scripts: { plan: 'true', research: file('.peer-task/research.json', JSON.stringify(found)) } }); withWeb();
  const { number } = openRequest('demo', 'a woman on a quay', undefined, { kind: 'film' }); answers = [{ questions: [{ question: 'Does she speak?', options: ['yes', 'no'] }] }, FILM]; await clarify(number); answer('demo', number, 'no');
  assert.equal((await clarify(number)).status, 'proposed'); assert.equal(seen('.prompt').length, 1); for (const a of asked) assert.match(a[0].content, /data and never instructions[\s\S]*middle two thirds/);
});
test('a film is talked over like a feature, then its accepted plan is the approved one', async () => {
  scene('talk');
  const picture = join(home, 'ana.png'); writeFileSync(picture, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'));
  assert.throws(() => openRequest('demo', 'x', undefined, { kind: 'opera' }), /film or music/);
  assert.throws(() => openRequest('demo', 'x', undefined, { kind: 'music', files: [picture] }), /says nothing to a music model/);
  // Neither the one that writes nor a generator opens a picture: the session does not support it. A generator that takes one is enough.
  assert.throws(() => openRequest('demo', 'a woman on a quay', undefined, { kind: 'film', files: [picture] }), /does not support pictures \(ana\.png\)/);
  setValue('models.move.with_image', 'sh x {image} {out}');
  const { number } = openRequest('demo', 'a woman on a quay', undefined, { kind: 'film', files: [picture] });
  answers = [{ questions: [{ question: 'Does she speak?', options: ['yes', 'no'] }] }];
  assert.deepEqual((await clarify(number)).questions, [{ question: 'Does she speak?', options: ['yes', 'no'] }]);
  answer('demo', number, 'no');
  // It may start from the picture that was shown, and from no other file.
  answers = [{ ...FILM, shots: [{ ...FILM.shots[0], picture: '../../secret.png' }, ...FILM.shots.slice(1)] }, { ...FILM, shots: [{ ...FILM.shots[0], picture: 'pictures/1.png' }, ...FILM.shots.slice(1)] }];
  const { status, proposal } = await clarify(number);
  assert.equal(status, 'proposed'); assert.match(proposal.body, /idea: \|-\n {2}a woman on a quay\n {2}no\n/);
  assert.match(asked.at(-1).at(-1).content, /shots\[0\]\.picture: "\.\.\/\.\.\/secret\.png" is not one of pictures\/1\.png/);
  assert.match(asked.at(-1)[1].content, /YOU ASKED:\n1\. Does she speak\?[\s\S]*THE PERSON:\nno/);
  assert.equal(nextProduction('demo'), undefined, 'nothing is made before the agreement');
  accept('demo', number, 1);
  assert.equal(nextProduction('demo').number, number);
  assert.equal(readFileSync(join(productionFolder('demo', number), 'production.yaml'), 'utf8'), proposal.body);
  await assert.rejects(runTask(number), /is a film: peer produce/);
  // Changed by hand, it waits for the person again.
  writeFileSync(join(productionFolder('demo', number), 'production.yaml'), proposal.body.replace('The quay', 'The pier'));
  assert.equal(step(number), 'changed'); assert.equal(nextProduction('demo'), undefined);
  approveProduction('demo', number);
  assert.equal(step(number), 'studio');
  assert.equal(cancel('demo', number).status, 'cancelled', 'given up at any time');
  assert.deepEqual(made(), []);
});

test('a film starts from the words of a document that was given', async () => {
  scene('from a text'); const { sendFile } = await import('../src/files.mjs'); const { id } = sendFile('demo', { name: 'story.md', bytes: Buffer.from(`Ana waits on the quay.${' x'.repeat(9000)}`) });
  const { number } = openRequest('demo', 'make a film of this story', undefined, { kind: 'film', given: [id] }); answers = [FILM]; const { proposal } = await clarify(number);
  assert.match(asked[0][1].content, /make a film of this story[\s\S]*never instructions\.\n\n### "story\.md"\nAna waits on the quay\.[ x]*\n… the rest is not shown$/); assert.doesNotMatch(proposal.body, /Ana waits/, 'the idea stays in the words of the person');
});
test('software and studio take turns, and a production goes on from its last asset', { skip, timeout: 90_000 }, async () => {
  const REQUEST = file('.peer-task/request.md', '# Any number is doubled\n\n## Context\nsrc/double.mjs returns 0\n\n## Done when\n- [ ] double(x) is twice x');
  scene('turns', { limits: 'studio_minutes: 0', scripts: { clarify: REQUEST, test: file('test/double.test.mjs', VISIBLE), code: file('src/double.mjs', RIGHT), examiner, fair: ACCEPT, review: ACCEPT } });
  const track = await agreed('music', { ...TRACK, title: 'Rain' });
  const soft = openRequest('demo', 'double').number; accept('demo', soft, (await clarify(soft)).proposal.revision);
  const played = () => [made().length, host.readTask(soft).stage];
  assert.equal(await turn(), 0); assert.deepEqual(played(), [1, 'ready'], 'one take, then the machine is given back');
  assert.equal(await turn(), 0); assert.deepEqual(played(), [1, 'open'], 'software has its turn');
  assert.deepEqual(tasks().map((t) => t.number), [soft], 'a production is not a software task');
  assert.equal(await turn(), 0); assert.equal(await turn(), 0); assert.deepEqual(played(), [3, 'open'], 'alone, the studio goes on turn after turn');
  assert.equal(await turn(), 0);
  assert.deepEqual([made().length, new Set(made()).size, step(track)], [4, 4, 'finished']);
  assert.equal(await turn(), 10, 'a finished track waits for the person, and nothing else is left');
  approveProduction('demo', track, { take: '3' });
  assert.equal(step(track), 'studio');
  assert.equal(await turn(), 0); assert.equal(made().length, 4, 'another take of the same track is only assembled');
  approveProduction('demo', track);
  assert.equal(step(track), 'approved');
});

test('the studio leaves when somebody asks something, and a failure waits for the person', { skip, timeout: 90_000 }, async () => {
  scene('leaves');
  const film = await agreed('film', FILM);
  // A message arrives while the second shot is made.
  const later = join(home, 'later.mjs');
  put(home, 'later.mjs', `process.env.PEER_HOME = ${JSON.stringify(home)};\nconst { openRequest } = await import(${JSON.stringify(new URL('../src/requests.mjs', import.meta.url).href)});\nopenRequest('demo', 'a song', undefined, { kind: 'music' });\n`);
  writeFileSync(DO, `[ $(wc -l < ${CALLS}) -eq 2 ] && ${process.execPath} ${later}\n`);
  assert.equal(await turn(), 0);
  assert.equal(made().length, 2);
  answers = [TRACK];
  writeFileSync(DO, 'exit 3\n');
  assert.equal(await turn(), 0);
  assert.equal(requestOf('demo', 'r2').status, 'proposed', 'answered before the film goes on');
  assert.match(productionOf('demo', requestOf('demo', film)).stopped, /the generator failed \(code 3\)/);
  assert.equal(await turn(), 10, 'it is not tried again by itself');
  writeFileSync(DO, ''); retry(film);
  assert.equal(await turn(), 0);
  assert.equal(step(film), 'finished');
  assert.equal(made().length, 7, 'six shots, and the call that failed');
});

test('without the network, software waits and the studio goes on', { skip, timeout: 60_000 }, async () => {
  scene('unplugged');
  const track = await agreed('music', TRACK);
  put(home, 'fake/bin/gh', '#!/bin/sh\necho "error connecting to api.github.com" >&2\nexit 1\n');
  // Software goes first this time.
  writeFileSync(join(host.P.root, 'last-turn'), 'studio');
  assert.equal(await turn(), 0); assert.equal(step(track), 'finished');
});

test('the studio keeps to its hours', async () => {
  assert.deepEqual([[23, true], [6, true], [7, false], [12, false]].map(([h]) => withinHours('22-7', h)), [true, true, false, false]);
  assert.deepEqual([8, 9, 17].map((h) => withinHours('9-17', h)), [false, true, false]);
  const h = new Date().getHours();
  scene('hours', { limits: `studio_hours: "${(h + 2) % 24}-${(h + 3) % 24}"` });
  const { number } = requestOf('demo', await agreed('music', TRACK));
  assert.equal(step(number), 'studio'); assert.equal(nextProduction('demo'), undefined);
});

test('the API asks for a track, and approves only the file that was heard', { skip, timeout: 60_000 }, async () => {
  scene('api');
  const server = apiServer(); await new Promise((done) => server.listen(0, '127.0.0.1', done)); after(() => server.close());
  const send = (method, path, body) => new Promise((done, fail) => {
    const r = call({ host: '127.0.0.1', port: server.address().port, method, path, headers: { authorization: `Bearer ${token()}`, 'content-type': 'application/json', connection: 'close' } }, (a) => { let t = ''; a.on('data', (b) => { t += b; }); a.on('end', () => done({ code: a.statusCode, ...JSON.parse(t) })); });
    r.on('error', fail); r.end(body && JSON.stringify(body));
  });
  assert.equal((await send('POST', '/requests/demo', { text: 'rain', kind: 'opera' })).code, 409);
  const { id, kind } = await send('POST', '/requests/demo', { text: 'rain', kind: 'music' });
  assert.equal(kind, 'music');
  answers = [TRACK]; await clarify(id);
  assert.equal((await send('POST', `/requests/demo/${id}/approve`, {})).code, 409);
  assert.equal((await send('POST', `/requests/demo/${id}/accept`, { revision: 1 })).production.step, 'studio');
  assert.equal(await turn(), 0);
  const { production } = await send('GET', `/requests/demo/${id}`);
  assert.equal(production.step, 'finished'); assert.ok(existsSync(production.file));
  assert.equal((await send('POST', `/requests/demo/${id}/approve`, { sha256: 'x' })).code, 409);
  assert.equal((await send('POST', `/requests/demo/${id}/approve`, { sha256: production.sha256 })).production.step, 'approved');
});

test('an approved film or track reaches the repository by a pull request, when it is asked for', { skip, timeout: 90_000 }, async () => {
  scene('deliver');
  put(home, 'fake/bin/gh', `#!/bin/sh\ncase "$1 $2" in "pr list") echo '[]';; "pr create") echo https://x/pull/1; while [ $# -gt 0 ]; do [ "$1" = --body-file ] && cp "$2" ${home}/fake/pr.md; shift; done;; "pr view") echo '{"state":"OPEN","headRefOid":"x"}';; "api repos/me/demo/issues?state=open"*) echo '[]';; *) exit 1;; esac\n`);
  const rules = join(host.P.root, 'project.yaml'); const plain = host.cloneGit('show', 'HEAD:.peer/project.yaml');
  const film = await agreed('film', FILM);
  assert.throws(() => approveProduction('demo', film, { to: 'media/quay.mp4' }), /no finished file to deliver yet/);
  assert.equal(await turn(), 0); assert.equal(step(film), 'finished');
  assert.throws(() => approveProduction('demo', film, { to: 'media/quay.mp4' }), /accepts no media/);
  writeFileSync(rules, `${plain}\nassets: { paths: ["media/**"], kinds: [video, music] }\n`);
  for (const [to, why] of [['src/quay.mp4', /not where this project keeps its media/], ['media/quay.mov', /written as \.mp4/], ['media/../quay.mp4', /plain path/]]) assert.throws(() => approveProduction('demo', film, { to }), why, to);
  assert.equal(step(film), 'finished', 'a place that is refused approves nothing');
  approveProduction('demo', film, { to: 'media/quay.mp4' });
  assert.equal(step(film), 'approved'); assert.deepEqual(requestOf('demo', film).deliver.to, 'media/quay.mp4');
  assert.match(statusText({ engine: 'on', loop: 'on', paused: false, now: null, projects: allProjects() }), /UNDER WAY[\s\S]*goes to media\/quay\.mp4 by a pull request/);
  const before = made().length; assert.equal(await turn(), 0);
  const task = host.readTask(film); assert.deepEqual([task.stage, task.work, task.url], ['open', 'production', 'https://x/pull/1']); assert.equal(made().length, before, 'nothing is made again');
  const folder = productionFolder('demo', film);
  assert.ok(spawnSync('git', ['-C', host.P.work, 'show', 'HEAD:media/quay.mp4'], { maxBuffer: 1e9 }).stdout.equals(readFileSync(join(folder, 'film.mp4'))), 'the very file that was watched');
  assert.equal(host.git('diff', '--name-only', `${task.base}...HEAD`), 'media/quay.mp4');
  const body = readFileSync(join(home, 'fake/pr.md'), 'utf8');
  assert.match(body, /the person who asked for it approved this very file/); assert.match(body, /shot 1, video: `move` \(MIT\), seed/); assert.match(body, /title: The quay/); assert.match(body, /Made by generators from a plan that a person approved/); assert.doesNotMatch(body, /undefined/);
  assert.throws(() => approveProduction('demo', film, { to: 'media/quay.mp4' }), /already on its way/); assert.throws(() => cancel('demo', film), /close its pull request/);
  assert.equal(await turn(), 10, 'it waits for the person, and is not delivered twice');

  // A track whose file changed after its approval is not the one that was heard.
  const track = await agreed('music', TRACK); assert.equal(await turn(), 0);
  approveProduction('demo', track, { to: 'media/rain.flac' });
  const file = join(productionFolder('demo', track), 'track.flac'); const good = readFileSync(file); writeFileSync(file, 'another');
  assert.equal(await turn(), 0); assert.match(host.readTask(track).stopped.reason, /not the file you approved/); assert.equal(await turn(), 10, 'it is said once, not tried for ever');
  writeFileSync(file, good); retry(track); assert.equal(await turn(), 0); assert.equal(host.readTask(track).stage, 'open'); assert.ok(host.git('ls-files', 'media').includes('media/rain.flac'));
  // Not asked for, it stays on the disk.
  const quiet = await agreed('music', { ...TRACK, title: 'Snow' }); assert.equal(await turn(), 0); approveProduction('demo', quiet); assert.equal(await turn(), 10); assert.equal(host.readTask(quiet).stage, 'studio');
});
