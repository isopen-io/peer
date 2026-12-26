import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';

const home = mkdtempSync(join(tmpdir(), 'peer-measures-'));
process.env.PEER_HOME = home;

// Two models behind one address: `good` calls its tool as asked, `clumsy` cuts its arguments.
const server = createServer((q, r) => {
  let body = ''; q.on('data', (d) => { body += d; });
  q.on('end', () => {
    const { model, stream, tools, messages } = JSON.parse(body);
    if (stream) {
      r.writeHead(200, { 'content-type': 'text/event-stream' });
      r.write('data: {"choices":[{"delta":{"content":"é"}}]}\n\ndata: {"choices":[{"del');
      setTimeout(() => { r.write('ta":{"content":"b"}}]}\n\n'); r.end(`data: {"choices":[]${model === 'clumsy' ? '' : ',"usage":{"completion_tokens":101}'}}\n\ndata: [DONE]\n\n`); }, 200);
      return;
    }
    const [, path, from, lines] = messages[0].content.match(/the file (.*), from line (\d+), for (\d+) line/) ?? [];
    const args = JSON.stringify({ path, from: Number(from), lines: Number(lines) });
    r.writeHead(200, { 'content-type': 'application/json' });
    r.end(JSON.stringify({ choices: [{ message: tools ? { tool_calls: [{ function: { name: 'read_file', arguments: model === 'clumsy' ? args.slice(0, -1) : args } }] } : { content: 'ok' } }] }));
  });
}).listen(0, '127.0.0.1');
await new Promise((done) => { server.on('listening', done); });
after(() => server.close());
const url = `http://127.0.0.1:${server.address().port}`;

writeFileSync(join(home, 'peer.yaml'), `
models:
  good: { kind: text, model: good, url: "${url}" }
  clumsy: { kind: text, model: clumsy, url: "${url}" }
  tone: { kind: sound, file: wav, license: MIT, run: "ffmpeg -v error -f lavfi -i sine=440:duration={seconds} {out}" }
  mute: { kind: sound, file: wav, run: "ffmpeg -v error -f lavfi -i anullsrc=r=44100:cl=mono -t {seconds} {out}" }
  absent: { kind: voice, file: wav, run: "no-such-program {prompt}", install: "brew install it" }
  solid: { kind: 3d, file: glb, run: "cp {image} ${home}/box.png; cp ${home}/object {out}" }
  cut: { kind: stems, file: wav, run: "cp {audio} {out}" }
use: { text: good, sound: tone, voice: absent }
`);
const { checkText, machine } = await import('../src/config.mjs');
const { lastMeasure, sayMeasure, testModels, usedMemory } = await import('../src/measures.mjs');
const ffmpeg = spawnSync('ffmpeg', ['-version']).status === 0;
const last = (name) => lastMeasure(machine(), name);

test('a text model gives its speed, and must call a tool exactly as asked', async () => {
  await testModels('good');
  const m = last('good');
  assert.deepEqual([m.works, m.tools], [true, '5/5']);
  assert.ok(m.speed > 100 && m.speed < 700, `100 tokens in about 0.2 s, measured ${m.speed}`);
  await assert.rejects(testModels('clumsy'), /1 of 1 do not work here: clumsy/);
  assert.equal(last('clumsy').tools, '0/5');
  assert.equal(last('clumsy').speed, undefined, 'a server that counts nothing gives no speed');
});
test('a generator that works, one that lies and one that is missing give three results', { skip: !ffmpeg && 'needs ffmpeg' }, async () => {
  await testModels('tone');
  assert.equal(last('tone').works, true);
  assert.ok(existsSync(last('tone').sample));
  assert.match(sayMeasure(last('tone')), /^works here \(\d{4}-\d\d-\d\d\) · 3 s of sound in [\d.]+ s/);
  await assert.rejects(testModels('mute'), /mute/);
  assert.match(sayMeasure(last('mute')), /does not work here .*sound/);
  await assert.rejects(testModels('absent'), /absent/);
  assert.match(last('absent').why, /brew install it/);
  assert.match(sayMeasure(last('absent')), /not installed/);
});
test('a 3D model gets a picture that Peer draws, and its object is only read', { skip: !ffmpeg && 'needs ffmpeg' }, async () => {
  const head = Buffer.alloc(20); head.write('glTF'); [2, 36, 16].forEach((x, i) => head.writeUInt32LE(x, 4 + i * 4)); head.write('JSON', 16);
  writeFileSync(join(home, 'object'), Buffer.concat([head, Buffer.from('{"meshes":[{}]} ')]));
  await testModels('solid'); assert.match(sayMeasure(last('solid')), /^works here .* one object from a picture in/);
  assert.equal(readFileSync(join(home, 'box.png')).subarray(1, 4).toString(), 'PNG'); assert.match(last('solid').sample, /solid\.glb$/);
  writeFileSync(join(home, 'object'), 'not an object'); await assert.rejects(testModels('solid')); assert.equal(last('solid').works, false);
});
test('one that fails does not stop the others', { skip: !ffmpeg && 'needs ffmpeg' }, async () => {
  const before = readFileSync(join(home, 'measures.jsonl'), 'utf8').split('\n').length;
  // The defaults for images, video and music are not installed here.
  await assert.rejects(testModels('all'), /4 of 6 do not work here/);
  assert.equal(readFileSync(join(home, 'measures.jsonl'), 'utf8').split('\n').length, before + 6);
});
test('a measure is only shown for this machine and this description of the model', () => {
  const m = machine();
  assert.ok(lastMeasure(m, 'good'));
  assert.ok(lastMeasure({ ...m, models: { ...m.models, good: { ...m.models.good, license: 'MIT' } } }, 'good'));
  assert.equal(lastMeasure({ ...m, models: { ...m.models, good: { ...m.models.good, context: 1000 } } }, 'good'), undefined);
  assert.equal(lastMeasure(m, 'good', { chip: 'another', memory: 8 }), undefined);
  assert.equal(sayMeasure(undefined), 'never run here');
});
test('a kind without a test, or an unknown name, is said', async () => {
  await assert.rejects(testModels('cut'), /no test for stems yet/);
  await assert.rejects(testModels('nope'), /unknown model "nope"/);
});
test('memory is read on a Mac and on Linux, and never guessed', () => {
  const mac = 'Mach Virtual Memory Statistics: (page size of 16384 bytes)\nPages free: 10.\nPages wired down:                 100.\nAnonymous pages:                  200.\nPages occupied by compressor:      50.\n';
  assert.equal(usedMemory(mac), 350 * 16384);
  assert.equal(usedMemory('MemTotal:       1000 kB\nMemFree: 1 kB\nMemAvailable:    400 kB\n'), 600 * 1024);
  assert.equal(usedMemory('nothing'), null);
});
test('an Android target can be described, and needs a way to open the application', () => {
  const file = (more) => `acceptance: { server: s, servers: { s: { url: "http://a" } }, targets: { app: { driver: android, when: ["a/**"], ${more} } } }`;
  assert.equal(checkText('project', file('package: com.example.app')).acceptance.targets.app.driver, 'android');
  assert.throws(() => checkText('project', file('activity: .Main')), /targets\.app\.start: missing, or give "package"/);
  assert.throws(() => checkText('project', file('package: a').replace('android', 'browser')), /targets\.app\.start: missing/);
});
