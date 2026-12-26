import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const home = mkdtempSync(join(tmpdir(), 'peer-ears-'));
process.env.PEER_HOME = home;
const { MACHINE_FILE, setValue } = await import('../src/config.mjs');
const { benchMusic, listenServer } = await import('../src/bench-music.mjs');
const { calibrateWords, compareEars, earReport } = await import('../src/ears.mjs');
const { BRIEFS } = await import('../src/music-briefs.mjs');
const { productionProblems } = await import('../src/studio-rules.mjs');
const skip = ['ffmpeg', 'ffprobe'].every((p) => spawnSync(p, ['-version']).status === 0) ? false : 'ffmpeg is not installed here: brew install ffmpeg';

test('the twenty briefs are valid plans: ten songs, five in French, and ten pieces without words', () => {
  assert.equal(BRIEFS.length, 20); assert.equal(new Set(BRIEFS.map((b) => b.id)).size, 20);
  assert.deepEqual([BRIEFS.filter((b) => b.lyrics).length, BRIEFS.filter((b) => b.lyrics && b.language === 'fr').length], [10, 5]);
  BRIEFS.forEach(({ id, ...plan }) => assert.deepEqual(productionProblems('music', plan, { byModel: true }), [], id));
});

const song = (wordRate, understood) => ({ wordRate, understood });
test('the limit of words comes from what was understood', () => {
  assert.deepEqual(calibrateWords([song(0.1, true), song(0.2, true), song(0.3, true), song(0.7, false), song(0.8, false)]), { songs: 5, understood: 3, limit: 0.5, right: 5 });
  // One song is on the wrong side whatever the limit.
  const { limit, right } = calibrateWords([song(0.1, true), song(0.2, true), song(0.25, false), song(0.3, true), song(0.6, false), song(0.9, false)]);
  assert.deepEqual([limit, right], [0.45, 5]);
  assert.equal(calibrateWords([song(0.1, true), song(0.9, true)]).limit, null, 'nothing was misunderstood: there is no limit to find');
  assert.equal(calibrateWords([song(0.1, false), song(0.9, true)]).limit, null, 'the measure says the contrary of the ear');
  assert.equal(calibrateWords([song(undefined, true), song(0.9, false)]).songs, 1);
});
test('two models are compared on the same briefs only', () => {
  const tracks = ['a', 'b'].flatMap((setup) => Array.from({ length: 8 }, (_, i) => ({ id: `${setup}${i}`, setup, label: setup, brief: `x${i}`, tempo: i < 4 }))).concat({ id: 'c', setup: 'a', label: 'a', brief: 'alone', failed: 'no sound' });
  const answers = Object.fromEntries(tracks.map((t) => [t.id, { verdict: t.setup === 'a' && !t.failed ? 'keep' : 'redo' }]));
  assert.deepEqual(compareEars(tracks, answers, 'a', 'b'), { briefs: 8, onlyA: 8, onlyB: 0, chance: 2 / 256 });
  assert.equal(compareEars(tracks, {}, 'a', 'b').chance, 1);
  const [a] = earReport(tracks, answers);
  assert.deepEqual([a.tracks, a.failed, a.keep, a.tempo], [9, 1, 8, { yes: 4, of: 8 }], 'a track that could not be made counts against its model');
});

// Two generators, one of which cannot make one of the briefs.
const CALLS = join(home, 'calls'); writeFileSync(CALLS, '');
const SING = join(home, 'sing.sh');
writeFileSync(SING, `echo "$1" >> ${CALLS}\ncase "$1$3" in broken*Snow*|broken*felt*) echo no; exit 3;; esac\nffmpeg -v error -y -f lavfi -i "sine=frequency=$4:duration=$5,tremolo=f=2:d=0.4" -ar 8000 "$2"\n`);
const model = (name, hz) => ({ kind: 'music', model: `secret-${name}`, file: 'wav', license: 'MIT', run: `/bin/sh ${SING} ${name} {out} {prompt} ${hz} {seconds}` });
writeFileSync(MACHINE_FILE, JSON.stringify({ models: { alpha: model('alpha', 300), broken: model('broken', 400), ear: { kind: 'transcript', file: 'txt', run: 'echo le dernier tram a quitté la place > {out}; : {audio}' } }, use: { music: 'alpha', transcript: 'ear' } }));
const calls = () => readFileSync(CALLS, 'utf8').split('\n').filter(Boolean).length;
const said = async (work) => { const kept = console.log; const lines = []; console.log = (...a) => lines.push(a.join(' ')); try { await work(); } finally { console.log = kept; } return lines.join('\n'); };
const ask = (url, { method = 'GET', body, headers = {} } = {}) => new Promise((done, fail) => {
  const q = request(url, { method, headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...headers } }, (r) => { const parts = []; r.on('data', (d) => parts.push(d)); r.on('end', () => done({ status: r.statusCode, headers: r.headers, bytes: Buffer.concat(parts) })); });
  q.on('error', fail); q.end(body && JSON.stringify(body));
});

test('the tracks are made once, judged without a name, then compared', { skip, timeout: 300_000 }, async () => {
  const briefs = [BRIEFS[0], BRIEFS[5], BRIEFS[10]].map((b) => ({ ...b, seconds: 10 }));
  await assert.rejects(benchMusic(['listen']), /no track yet: peer bench music run/);
  await benchMusic(['run'], { briefs }); assert.equal(calls(), 3);
  await benchMusic(['run'], { briefs }); assert.equal(calls(), 3, 'what is made is not made again');
  await assert.rejects(benchMusic(['run'], { model: 'ear', briefs }), /"ear" is not a music model/);
  setValue('models.broken.options', '[]');
  await benchMusic(['run'], { model: 'broken', briefs });
  assert.match(await said(() => benchMusic([])), /0 of 5 tracks judged[\s\S]*names stay hidden/);

  const done = []; const { url, server } = await listenServer({ over: () => done.push(1) });
  try {
    const page = await ask(url); const text = page.bytes.toString();
    assert.equal(page.status, 200); assert.match(page.headers['content-security-policy'], /default-src 'none'/);
    const shown = [text];
    assert.equal((await ask(new URL('/', url))).status, 404, 'without its secret address, nothing answers');
    assert.equal((await ask(url, { headers: { host: 'evil.example' } })).status, 403);
    for (let i = 0; i < 5; i += 1) {
      const next = JSON.parse((await ask(`${url}next`)).bytes); shown.push(JSON.stringify(next));
      const sound = await ask(`${url}sound/${next.id}`, { headers: { range: 'bytes=0-3' } });
      assert.deepEqual([sound.status, sound.bytes.toString(), sound.headers['content-type']], [206, 'fLaC', 'audio/flac']);
      assert.equal((await ask(`${url}answer`, { method: 'POST', body: { id: next.id, verdict: 'superb' } })).status, 400);
      if (next.sung) assert.equal((await ask(`${url}answer`, { method: 'POST', body: { id: next.id, verdict: 'keep' } })).status, 400, 'a song needs both answers');
      assert.equal((await ask(`${url}answer`, { method: 'POST', body: { id: next.id, verdict: i % 2 ? 'redo' : 'keep', ...(next.sung ? { understood: next.language === 'fr' } : {}) } })).status, 200);
    }
    assert.ok(!/secret-|alpha|broken/.test(shown.join('')), 'nothing on the page tells which model made it');
    assert.equal(JSON.parse((await ask(`${url}next`)).bytes).left, 0); assert.equal(done.length, 1);
    assert.equal((await ask(`${url}sound/..%2f..%2fpeer.yaml`)).status, 404);
  } finally { server.close(); server.closeAllConnections(); }

  const report = await said(() => benchMusic(['report']));
  assert.match(report, /alpha \(secret-alpha\)/); assert.match(report, /not made +1/); assert.match(report, /\| le dernier tram|\| fr-1 \| \d+ % \| yes \|/); assert.match(report, /kept only from/);
  assert.ok(existsSync(join(home, 'bench-music', 'answers.json')));
  assert.ok(readdirSync(join(home, 'bench-music')).length > 1);
  rmSync(home, { recursive: true, force: true });
});
