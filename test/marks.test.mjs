import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const home = mkdtempSync(join(tmpdir(), 'peer-marks-'));
process.env.PEER_HOME = home;
const { MACHINE_FILE, setValue } = await import('../src/config.mjs');
const { make } = await import('../src/make.mjs');
const { checkMarks, putMarks, readAnswer, readMarks, signingKey, testMarks } = await import('../src/marks.mjs');
const { isMarked, markPicture, MARK } = await import('../src/media.mjs');
const { approve, produce } = await import('../src/studio.mjs');
const skip = ['ffmpeg', 'ffprobe'].every((p) => spawnSync(p, ['-version']).status === 0) ? false : 'ffmpeg is not installed here: brew install ffmpeg';
const ff = (...a) => { const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...a], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); };

// A watermark that really survives: a faint tone at 13 kHz in a sound, a blue corner in a picture. The signer writes down the hash of what it signed.
const SIGNED = join(home, 'signed'); writeFileSync(SIGNED, '');
const PROGRAM = join(home, 'program.mjs');
writeFileSync(PROGRAM, `import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, copyFileSync, readFileSync } from 'node:fs';
const [what, file, out] = process.argv.slice(2);
const ff = (...a) => { const r = spawnSync('ffmpeg', ['-hide_banner', '-y', ...a]); if (r.status !== 0) { console.error(String(r.stderr)); process.exit(1); } return r; };
const hash = (f) => createHash('sha256').update(readFileSync(f)).digest('hex');
if (what === 'put-sound') ff('-i', file, '-f', 'lavfi', '-i', 'sine=frequency=13000:sample_rate=48000', '-filter_complex', '[1:a]volume=-22dB[t];[0:a][t]amix=inputs=2:normalize=0:duration=first', '-c:a', 'pcm_s24le', out);
if (what === 'find-sound') { const m = String(ff('-i', file, '-af', 'highpass=f=12500,highpass=f=12500,lowpass=f=13500,volumedetect', '-f', 'null', '-').stderr).match(/mean_volume: (\\S+)/); console.log('peer-mark: ' + (Number(m[1]) > -52 ? 'found' : 'absent')); }
if (what === 'put-picture') ff('-i', file, '-vf', 'drawbox=w=16:h=16:color=blue:t=fill', '-frames:v', '1', out);
if (what === 'find-picture') { const [r, g, b] = ff('-i', file, '-vf', 'crop=8:8:4:4,scale=1:1', '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-').stdout; console.log('peer-mark: ' + (b > 200 && r < 60 && g < 60 ? 'found' : 'absent')); }
if (what === 'sign') { copyFileSync(file, out); appendFileSync(${JSON.stringify(SIGNED)}, hash(out) + '\\n'); }
if (what === 'verify') { if (readFileSync(${JSON.stringify(SIGNED)}, 'utf8').includes(hash(file))) console.log('valid'); else { console.log('no claim'); process.exit(1); } }
if (what === 'deaf') console.log('something else');
if (what === 'crash') { console.log('peer-mark: found'); process.exit(4); }
if (what === 'nothing') copyFileSync(file, out);
`);
const cmd = (what) => `${process.execPath} ${PROGRAM} ${what}`;
const answers = { found: '/^peer-mark: found$/m', absent: '/^peer-mark: absent$/m' };
const drawn = (kind, file, how) => ({ kind, file, license: 'MIT', run: `ffmpeg -v error -y -f lavfi -i ${how} {out}` });
writeFileSync(MACHINE_FILE, JSON.stringify({
  models: {
    tone: { kind: 'mark', layer: 'watermark', takes: ['wav'], run: `${cmd('put-sound')} {file} {out}`, find: `${cmd('find-sound')} {file}`, answers },
    corner: { kind: 'mark', layer: 'watermark', takes: ['png'], run: `${cmd('put-picture')} {file} {out}`, find: `${cmd('find-picture')} {file}`, answers },
    signer: { kind: 'mark', layer: 'signature', takes: ['png', 'flac', 'mp4', 'wav'], run: `${cmd('sign')} {file} {out}`, find: `${cmd('verify')} {file}`, answers: { found: '/^valid$/m', absent: '/^no claim$/m' } },
    gone: { kind: 'mark', layer: 'watermark', takes: ['wav'], run: 'no-such-program {file} {out}', find: 'no-such-program {file}', answers, install: 'brew install it' },
    lazy: { kind: 'mark', layer: 'watermark', takes: ['wav'], run: `${cmd('nothing')} {file} {out}`, find: `${cmd('find-sound')} {file}`, answers },
    draw: drawn('image', 'png', 'testsrc=size=128x128 -frames:v 1'), sketch: drawn('image', 'jpg', 'testsrc=size=128x128 -frames:v 1'),
    hum: drawn('music', 'wav', 'sine=frequency=300:duration=10,tremolo=f=2:d=0.4'), move: drawn('video', 'mp4', 'testsrc=size=128x128:rate=24:duration=2 -pix_fmt yuv420p'),
  },
  use: { image: 'draw', music: 'hum', video: 'move', mark: ['signer', 'tone', 'corner'] },
}));
const states = (layers) => Object.fromEntries(layers.map((l) => [l.name, l.state]));

test('peer make puts every layer and says so beside the file', { skip, timeout: 60_000 }, async () => {
  for (const [kind, ext, model, expected] of [['image', 'png', undefined, ['signer', 'corner']], ['image', 'jpg', 'sketch', ['corner']], ['music', 'wav', undefined, ['signer', 'tone']], ['video', 'mp4', undefined, ['signer']]]) {
    const out = join(home, `made ${kind}.${ext}`);
    await make(kind, 'x', { out, name: model });
    const seen = states(await readMarks(out));
    assert.equal(seen['IPTC term'], 'found', kind);
    for (const name of expected) assert.equal(seen[name], 'found', `${kind} ${name}`);
    const beside = JSON.parse(readFileSync(`${out}.json`, 'utf8'));
    assert.deepEqual([beside.ai_generated, beside.marks.filter((l) => l.state === 'found').map((l) => l.name ?? l.layer).sort()], [true, ['metadata', ...expected].sort()]);
  }
  assert.deepEqual(readdirSync(home).filter((f) => f.startsWith('.')), [], 'nothing is left beside the files');
});

test('without ffmpeg, a picture still says that a model made it', { skip, timeout: 60_000 }, async () => {
  const settings = readFileSync(MACHINE_FILE, 'utf8'); const path = process.env.PATH; const bare = join(home, 'bare'); mkdirSync(bare);
  const picture = join(home, 'plain.png'); ff('-f', 'lavfi', '-i', 'testsrc=size=64x64', '-frames:v', '1', picture);
  writeFileSync(MACHINE_FILE, JSON.stringify({ models: { copy: { kind: 'image', file: 'png', run: `/bin/cp ${picture} {out}` } } }));
  process.env.PATH = bare;
  try { await make('image', 'x', { out: join(home, 'bare.png'), name: 'copy' }); } finally { process.env.PATH = path; writeFileSync(MACHINE_FILE, settings); }
  assert.ok(isMarked(join(home, 'bare.png'))); assert.deepEqual(JSON.parse(readFileSync(join(home, 'bare.png.json'), 'utf8')).marks, [{ layer: 'metadata', state: 'found' }]);
});
test('after one compression the watermark is there, the signature is not, and other files hold none', { skip, timeout: 60_000 }, async () => {
  const made = join(home, 'made music.wav'); const small = join(home, 'small.mp3');
  ff('-i', made, '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', '128k', small);
  const seen = states(await readMarks(small));
  assert.deepEqual([seen['IPTC term'], seen.tone, seen.signer], ['absent', 'found', 'not checked']);
  const other = join(home, 'other %d.wav'); ff('-f', 'lavfi', '-i', 'sine=duration=3', other);
  assert.deepEqual(states(await readMarks(other)), { 'IPTC term': 'absent', signer: 'absent', tone: 'absent' });
  const picture = join(home, 'photo.png'); ff('-f', 'lavfi', '-i', 'testsrc=size=200x100', '-frames:v', '1', picture);
  const before = readFileSync(other);
  assert.deepEqual(await testMarks([other, picture]), { 'tone, sound': { files: 1, kept: 1, wrong: 0 }, 'corner, picture': { files: 1, kept: 1, wrong: 0 } });
  assert.ok(before.equals(readFileSync(other)), 'the files of the person are only read');
});

test('a finished track carries its layers, and only claims what is found again', { skip, timeout: 60_000 }, async () => {
  const folder = join(home, 'track'); mkdirSync(folder);
  const track = join(folder, 'track.flac'); const report = () => readFileSync(join(folder, 'report.md'), 'utf8');
  writeFileSync(join(folder, 'production.yaml'), JSON.stringify({ kind: 'music', title: 'T', language: 'fr', brief: 'b', seconds: 10, seeds: [1] }));
  approve(folder); await produce(folder);
  const seen = states(await readMarks(track));
  assert.deepEqual([seen['IPTC term'], seen.tone, seen.signer], ['found', 'found', 'found']);
  assert.match(report(), /\| watermark, tone, sound \| passed \|/); assert.match(report(), /\| signature, signer \| passed \|/);
  const first = readFileSync(track); await produce(folder); assert.ok(first.equals(readFileSync(track)), 'nothing is marked twice');
  // Another choice of marks makes the file again, from the same take.
  setValue('use.mark', '[lazy]'); await produce(folder);
  assert.match(report(), /\| watermark, lazy, sound \| note \| not in this file: no watermark/);
  setValue('use.mark', '[gone]');
  await assert.rejects(produce(folder), /gone is chosen and its program is missing\.\nInstall it: brew install it/);
  assert.ok(existsSync(track));
});

test('a program that is missing, fails or answers otherwise is never read as a layer', { skip, timeout: 60_000 }, async () => {
  const file = join(home, 'other %d.wav');
  setValue('use.mark', '[gone]');
  assert.match((await readMarks(file)).find((l) => l.name === 'gone').detail, /its program is missing\.\nInstall it: brew install it/);
  await assert.rejects(putMarks(file), /gone did not mark the file \(code 127\)/);
  await assert.rejects(testMarks([file]), /its program is missing/);
  for (const what of ['deaf', 'crash']) { setValue('models.lazy.find', `${cmd(what)} {file}`); setValue('use.mark', '[lazy]'); assert.equal(states(await readMarks(file)).lazy, 'not checked', what); }
  const model = { layer: 'signature', answers: { found: '/Valid/', absent: '/none/', broken: '/Invalid/' } };
  assert.deepEqual(['Valid', 'Invalid', 'none', '', '\u001b[2J'].map((output) => readAnswer(model, { code: 0, output }).state), ['found', 'broken', 'absent', 'not checked', 'not checked']);
  assert.ok(!readAnswer(model, { code: 0, output: '\u001b[2J' }).detail.includes('\u001b'));
  await assert.rejects(checkMarks(join(home, 'none.wav')), /no file/);
  const words = join(home, 'words.wav'); writeFileSync(words, 'hello'); await assert.rejects(checkMarks(words), /neither a picture, a sound nor a video/);
});

test('a signature does not pass for the metadata', { skip }, () => {
  const png = join(home, 'photo.png'); const bytes = readFileSync(png);
  const chunk = (type, text) => { const b = Buffer.alloc(12 + text.length); b.writeUInt32BE(text.length); b.write(type + text, 4, 'latin1'); return Buffer.concat([bytes.subarray(0, 33), b, bytes.subarray(33)]); };
  const at = join(home, 'chunk.png');
  for (const [type, said] of [['caBX', false], ['tEXt', true]]) { writeFileSync(at, chunk(type, MARK)); assert.equal(isMarked(at), said, type); }
  writeFileSync(at, markPicture(bytes)); assert.ok(isMarked(at)); assert.ok(!isMarked(png));
});

test('the key of this machine is made once, by openssl, and only its owner reads it', () => {
  const first = signingKey(); const key = readFileSync(first.signing_key, 'utf8');
  assert.match(key, /^-----BEGIN PRIVATE KEY-----/); assert.equal(statSync(first.signing_key).mode & 0o777, 0o600);
  signingKey(); assert.equal(readFileSync(first.signing_key, 'utf8'), key);
  assert.deepEqual(readdirSync(join(home, 'signing')).sort(), ['certificate.pem', 'key.pem'], 'the key that signed it is thrown away');
  const said = spawnSync('openssl', ['x509', '-in', first.signing_certificate, '-noout', '-subject', '-ext', 'extendedKeyUsage,basicConstraints'], { encoding: 'utf8' }).stdout;
  assert.match(said, /a key no authority knows/); assert.match(said, /CA:FALSE/); assert.match(said, /E-mail Protection/);
  rmSync(join(home, 'signing'), { recursive: true });
});
