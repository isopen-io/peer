import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';

const home = mkdtempSync(join(tmpdir(), 'peer-studio-'));
process.env.PEER_HOME = home;
const { MACHINE_FILE, Stop, setValue, removeValue } = await import('../src/config.mjs');
const { commandFor } = await import('../src/make.mjs');
const { editFilm, mark, masterTrack, measure, mixGraph } = await import('../src/media.mjs');
const { approve, newProduction, planRequest, produce, progress } = await import('../src/studio.mjs');
const { judge, refusals } = await import('../src/studio-rules.mjs');
const skip = ['ffmpeg', 'ffprobe'].every((p) => spawnSync(p, ['-version']).status === 0) ? false : 'ffmpeg is not installed here: brew install ffmpeg';

// A generator that draws and hums with ffmpeg, and writes down each call.
const CALLS = join(home, 'calls'); writeFileSync(CALLS, '');
const FAKE = join(home, 'fake.mjs');
writeFileSync(FAKE, `import { spawnSync } from 'node:child_process';
import { appendFileSync, copyFileSync, existsSync, rmSync, writeFileSync } from 'node:fs';
const [kind, out, seed, prompt, ...rest] = process.argv.slice(2);
const o = Object.fromEntries(rest.map((x) => [x.slice(0, x.indexOf('=')), x.slice(x.indexOf('=') + 1)]));
appendFileSync(${JSON.stringify(CALLS)}, JSON.stringify({ kind, seed, prompt, ...o }) + '\\n');
if (prompt.includes('CRASH') && existsSync(${JSON.stringify(join(home, 'crash'))})) process.exit(3);
if (prompt.includes('SLOW') && existsSync(${JSON.stringify(join(home, 'slow'))})) await new Promise((r) => setTimeout(r, 60_000));
const ff = (...a) => { const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...a, out]); if (r.status !== 0) { console.error(String(r.stderr)); process.exit(1); } };
const s = Number(o.seconds ?? 1); const hum = 200 + (Number(seed) % 7) * 60; const silent = prompt.includes('ALWAYS') || (prompt.includes('SILENT') && Number(seed) < 1000) || existsSync(${JSON.stringify(join(home, 'mute'))});
if (kind === 'image') ff('-f', 'lavfi', '-i', 'testsrc=size=' + o.size + (existsSync(${JSON.stringify(join(home, 'invert'))}) ? ',negate' : ''), '-frames:v', '1');
if (kind === 'video') ff('-f', 'lavfi', '-i', (prompt.includes('STILL') ? 'color=red' : 'testsrc') + ':size='.replace(':', prompt.includes('STILL') ? ':' : '=') + o.size + ':rate=' + o.fps + ',hue=h=' + (Number(seed) % 7) * 20, '-frames:v', o.frames, '-pix_fmt', 'yuv420p');
if (kind === 'voice') ff('-f', 'lavfi', '-i', 'sine=frequency=' + (hum + 400) + ':duration=' + (prompt.includes('BRIEF') ? 0.2 : 0.9) + (silent ? ',volume=0' : ''));
if (kind === 'sound') ff('-f', 'lavfi', '-i', 'anoisesrc=color=pink:amplitude=0.2:duration=' + s);
if (kind === 'music') ff('-f', 'lavfi', '-i', 'sine=frequency=' + hum + ':duration=' + s + (silent ? ',volume=0' : ',tremolo=f=2:d=0.4'));
if (kind === 'stems') { copyFileSync(o.audio, out); copyFileSync(o.audio, out.replace('result', 'vo cals')); rmSync(out); copyFileSync(o.audio, out.replace('result', 'drums')); }
if (kind === 'transcript') writeFileSync(out, o.says ?? '');
`);
const fake = (kind, file, ...options) => ({ kind, model: 'fake', license: 'MIT', file, run: `${process.execPath} ${FAKE} ${kind} {out} {seed} {prompt}`, options });
let answers = []; const asked = [];
const text = createServer((q, r) => { let b = ''; q.on('data', (d) => { b += d; }); q.on('end', () => {
  const body = JSON.parse(b); const real = body.max_tokens === undefined;
  if (real) asked.push(body.messages);
  r.writeHead(200, { 'content-type': 'application/json' }); r.end(JSON.stringify({ choices: [{ message: { content: real ? answers.shift() ?? 'nothing' : 'ok' } }] }));
}); });
await new Promise((done) => text.listen(0, '127.0.0.1', done));
after(() => text.close());
writeFileSync(MACHINE_FILE, JSON.stringify({
  models: {
    words: { kind: 'text', model: 'fake', url: `http://127.0.0.1:${text.address().port}` },
    draw: { ...fake('image', 'png', 'size={width}x{height}'), with_image: `${process.execPath} ${FAKE} image {out} {seed} {prompt} from={image}` },
    move: { ...fake('video', 'mp4', 'size={width}x{height}', 'frames={frames}', 'fps={fps}'), with_image: `${process.execPath} ${FAKE} video {out} {seed} {prompt} image={image}` },
    speak: { ...fake('voice', 'wav', 'voice={voice}', 'language={language_name}'), voices: { Vivian: 'bright', Ryan: 'dynamic' } },
    noise: fake('sound', 'wav', 'seconds={seconds}'), song: fake('music', 'wav', 'seconds={seconds}'),
    split: { ...fake('stems', 'wav'), run: `${process.execPath} ${FAKE} stems {out} 0 x audio={audio}` },
    ear: { ...fake('transcript', 'txt'), run: `${process.execPath} ${FAKE} transcript {out} 0 x audio={audio} says='bonjour le monde'` },
  },
  use: { text: 'words', image: 'draw', video: 'move', voice: 'speak', sound: 'noise', music: 'song' },
}));
const calls = () => readFileSync(CALLS, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const during = async (work) => { const before = calls().length; await work(); return calls().slice(before); };
const place = (name, plan) => { const d = join(home, name); mkdirSync(d, { recursive: true }); writeFileSync(join(d, 'production.yaml'), JSON.stringify(plan, null, 1)); return d; };
const FILM = {
  kind: 'film', title: "L'été: $(id) 'x'", language: 'fr', format: { width: 128, height: 72, fps: 24 },
  characters: [{ name: 'Ana', look: 'red coat', voice: 'Ryan', voice_notes: 'low' }, { name: 'Narrator' }],
  shots: [
    { seconds: 1.5, image: 'a quay', motion: 'waves', characters: ['Ana'], dialogue: [{ speaker: 'Ana', line: "-- Bonjour le monde'; touch HACKED #" }] },
    { seconds: 1.5, image: 'a boat', motion: 'it leaves', sound: 'wind', dialogue: [{ speaker: 'Narrator', line: 'bonjour, le monde' }] },
    { seconds: 2, image: 'the sea', motion: 'calm' },
  ],
  music: { brief: 'slow piano', bpm: 80 },
};

test('an effort says how often each thing may be made again, and the words of the person speak over it', async () => {
  const shots = Array.from({ length: 6 }, (_, i) => ({ seconds: 5, image: `place ${i}`, motion: 'slow' }));
  const plan = async (effort, words = 'a lighthouse') => { answers = [JSON.stringify({ title: 'L', language: 'fr', shots })]; const { body } = await planRequest({ number: 'r1', kind: 'film', words, said: words, pictures: [], effort }, { over: 'Ask nothing.' }); return [/tries: (\d+)/.exec(body)[1], /judge: true/.test(body)]; };
  const all = []; for (const effort of [undefined, 'low', 'medium', 'high', 'max', 'sama']) all.push((await plan(effort))[0]); assert.deepEqual(all, ['3', '1', '3', '4', '6', '8']);
  assert.deepEqual(await plan('sama', 'a lighthouse, 2 tries at most'), ['2', false], 'nobody looks at the shots when the model does not see');
});
test('peer new keeps asking until the plan is valid, and writes no other file', async () => {
  const shots = Array.from({ length: 6 }, (_, i) => ({ seconds: 5, image: `place ${i}`, motion: 'slow' }));
  const good = { title: 'Le phare', language: 'fr', shots };
  answers = ['no idea', JSON.stringify({ ...good, use: { video: 'x' }, shots: [{ ...shots[0], picture: '../../etc/passwd' }] }), `Here:\n\`\`\`json\n${JSON.stringify(good)}\n\`\`\``];
  const folder = join(home, 'lighthouse');
  await newProduction('film', 'un phare', folder);
  assert.deepEqual(readdirSync(folder), ['production.yaml']);
  assert.match(readFileSync(join(folder, 'production.yaml'), 'utf8'), /^# Written by a model[\s\S]*kind: film\ntitle: Le phare\nidea: un phare\n/);
  assert.match(asked.at(-1).at(-1).content, /picture: unknown setting[\s\S]*use: unknown setting/);
  assert.match(asked[0][0].content, /- Ryan: dynamic/);
  await assert.rejects(newProduction('film', 'again', folder), /not an empty folder/);
  answers = ['a', 'b', 'c'];
  await assert.rejects(newProduction('music', 'x', join(home, 'none')), /no valid plan in 3 tries/);
  assert.ok(!existsSync(join(home, 'none')));
  await assert.rejects(produce(folder), /nobody approved this plan yet/);
  await assert.rejects(produce(home), /no production\.yaml/);
});

test('a film, from its approved plan to its approved file', { skip, timeout: 60_000 }, async () => {
  const folder = place('film', FILM); const film = join(folder, 'film.mp4');
  approve(folder);
  writeFileSync(join(home, 'crash'), '');
  const plan = structuredClone(FILM); plan.shots[2].motion = 'calm CRASH'; place('film', plan);
  await assert.rejects(produce(folder), /production\.yaml changed since you approved it/);
  approve(folder);
  assert.throws(() => approve(folder), /already approved, and nothing is finished/);
  // The third video stops everything; what was made before it stays.
  const first = await during(() => assert.rejects(produce(folder), /the generator failed \(code 3\)/));
  assert.deepEqual(first.map((c) => c.kind), ['voice', 'voice', 'sound', 'music', 'image', 'image', 'image', 'image', 'video', 'video', 'video']);
  rmSync(join(home, 'crash'));
  const second = await during(() => produce(folder));
  assert.deepEqual(second.map((c) => [c.kind, c.prompt.slice(0, 10)]), [['video', 'calm CRASH']]);
  assert.deepEqual(await during(() => produce(folder)), []);

  const said = first.find((c) => c.kind === 'voice');
  assert.deepEqual([said.prompt, said.voice, said.language], ["Bonjour le monde'; touch HACKED #", 'Ryan', 'french']);
  assert.ok(first.filter((c) => c.kind === 'image')[1].from.endsWith('.png'), 'the key picture starts from the reference picture');
  assert.equal(first.find((c) => c.kind === 'video').size, '128x128');
  assert.ok(!existsSync(join(folder, 'HACKED')) && !existsSync('HACKED'));

  const m = measure(film);
  assert.deepEqual([m.errors, m.video, m.subtitles, m.marked], ['', { width: 128, height: 72, fps: 24, seconds: 5 }, 1, true]);
  assert.ok(Math.abs(m.seconds - 5) < 0.1 && Math.abs(m.loudness + 14) < 1 && m.peak <= -0.5, JSON.stringify(m));
  assert.equal(readFileSync(join(folder, 'film.srt'), 'utf8').match(/-->/g).length, 2);
  const report = readFileSync(join(folder, 'report.md'), 'utf8');
  assert.equal(report.match(/words not verified/g).length, 2);
  assert.match(report, /no setting for it: voice_notes/); assert.match(report, /no setting for it: bpm/); assert.match(report, /Not approved yet/);
  assert.ok(readdirSync(join(folder, 'assets')).every((f) => f.endsWith('.json') || measure(join(folder, 'assets', f)).marked), 'every asset says it is AI-generated');

  approve(folder);
  assert.match(readFileSync(join(folder, 'report.md'), 'utf8'), /Approved by a person on/);
  assert.ok(JSON.parse(readFileSync(`${film}.json`, 'utf8')).approved);

  // One shot changes: its picture and its video, nothing else.
  plan.shots[1].image = 'a red boat'; place('film', plan);
  await assert.rejects(produce(folder), /changed since you approved it/);
  approve(folder);
  assert.deepEqual((await during(() => produce(folder))).map((c) => c.kind), ['image', 'video']);
  assert.match(readFileSync(join(folder, 'report.md'), 'utf8'), /Not approved yet/);
  // A damaged asset is made again with the seed it had.
  const lost = readdirSync(join(folder, 'assets')).find((f) => f.startsWith('sound') && f.endsWith('.wav'));
  writeFileSync(join(folder, 'assets', lost), 'x');
  assert.deepEqual((await during(() => produce(folder))).map((c) => [c.kind, c.seed]), [['sound', '1']]);
});

test('the music steps back while someone speaks, and peaks do not get crushed', { skip }, () => {
  const run = (...a) => { const r = spawnSync('ffmpeg', ['-hide_banner', '-y', ...a], { cwd: home, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return r.stderr; };
  run('-f', 'lavfi', '-i', 'sine=frequency=2000:duration=1', 'say.wav'); run('-f', 'lavfi', '-i', 'sine=frequency=200:duration=5', 'bed.wav');
  run('-i', 'say.wav', '-i', 'bed.wav', '-filter_complex', mixGraph({ total: 5, voices: [{ start: 1.5, seconds: 1, loudness: -20 }], sounds: [], music: { loudness: -20 } }), '-map', '[mix]', 'mix.wav');
  const level = (at) => Number(run('-ss', at, '-t', '0.4', '-i', 'mix.wav', '-af', 'lowpass=f=300,lowpass=f=300,volumedetect', '-f', 'null', '-').match(/mean_volume: (\S+)/)[1]);
  assert.ok(level('0.5') - level('2') > 6, `${level('0.5')} then ${level('2')}`);
  run('-f', 'lavfi', '-i', "aevalsrc='if(lt(mod(t,1),0.005),0.9*sin(6280*t),0.0005*sin(1256*t))':d=5:s=48000", 'clicks.wav');
  masterTrack({ take: join(home, 'clicks.wav'), title: 't', loudness: -14 }, home, join(home, 'clicks.flac'));
  const m = measure(join(home, 'clicks.flac'));
  assert.ok(m.peak <= -0.5 && m.loudness < -15 && m.flat < 1, JSON.stringify(m));
});

test('a shot is as long as its pictures, whatever its sound lasts', { skip }, () => {
  for (const type of ['mp4', 'webm']) {
    const clip = join(home, `short.${type}`);
    assert.equal(spawnSync('ffmpeg', ['-y', '-f', 'lavfi', '-i', 'testsrc=size=64x64:rate=24:duration=1', '-f', 'lavfi', '-i', 'sine=duration=4', '-pix_fmt', 'yuv420p', ...(type === 'webm' ? ['-c:a', 'libopus'] : []), clip]).status, 0);
    assert.match(refusals(judge('video', measure(clip), { width: 64, height: 64, fps: 24, seconds: 4 })).join(), /length: 1\.0 s for a shot of 4\.0 s/);
    const folder = mkdtempSync(join(home, 'cut-'));
    assert.throws(() => editFilm({ clips: [clip], cuts: [{ frames: 96, start: 0, seconds: 4 }], format: { width: 64, height: 64, fps: 24 }, voices: [], sounds: [], music: null, title: 't', language: 'fr', loudness: -14 }, folder, join(folder, 'out.mp4')), /shot 1: its video gives 48 pictures of the 96/);
  }
});

test('what fails is made again with another seed, then Peer stops', { skip, timeout: 60_000 }, async () => {
  const one = (more, line) => ({ ...FILM, music: undefined, shots: [{ seconds: 1.5, image: 'x', motion: 'y', dialogue: [{ speaker: 'Ana', line }], ...more }] });
  const again = place('again', one({}, 'SILENT at first')); approve(again);
  assert.deepEqual((await during(() => produce(again))).filter((c) => c.kind === 'voice').map((c) => c.seed), ['1', '1010']);
  const never = place('never', one({}, 'ALWAYS silent')); approve(never);
  for (const seeds of [['1', '1010', '2019'], ['3028', '4037', '5046']]) {
    const made = await during(() => assert.rejects(produce(never), /no take passes the checks:\n {2}- shot 1, voice of Ana, \d takes\. The last one: sound: 0\.9 s of silence in 0\.9 s/));
    assert.deepEqual(made.map((c) => c.seed), seeds);
  }
  const still = place('still', { ...one({ motion: 'STILL' }, 'oui'), limits: { tries: 1 } }); approve(still);
  await assert.rejects(produce(still), /shot 1, video, 1 takes\. The last one: moves: /);
  const long = place('long', one({ seconds: 0.5 }, 'oui')); approve(long);
  const made = await during(() => assert.rejects(produce(long), /shot 1: its voices last 0\.9 s, the shot 0\.5 s/));
  assert.deepEqual(made.map((c) => c.kind), ['voice'], 'no picture is made for a line that does not fit');
});

test('music: takes, checks, a choice, stems and the words', { skip, timeout: 60_000 }, async () => {
  const plan = { kind: 'music', title: 'Mer', language: 'fr', brief: 'SILENT piano', lyrics: '[Verse]\nBonjour, le monde !', seconds: 10, seeds: [1, 2000], limits: { tries: 1 } };
  const folder = place('music', plan); approve(folder);
  assert.deepEqual((await during(() => produce(folder))).map((c) => [c.kind, c.seed]), [['music', '1'], ['music', '2000']]);
  let report = readFileSync(join(folder, 'report.md'), 'utf8');
  assert.match(report, /words not verified/); assert.match(report, /1 of 2 takes failed/); assert.match(report, /No stems: no separator configured/);
  assert.throws(() => approve(folder, { take: '1' }), /--take: 2/);
  // A transcriber chosen later listens to what exists: no music is made again.
  setValue('use.transcript', 'ear'); setValue('use.stems', 'split');
  assert.deepEqual((await during(() => produce(folder))).map((c) => c.kind), ['transcript', 'stems']);
  report = readFileSync(join(folder, 'report.md'), 'utf8');
  assert.match(report, /\| words \| passed \| 0 % of words differ, 50 % allowed; this limit is not calibrated/); assert.match(report, /vo_cals\.wav/);
  const wrong = place('wrong', { ...plan, brief: 'piano', lyrics: 'tout autre chose ici', seeds: [5] }); approve(wrong);
  await assert.rejects(produce(wrong), /words: 100 % of words differ/);
  removeValue('use.transcript'); removeValue('use.stems');

  const two = place('two', { ...plan, brief: 'piano', lyrics: undefined, seeds: [1, 2], bpm: 120, key: 'C major' }); approve(two);
  await produce(two);
  assert.match(readFileSync(join(two, 'report.md'), 'utf8'), /\| tempo \| note \| .* for 120 asked.*\|\n\| key \| note \| .* for C major asked/);
  const track = join(two, 'track.flac'); const before = readFileSync(track); const m = measure(track);
  assert.ok(Math.abs(m.loudness + 14) < 1 && m.peak <= -0.5 && m.marked && Math.abs(m.seconds - 10) < 0.1, JSON.stringify(m));
  const state = JSON.parse(readFileSync(join(two, 'state.json'), 'utf8')).finished;
  approve(two, { take: String(3 - state.take) });
  assert.throws(() => approve(two, { take: '9' }), /--take: 1, 2/);
  assert.deepEqual(await during(() => produce(two)), []);
  assert.ok(!before.equals(readFileSync(track)));
  approve(two);
  writeFileSync(track, 'x');
  assert.throws(() => approve(two), /not the file Peer finished/);
});

test('a model that is not chosen is said before anything is made', { skip }, async () => {
  removeValue('use.sound'); setValue('models.noise.kind', 'voice'); setValue('use.sound', 'stable-audio');
  const folder = place('early', { ...FILM, use: { sound: 'song' } }); approve(folder);
  assert.deepEqual(await during(() => assert.rejects(produce(folder), /use\.sound: "song" is not a sound model \(known: stable-audio\)/)), []);
});

test('a folder cannot lead Peer elsewhere', { skip, timeout: 30_000 }, async () => {
  const with_ = (picture) => place('links', { ...FILM, characters: [{ ...FILM.characters[0], picture }, FILM.characters[1]] });
  for (const name of ['../x.png', '/etc/passwd', 'a/../../x.png', './x.png']) assert.throws(() => approve(with_(name)), /characters\[0\]\.picture: .* must be a file of this folder/, name);
  const folder = with_('out/a.png'); symlinkSync(tmpdir(), join(folder, 'out'));
  assert.throws(() => approve(folder), /is a link/);
  writeFileSync(join(with_('a.png'), 'a.png'), 'no picture');
  assert.throws(() => approve(folder), /not a png, jpg or webp/);
  const assets = place('assets', { kind: 'music', title: 't', language: 'fr', brief: 'b', seconds: 10 }); approve(assets); symlinkSync(home, join(assets, 'assets'));
  await assert.rejects(produce(assets), /assets is a link/);
  writeFileSync(join(assets, 'elsewhere'), ''); rmSync(join(assets, 'production.yaml')); symlinkSync(join(assets, 'elsewhere'), join(assets, 'production.yaml'));
  assert.throws(() => approve(assets), /production\.yaml is a link/);
});

// ffmpeg as a terminal leaves it after Ctrl-C: the real one gets the signal and ends in its own way.
const interrupted = async (pattern, signal, work) => {
  const bin = join(home, 'bin'); mkdirSync(bin, { recursive: true }); const before = process.env.PATH;
  for (const p of ['ffmpeg', 'ffprobe']) {
    const real = spawnSync('/bin/sh', ['-c', `command -v ${p}`], { encoding: 'utf8' }).stdout.trim();
    writeFileSync(join(bin, p), `#!/bin/sh\ncase "${p} $*" in *${pattern}*) ;; *) exec ${real} "$@";; esac\n${p === 'ffmpeg' ? `${real} -re "$@" & p=$!; sleep 0.4; kill -${signal} $p; wait $p` : `kill -${signal} $$`}\n`, { mode: 0o755 });
  }
  process.env.PATH = `${bin}:${before}`;
  try { return await work(); } finally { process.env.PATH = before; }
};
test('a stopped ffmpeg says nothing of the file, and nothing made is lost', { skip, timeout: 60_000 }, async () => {
  const folder = place('stopped', { kind: 'music', title: 't', language: 'fr', brief: 'b', seconds: 10, seeds: [1] }); approve(folder);
  const made = [];
  for (const [pattern, signal] of [['-xerror*assets/music', 'INT'], ['-xerror*assets/music', 'TERM'], ['ffprobe*assets/music', 'KILL'], ['-xerror*assets/edit', 'INT']]) {
    made.push(...await during(() => interrupted(pattern, signal, () => assert.rejects(produce(folder), /was stopped before its end/, pattern))));
    assert.ok(!existsSync(join(folder, 'track.flac')));
    assert.ok(!readFileSync(join(folder, 'state.json'), 'utf8').includes('"errors": "f'));
  }
  made.push(...await during(() => produce(folder)));
  assert.equal(made.length, 1, 'the asset made before the interruption is kept');
  // A refusal kept from before is measured again, not believed.
  const file = join(folder, 'state.json'); const state = JSON.parse(readFileSync(file, 'utf8'));
  Object.values(state.edits)[0].files[0].measures.errors = 'ffmpeg ended with code 255'; writeFileSync(file, JSON.stringify(state));
  assert.deepEqual(await during(() => produce(folder)), []);
});
test('a stopped marking leaves the asset as it was', { skip }, async () => {
  const file = join(home, 'long.wav'); spawnSync('ffmpeg', ['-y', '-f', 'lavfi', '-i', 'sine=duration=30', file]);
  const before = readFileSync(file);
  await interrupted('trainedAlgorithmicMedia', 'INT', async () => assert.throws(() => mark(file), /was stopped before its end/));
  assert.ok(before.equals(readFileSync(file)) && !existsSync(`${file}.marked.wav`));
});

test('a file Peer did not write is moved aside, never lost', { skip, timeout: 60_000 }, async () => {
  const folder = place('mine', { ...FILM, characters: [], music: undefined, shots: [{ seconds: 0.5, image: 'x', motion: 'y' }] }); const at = (f) => join(folder, f);
  for (const f of ['film.mp4', 'film.srt', 'report.md', 'film.mp4.json', 'film.mp4.new', 'film.yours.mp4']) writeFileSync(at(f), `my own ${f}`);
  approve(folder); await produce(folder);
  assert.ok(measure(at('film.mp4')).video);
  for (const [f, now] of [['film.mp4', 'film.yours-2.mp4'], ['film.yours.mp4', 'film.yours.mp4'], ['report.md', 'report.yours.md'], ['film.mp4.json', 'film.mp4.yours.json'], ['film.srt', 'film.srt'], ['film.mp4.new', 'film.mp4.new']]) assert.equal(readFileSync(at(now), 'utf8'), `my own ${f}`);
  const names = readdirSync(folder);
  approve(folder); await produce(folder);
  assert.deepEqual(readdirSync(folder), names, 'what Peer wrote is replaced in place');
  writeFileSync(at('report.md'), 'my notes'); writeFileSync(at('film.mp4'), 'cut by me');
  await produce(folder);
  assert.equal(readFileSync(at('report.yours-2.md'), 'utf8'), 'my notes'); assert.equal(readFileSync(at('film.yours-3.mp4'), 'utf8'), 'cut by me');
  // The subtitles Peer wrote go away with the dialogue.
  const talk = (dialogue) => place('talk', { ...FILM, music: undefined, shots: [{ seconds: 1.5, image: 'x', motion: 'y', dialogue }] });
  const said = talk([{ speaker: 'Ana', line: 'oui' }]); approve(said); await produce(said); assert.ok(existsSync(join(said, 'film.srt')));
  talk([]); approve(said); await produce(said); assert.ok(!existsSync(join(said, 'film.srt')));
});

test('the approved take stays when the ranking changes', { skip, timeout: 60_000 }, async () => {
  const folder = place('kept', { kind: 'music', title: 't', language: 'fr', brief: 'b', seconds: 10, seeds: [1, 2] }); const file = (f) => join(folder, f);
  const read = (f) => JSON.parse(readFileSync(file(f), 'utf8'));
  // The other take becomes the better one, as a new model of transcription could make it.
  const spoil = (n) => { const s = read('state.json'); Object.values(s.takes)[n - 1][0].files[0].measures.silence = [{ start: 0, seconds: 2 }]; Object.values(s.takes)[2 - n][0].files[0].measures.silence = []; writeFileSync(file('state.json'), JSON.stringify(s)); };
  approve(folder); await produce(folder);
  const { take, sha256 } = read('state.json').finished;
  approve(folder); assert.equal(read('approvals.json').take, take);
  spoil(take); await produce(folder);
  assert.deepEqual([read('state.json').finished.take, read('state.json').finished.sha256], [take, sha256]);
  assert.match(readFileSync(file('report.md'), 'utf8'), /Approved by a person on/);
  // An explicit choice counts too, even of the take already there.
  writeFileSync(file('approvals.json'), JSON.stringify({ plan: read('approvals.json').plan, final: read('approvals.json').final }));
  approve(folder, { take: String(take) }); assert.equal(read('approvals.json').take, take);
  // A chosen take that no longer passes is said, not replaced.
  const s = read('state.json'); Object.values(s.takes)[take - 1].forEach((t) => { t.files[0].measures.loudness = null; }); writeFileSync(file('state.json'), JSON.stringify(s));
  const plan = JSON.parse(readFileSync(file('production.yaml'), 'utf8')); assert.equal(plan.seeds.length, 2);
  writeFileSync(join(home, 'mute'), String(take));
  await assert.rejects(produce(folder), new RegExp(`take ${take}, which you chose, no longer passes its checks`));
  rmSync(join(home, 'mute'));
});

test('a picture is given to the generators as it was approved', { skip, timeout: 60_000 }, async () => {
  const folder = place('own', { ...FILM, characters: [], music: undefined, shots: [{ seconds: 0.5, image: 'x', motion: 'y', picture: 'mine.jpeg', dialogue: [] }, { seconds: 0.5, image: 'z', motion: 'y' }] });
  const mine = join(folder, 'mine.jpeg'); spawnSync('ffmpeg', ['-y', '-f', 'lavfi', '-i', 'testsrc=size=128x128', '-frames:v', '1', '-f', 'image2', '-c:v', 'mjpeg', '-update', '1', mine]);
  const before = readFileSync(mine);
  approve(folder);
  const run = produce(folder); // The file changes while the first generator works.
  writeFileSync(mine, 'something else');
  const [first] = (await during(() => run)).filter((c) => c.kind === 'video');
  assert.match(first.image, /assets\/own-[0-9a-f]{64}\.jpg$/); assert.ok(before.equals(readFileSync(first.image)));
  await assert.rejects(produce(folder), /not a png, jpg or webp/);
});

test('an idea is cleaned before the model is asked', async () => {
  answers = [JSON.stringify({ title: 'T', language: 'fr', brief: 'b', seconds: 30 })];
  const folder = join(home, 'pasted');
  await newProduction('music', ' a \u001b[2J lighthouse\r\nat\u0000 night\u0085', folder);
  assert.equal(asked.at(-1).at(-1).content, 'a  [2J lighthouse\nat  night');
  approve(folder);
  await assert.rejects(newProduction('music', '\u0000\u001b', join(home, 'none')), /describe your idea/);
});

test('a sound too short for a loudness is judged by its peak', { skip, timeout: 60_000 }, async () => {
  const plan = (line) => ({ ...FILM, music: undefined, limits: { tries: 1 }, shots: [{ seconds: 1, image: 'x', motion: 'y', dialogue: [{ speaker: 'Ana', line }] }] });
  const folder = place('brief', plan('BRIEF oui')); approve(folder); await produce(folder);
  assert.match(readFileSync(join(folder, 'report.md'), 'utf8'), /0\.2 s, too short for a loudness; highest sample -\d/);
  const mute = place('brief-mute', plan('BRIEF ALWAYS')); approve(mute);
  await assert.rejects(produce(mute), /sound: 0\.2 s, too short for a loudness; highest sample not measurable/);
});

test('flat tops are clipping only near full scale', { skip }, () => {
  const heard = (source) => { const f = join(home, 'tone.wav'); assert.equal(spawnSync('ffmpeg', ['-y', '-f', 'lavfi', '-i', source, f]).status, 0); return judge('voice', measure(f)).find((c) => c.name === 'clipping').state; };
  assert.equal(heard('sine=frequency=50:duration=1'), 'note');
  assert.equal(heard("aevalsrc='0.1*sgn(sin(1256*t))':d=1"), 'note');
  assert.equal(heard('sine=frequency=200:duration=1,volume=30dB'), 'failed');
  assert.equal(heard('sine=frequency=2000:duration=1'), 'passed');
});

test('a folder with a percent sign holds pictures like any other', { skip }, (t) => {
  const folder = join(home, '100%done'); mkdirSync(folder);
  // Some builds of ffmpeg read WebP without being able to write it.
  const encoders = spawnSync('ffmpeg', ['-hide_banner', '-encoders'], { encoding: 'utf8' }).stdout;
  for (const [name, codec] of [['a.png', 'png'], ['a.jpg', 'mjpeg'], ['a.webp', 'libwebp']]) {
    if (!encoders.includes(` ${codec} `)) { t.diagnostic(`${name} not tested: this ffmpeg has no ${codec}`); continue; }
    const file = join(folder, name);
    assert.equal(spawnSync('ffmpeg', ['-y', '-f', 'lavfi', '-i', 'testsrc=size=64x48', '-frames:v', '1', '-c:v', codec, name], { cwd: folder }).status, 0, name);
    mark(file); const m = measure(file);
    assert.deepEqual([m.errors, m.video?.width], ['', 64], name);
    writeFileSync(file, readFileSync(file).subarray(0, 60)); assert.notEqual(measure(file).errors, '', name);
  }
});

test('a setting the work does not give is named', () => {
  const model = { kind: 'music', file: 'wav', run: 'sing {prompt} --bpm {bpm}' };
  const says = (more, values, reason) => assert.throws(() => commandFor({ ...model, ...more }, { prompt: 'x', seed: 1, ...values }, '/f', 'mine'), (e) => e instanceof Stop && reason.test(e.message));
  says({}, {}, /models\.mine\.run names \{bpm\}/);
  says({ run: 'sing', config: 'k = {key}' }, {}, /models\.mine\.config names \{key\}/);
  says({ with_image: 'sing {image} {fps}' }, { image: ['/a.png'], bpm: 1 }, /models\.mine\.with_image names \{fps\}/);
  assert.ok(commandFor(model, { prompt: 'x', seed: 1, bpm: 90 }, '/f', 'mine').shell.endsWith("--bpm '90'"));
});

test('a killed run goes on where it was', { skip, timeout: 60_000 }, async () => {
  const folder = place('killed', { kind: 'music', title: 't', language: 'fr', brief: 'SLOW', seconds: 10, seeds: [1, 2] });
  const cli = new URL('../src/cli.mjs', import.meta.url).pathname;
  assert.equal(spawnSync(process.execPath, [cli, 'approve', folder], { env: process.env }).status, 0);
  await during(() => produce(folder));
  const state = JSON.parse(readFileSync(join(folder, 'state.json'), 'utf8')); const [, last] = Object.keys(state.takes); delete state.takes[last];
  writeFileSync(join(folder, 'state.json'), JSON.stringify(state)); writeFileSync(join(home, 'slow'), '');
  const before = calls().length;
  const child = spawn(process.execPath, [cli, 'produce', folder], { env: process.env, stdio: 'ignore', detached: true });
  for (let i = 0; i < 100 && calls().length === before; i += 1) await new Promise((r) => setTimeout(r, 100));
  child.kill('SIGTERM'); await new Promise((r) => child.on('exit', r));
  rmSync(join(home, 'slow'));
  assert.deepEqual((await during(() => produce(folder))).map((c) => c.seed), ['2']);
});

// --- the storyboard and the model that sees ----------------------------------------------------------
const see = (vision, work) => { setValue('models.words.vision', String(vision)); return Promise.resolve(work()).finally(() => removeValue('models.words.vision')); };
const sight = (who, where, doing) => JSON.stringify(Object.fromEntries(Object.entries({ who, where, doing }).map(([k, v]) => [k, { answer: v, seen: `seen for ${k}` }])));
const SHORT = { ...FILM, music: undefined, characters: [{ name: 'Ana', look: 'red coat' }], shots: [{ seconds: 0.5, image: 'a quay', motion: 'waves', characters: ['Ana'] }, { seconds: 0.5, image: 'a boat', motion: 'it leaves' }] };
const picturesOnly = (made) => assert.deepEqual([...new Set(made.map((c) => c.kind))], ['image']);

test('the key pictures are approved with the plan, before any video', { skip, timeout: 60_000 }, async () => {
  const plan = { ...SHORT, storyboard: 'approve' }; const folder = place('board', plan); const sheet = join(folder, 'storyboard.jpg');
  assert.throws(() => approve(folder), /asks to approve its key pictures with it: "peer produce/);
  assert.match(progress(folder).why, /not made yet/);
  picturesOnly(await during(async () => assert.equal(await produce(folder), 'storyboard')));
  const m = measure(sheet); assert.deepEqual([m.errors, m.marked, m.video.width > 960], ['', true, true]);
  assert.match(progress(folder).why, /look at the key pictures in/);
  assert.deepEqual(await during(() => produce(folder)), [], 'asked again, it only shows the same pictures');
  // Another sheet under that name is not what Peer made.
  const kept = readFileSync(sheet); writeFileSync(sheet, 'x'); assert.throws(() => approve(folder), /asks to approve its key pictures/); writeFileSync(sheet, kept);
  approve(folder);
  assert.deepEqual((await during(() => produce(folder))).map((c) => c.kind), ['video', 'video']);
  assert.equal(progress(folder).step, 'finished');
  // A new word means new pictures, seen again before a video is made.
  place('board', { ...plan, shots: [plan.shots[0], { ...plan.shots[1], image: 'a red boat' }] });
  assert.throws(() => approve(folder), /asks to approve its key pictures/);
  picturesOnly(await during(() => produce(folder)));
  approve(folder);
  // A picture lost after the approval and drawn otherwise is another picture.
  const state = JSON.parse(readFileSync(join(folder, 'state.json'), 'utf8'));
  Object.values(state.takes).flat().flatMap((t) => t.files).filter((f) => f.file.startsWith('image')).forEach((f) => rmSync(join(folder, 'assets', f.file), { force: true }));
  writeFileSync(join(home, 'invert'), '');
  picturesOnly(await during(() => assert.rejects(produce(folder), /the key pictures are not the ones you approved/)));
  rmSync(join(home, 'invert'));
  assert.throws(() => approve(place('board-music', { kind: 'music', title: 't', language: 'fr', brief: 'b', seconds: 10, storyboard: 'approve' })), /storyboard: unknown setting/);
});

test('the model that sees refuses a shot that shows something else, and only that one', { skip, timeout: 60_000 }, async () => {
  const folder = place('judged', { ...SHORT, judge: true, limits: { tries: 2 } }); approve(folder);
  await see(false, () => assert.rejects(produce(folder), /judge: words does not see pictures/));
  await see(true, async () => {
    // Shot 1, then the face of Ana, then shot 2; then the second take of shot 2.
    answers = [sight('yes', 'unsure', 'yes'), JSON.stringify({ answer: 'no', seen: 'blue eyes' }), sight('yes', 'no', 'yes'), sight('yes', 'yes', 'yes')];
    const before = asked.length; const made = await during(() => produce(folder));
    assert.deepEqual(made.filter((c) => c.kind === 'video').map((c) => c.seed), ['1', '1', '1010']);
    const [first, face] = asked.slice(before);
    assert.match(first[1].content[0].text, /who, .*Ana \(red coat\)\nwhere, .*a quay\ndoing, .*waves/); assert.equal(first[1].content.filter((c) => c.type === 'image_url').length, 3);
    assert.equal(face[1].content.filter((c) => c.type === 'image_url').length, 4, 'the reference picture, then three of the shot');
    const report = readFileSync(join(folder, 'report.md'), 'utf8');
    assert.match(report, /\| shows where \| note \| the model that sees is unsure/); assert.match(report, /\| same face, Ana \| note \| .*says no: "blue eyes"\. Not shown to be reliable/);
    assert.match(report, /whether the model that looked at the shots saw them right/);
    const asks = asked.length; await produce(folder); assert.equal(asked.length, asks, 'nothing is looked at twice');
    // A person compares the same faces, without knowing what the model said.
    const { benchFaces } = await import('../src/bench-faces.mjs'); const at = join(home, 'bench-faces'); const kept = () => JSON.parse(readFileSync(join(at, 'pairs.json'), 'utf8'));
    const said = []; const { log } = console; console.log = (...x) => said.push(x.join(' '));
    try {
      await benchFaces(['add', folder]); await benchFaces(['add', folder]);
      const [pair, ...others] = kept(); assert.deepEqual([others, pair.answer, pair.by, pair.person], [[], 'no', 'words', undefined]);
      const sheet = measure(join(at, `${pair.id}.jpg`)); assert.deepEqual([sheet.errors, sheet.video.width > 1900], ['', true], 'the character and three pictures of the shot');
      await benchFaces([]); assert.match(said.at(-1), /^0 of 1 pairs judged\./);
      const replies = ['perhaps', 'q', 'N']; const questions = []; const terminal = () => ({ ask: async (q) => { questions.push(q); return replies.shift(); }, close: () => {} });
      await benchFaces(['judge'], { terminal }); assert.equal(kept()[0].person, undefined); assert.ok(!said.concat(questions).join().includes('blue eyes'));
      await benchFaces(['judge'], { terminal }); assert.equal(kept()[0].person, 'no');
      assert.match(said.at(-1), /^words\n  agrees with you     1 of 1.*\n  different faces     1 seen of the 1[\s\S]*Not shown to be reliable/);
    } finally { console.log = log; }
    // Refused each time, it stops after its tries; an answer that cannot be read proves nothing and refuses nothing.
    const never = place('never-shown', { ...SHORT, characters: [], shots: [{ seconds: 0.5, image: 'x', motion: 'y' }], judge: true, limits: { tries: 2 } }); approve(never);
    answers = [sight('no', 'yes', 'yes'), sight('no', 'yes', 'yes')];
    const twice = await during(() => assert.rejects(produce(never), /2 takes\. The last one: shows who: the model that sees says no: "seen for who"/));
    assert.equal(twice.filter((c) => c.kind === 'video').length, 2);
    const mute = place('mute-eyes', { ...SHORT, characters: [], shots: [{ seconds: 0.5, image: 'x2', motion: 'y' }], judge: true }); approve(mute);
    answers = ['I like it']; await produce(mute);
    assert.match(readFileSync(join(mute, 'report.md'), 'utf8'), /\| shows who \| not verified \|/);
  });
});
