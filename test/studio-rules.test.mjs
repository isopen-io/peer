import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { checkText } from '../src/config.mjs';
import { commandFor } from '../src/make.mjs';
import { concatList, damageIn, markPicture, mixGraph, readBlack, readFrozen, readLevels, readProbe, readSilence } from '../src/media.mjs';
import { formatOf, ignoredSettings } from '../src/rules.mjs';
import {
  approvalState, framesFor, judge, judgeFinal, lastTake, levelOf, nextTake, placeLines, plain, planIn, productionProblems, rankTakes, refusals, renderSize, reportOf, srt, timeline, wordCheck, wordErrors,
} from '../src/studio-rules.mjs';

const shot = (more = {}) => ({ seconds: 5, image: 'a quay', motion: 'waves', ...more });
const film = (more = {}) => ({ title: 'T', language: 'fr', shots: [shot()], ...more });

test('a plan is refused with the exact key', () => {
  const says = (kind, raw, reason, options) => assert.match(productionProblems(kind, raw, options).join('\n'), reason);
  assert.deepEqual(productionProblems('film', film()), []);
  says('film', film({ shots: [shot({ secnds: 1 })] }), /^shots\[0\]\.secnds: unknown setting \(known: scene, seconds/);
  says('film', film({ shots: [{ seconds: 5, image: 'x' }] }), /^shots\[0\]\.motion: missing/);
  says('film', film({ shots: [shot({ seconds: 90 })] }), /shots\[0\]\.seconds: expected a number from 0\.5 to 20/);
  says('film', film({ shots: Array.from({ length: 13 }, () => shot()) }), /65 seconds in all, 60 at most/);
  says('film', film({ shots: [shot({ dialogue: [{ speaker: 'Ana', line: 'oui' }] })] }), /shots\[0\]\.dialogue: "Ana" is not in characters/);
  says('film', film({ language: 'French' }), /language: expected a language code/);
  says('film', film({ format: { width: 101 } }), /format\.width: expected an even number/);
  says('film', film({ title: 'a\u001b[2Jb' }), /title: holds a control character/);
  says('film', null, /file: expected a map/);
  says('music', { title: 'T', language: 'fr', brief: 'b', seconds: 30, key: 'H major' }, /key: expected a key/);
  says('music', { title: 'T', language: 'fr', brief: 'b', seconds: 30, seeds: [1, 1] }, /seeds: the same number/);
});
test('a model that writes a plan cannot choose a program, a file or a limit', () => {
  const model = { byModel: true, voices: ['Vivian'] };
  const says = (raw, reason) => assert.match(productionProblems('film', raw, model).join('\n'), reason);
  for (const key of ['use', 'limits', 'seed', 'format', 'kind']) says(film({ [key]: {} }), new RegExp(`${key}: unknown setting`));
  says(film({ shots: [shot({ picture: '/etc/passwd' })] }), /shots\[0\]\.picture: unknown setting/);
  says(film(), /5 seconds in all, 30 at least/);
  says(film({ characters: [{ name: 'A', voice: '--output=/tmp/x' }], shots: Array.from({ length: 6 }, () => shot()) }), /characters\[0\]\.voice: ".*" is not one of Vivian/);
  says(film({ characters: [{ name: 'A' }], shots: Array.from({ length: 6 }, () => shot({ seconds: 5, dialogue: [{ speaker: 'A', line: 'un deux trois quatre cinq six sept huit neuf dix onze douze treize' }] })) }), /13 words do not fit in 5 seconds/);
});
test('the plan is found in an answer, and words never look like an option', () => {
  assert.equal(planIn('Here:\n```json\n{"a":1}\n```\nDone'), '{"a":1}\n');
  assert.equal(planIn('Sure! {"a":{"b":1}} Enjoy'), '{"a":{"b":1}}');
  assert.equal(plain('--output=/tmp/x \u0000 a\nb'), 'output=/tmp/x a b');
  assert.equal(plain('— Bonjour'), 'Bonjour');
});
test('settings reach a generator only where it has a place for them, always quoted', () => {
  const { models } = checkText('machine', '');
  const evil = "x'; touch /tmp/pwned; '$(id)`id`";
  const video = commandFor(models['ltx-2.5'], { prompt: evil, seed: 7, image: ["/f/a b'.png"], width: 1280, height: 704, frames: 121, fps: 24 }, '/f').shell;
  assert.ok(video.includes("--image '/f/a b'\\''.png' 0 1.0 --prompt 'x'\\''; touch /tmp/pwned; '\\''$(id)`id`' --output '" + join('/f', 'result.mp4') + "' --width '1280' --height '704' --frames '121' --frame-rate '24'"), video);
  assert.ok(!commandFor(models['ltx-2.5'], { prompt: 'x', seed: 7 }, '/f').shell.includes('--image'));
  assert.ok(commandFor(models['flux2-klein'], { prompt: 'x', seed: 7, image: ['/a.png', '/b.png'] }, '/f').shell.startsWith('mflux-generate-flux2-edit --model'));
  const song = commandFor(models['ace-step'], { prompt: 'x"\nseed = 1', seed: '7', lyrics: '/l', seconds: 30, bpm: 90, key: 'C major' }, '/f').config.text;
  assert.match(song, /^caption = "x\\"\\nseed = 1"\n[\s\S]*\nseed = 7\n[\s\S]*\nduration = 30\nbpm = 90\nkeyscale = "C major"\n$/);
  assert.deepEqual(ignoredSettings(models['ltx-2.5'], { seed: 1, seconds: 5, frames: 121, fps: 24, width: 1, height: 1 }), []);
  assert.deepEqual(ignoredSettings(models['qwen3-tts'], { seed: 1, voice: 'Ryan', voice_notes: 'low', language: 'fr', language_name: 'french' }), ['voice_notes', 'seed']);
  assert.throws(() => checkText('machine', 'models: { x: { kind: image, file: png, run: "p {promt}" } }'), /models\.x\.run: unknown placeholder \{promt\}/);
  assert.throws(() => checkText('machine', 'models: { x: { kind: image, file: png, run: "p", options: ["{widht}"] } }'), /models\.x\.options\[0\]: unknown placeholder/);
  assert.throws(() => checkText('machine', 'use: { stems: whisper }'), /use\.stems: "whisper" is not a stems model \(known: demucs\)/);
});
test('time, pictures and subtitles agree', () => {
  assert.deepEqual(renderSize({ width: 1920, height: 1080 }), { width: 1920, height: 1088 });
  assert.equal(framesFor(5, 24), 121); assert.equal(framesFor(4, 24), 97); assert.equal(framesFor(3.9, 24) % 8, 1);
  assert.deepEqual(timeline([{ seconds: 1 }, { seconds: 0.51 }], 24).map((c) => [c.frames, c.start]), [[24, 0], [12, 1]]);
  assert.deepEqual(placeLines(5, [2, 2]), [0.3, 2.6]);
  assert.equal(placeLines(3, [2, 2]), null);
  const text = srt([{ start: 0.3, end: 3661.5, text: 'Ah --> <font size=99>{\\an8}non</font>\n\n2\n00:00' }]);
  assert.match(text, /^1\n00:00:00,300 --> 01:01:01,500\n/);
  assert.ok(!/[<{]/.test(text) && !text.includes('\n\n'), text);
  assert.equal(concatList(["a'b.mp4"]), "file 'a'\\''b.mp4'\n");
});
test('words that differ are counted; accents matter, case and punctuation do not', () => {
  assert.equal(wordErrors("L'été, c'est là !", 'l’ÉTÉ C’est là', 'fr'), 0);
  assert.equal(wordErrors('le pré est vert', 'le pre est vert', 'fr'), 0.25);
  assert.equal(wordErrors('e\u0301te\u0301', 'été', 'fr'), 0);
  assert.equal(wordErrors('un deux trois quatre', 'un trois quatre cinq', 'fr'), 0.5);
  assert.equal(wordErrors('[Verse]\nun deux\n[Chorus]\ntrois', 'un deux trois', 'fr'), 0);
  assert.equal(wordErrors('un', '', 'fr'), 1); assert.equal(wordErrors('un', 'a b c', 'fr'), 3); assert.equal(wordErrors('我爱你', '我 愛你', 'zh'), 1 / 3);
  assert.equal(wordCheck({ written: 'un', language: 'fr', limit: 0.3 })[0].state, 'not verified');
  assert.match(wordCheck({ written: 'un', heard: 'un', language: 'fr', limit: 0.3 })[0].detail, /not calibrated/);
  assert.deepEqual(wordCheck({ language: 'fr', limit: 0.3 }), []);
});

const m = (more = {}) => ({ errors: '', seconds: 5, video: null, audio: { rate: 48000, channels: 2, seconds: 5 }, subtitles: 0, marked: true, black: [], frozen: [], silence: [], loudness: -14, peak: -1.5, top: -1.6, flat: 0, peaks: 0, ...more });
test('a measure outside its limits is a refusal', () => {
  const picture = { width: 128, height: 64, fps: 24, seconds: 5 }; const asked = { ...picture, seconds: 5 };
  const bad = (kind, measure, wanted) => refusals(judge(kind, m(measure), wanted)).map((r) => r.split(':')[0]);
  assert.deepEqual(bad('video', { video: picture }, asked), []);
  assert.deepEqual(bad('video', { video: { ...picture, seconds: 4 } }, asked), ['length']);
  assert.deepEqual(bad('video', { video: picture, frozen: [{ start: 0, seconds: 5 }], black: [{ start: 0, seconds: 5 }] }, asked), ['not black', 'moves']);
  assert.deepEqual(bad('video', { video: null }, asked), ['picture']);
  assert.deepEqual(bad('voice', { silence: [{ start: 0, seconds: 5 }], loudness: null }), ['sound']);
  assert.deepEqual(bad('voice', { audio: null }), ['sound']);
  assert.deepEqual(bad('music', { flat: 10, peaks: 0.01, top: 0 }, { seconds: 5, told: true }), ['clipping']);
  assert.deepEqual(bad('music', { seconds: 60 }, { seconds: 100, told: true }), ['length']);
  assert.deepEqual(bad('music', { seconds: 60 }, { seconds: 100, told: false }), []);
  assert.deepEqual(bad('music', { errors: 'broken' }, { seconds: 5 }), ['reads to the end']);
  const wanted = { ...asked, subtitles: true, loudness: -14 };
  assert.deepEqual(refusals(judgeFinal('film', m({ video: picture, subtitles: 1 }), wanted)), []);
  assert.deepEqual(refusals(judgeFinal('film', m({ video: { ...picture, seconds: 4 }, subtitles: 1 }), wanted)), ['length: pictures 4.00 s, sound 5.00 s for 5.00 s']);
  assert.deepEqual(refusals(judgeFinal('film', m({ video: picture, audio: { rate: 48000, channels: 2, seconds: 3 }, subtitles: 1 }), wanted)), ['length: pictures 5.00 s, sound 3.00 s for 5.00 s']);
  assert.deepEqual(judgeFinal('music', m({ loudness: -20 }), wanted).filter((c) => c.name === 'loudness').map((c) => c.state), ['note']);
  assert.deepEqual(refusals(judgeFinal('music', m({ loudness: null }), wanted)), ['loudness: not measurable for -14 asked']);
  assert.deepEqual(refusals(judgeFinal('film', m({ video: { ...picture, fps: 25 }, loudness: -11, peak: 0.4, marked: false }), wanted)).map((r) => r.split(':')[0]), ['streams', 'format', 'loudness', 'true peak', 'marking']);
});
test('a sound too short to be measured gets its level from its peak', () => {
  assert.equal(levelOf(m({ loudness: -20 })), -20);
  assert.equal(levelOf(m({ loudness: null, top: -18 })), -30);
  assert.equal(levelOf(m({ loudness: null, top: null })), null);
  // Longer than that, no loudness means nothing was heard.
  assert.equal(refusals(judge('voice', m({ loudness: null }))).length, 1);
});
test('tries are bounded, and an interruption gives no more of them', () => {
  assert.equal(nextTake([]), 0); assert.equal(nextTake([{ n: 0 }, { n: 2 }]), 1);
  assert.deepEqual([0, 1, 2, 3, 4].map((made) => lastTake(made, 3)), [3, 3, 3, 6, 6]);
});
test('the first take is the one with the fewest defects', () => {
  const take = (number, wordRate, seconds) => ({ number, wordRate, wanted: 5, measures: m({ seconds }) });
  assert.deepEqual(rankTakes([take(1, 0.4, 5), take(2, 0.1, 6), take(3, 0.1, 5)]).map((t) => t.number), [3, 2, 1]);
});
test('an approval holds for one content only', () => {
  const both = { plan: { sha256: 'a' }, final: { sha256: 'f' } };
  assert.deepEqual(approvalState({}, { digest: 'a' }), { plan: false, edited: false, final: false });
  assert.deepEqual(approvalState(both, { digest: 'a', finished: 'f' }), { plan: true, edited: false, final: true });
  assert.deepEqual(approvalState(both, { digest: 'b', finished: 'f' }), { plan: false, edited: true, final: false });
  assert.equal(approvalState(both, { digest: 'a', finished: 'g' }).final, false);
});
test('what ffmpeg says is read, and what it does not say stays unknown', () => {
  assert.deepEqual(readBlack('[blackdetect @ 0x1] black_start:1.5 black_end:2 black_duration:0.5'), [{ start: 1.5, seconds: 0.5 }]);
  assert.deepEqual(readFrozen('lavfi.freezedetect.freeze_start: 1\nlavfi.freezedetect.freeze_duration: 1\nlavfi.freezedetect.freeze_end: 2\nlavfi.freezedetect.freeze_start: 4', 6), [{ start: 1, seconds: 1 }, { start: 4, seconds: 2 }]);
  assert.deepEqual(readSilence('silence_start: -0.002\nsilence_end: 1 | silence_duration: 1.002', 6), [{ start: 0, seconds: 1 }]);
  const levels = readLevels('  I: -30.0 LUFS\n[Parsed_astats_2 @ 0x1] Peak level dB: -3.500000\n[Parsed_astats_2 @ 0x1] Flat factor: 2.5\n[Parsed_astats_2 @ 0x1] Peak count: 50.000000\n[x] Abs Peak count: 9\n[x] Number of samples: 1000\n  Integrated loudness:\n    I:         -14.2 LUFS\n  True peak:\n    Peak:       -1.1 dBFS');
  assert.deepEqual(levels, { loudness: -14.2, peak: -1.1, top: -3.5, flat: 2.5, peaks: 0.05 });
  assert.deepEqual(readLevels('    I:         -70.0 LUFS\n    Peak:       -inf dBFS'), { loudness: null, peak: null, top: null, flat: 0, peaks: 0 });
  const probe = readProbe(JSON.stringify({ format: { duration: '2.5', tags: { comment: 'trainedAlgorithmicMedia' } }, streams: [{ codec_type: 'video', width: 4, height: 2, avg_frame_rate: '24000/1001', nb_read_frames: '60' }] }));
  assert.deepEqual(probe, { seconds: 2.5, subtitles: 0, marked: true, video: { width: 4, height: 2, fps: 23.976, seconds: 2.502 }, audio: null });
  // The pictures decoded, not the length of the file: a sound may last longer.
  const long = readProbe(JSON.stringify({ format: { duration: '4' }, streams: [{ codec_type: 'video', avg_frame_rate: '24/1', nb_read_frames: '24', duration: '4' }, { codec_type: 'audio', sample_rate: '48000', channels: 1 }] }));
  assert.deepEqual([long.seconds, long.video.seconds, long.audio.seconds], [4, 1, 4]);
});
test('pictures carry the mark, and the sound graph holds numbers only', () => {
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVR4nGNgAAAAAgABSK+kcQAAAABJRU5ErkJggg==', 'base64');
  const marked = markPicture(png);
  assert.equal(formatOf(marked), 'png'); assert.ok(marked.includes('trainedAlgorithmicMedia')); assert.equal(marked.length, png.length + 12 + marked.readUInt32BE(33));
  assert.equal(markPicture(Buffer.from('RIFF0000WEBP')), null);
  const graph = mixGraph({ total: 5, voices: [{ start: 0.3, seconds: 2, loudness: -20 }], sounds: [], music: { loudness: null } });
  assert.match(graph, /sidechaincompress/); assert.match(graph, /adelay=300:all=1/); assert.match(graph, /\[mix\]$/);
  assert.match(mixGraph({ total: 5, voices: [], sounds: [], music: null }), /^anullsrc/);
});
test('the report never says verified for what was not', () => {
  const text = reportOf({ title: 'A | <b>', kind: 'music', file: 'track.flac', sha: 's', digest: 'd', checks: [], notes: ['No stems: no separator configured (use.stems).'],
    items: [{ label: 'take 1', file: 'f', name: 'x', seed: 1, n: 0, ignored: ['bpm'], marked: false, checks: wordCheck({ written: 'un', language: 'fr', limit: 0.5 }) }] }, null);
  assert.match(text, /# A \\\| &lt;b&gt;/); assert.match(text, /words not verified/); assert.match(text, /Tempo and key: only estimated/); assert.match(text, /Not approved yet/); assert.match(text, /no setting for it: bpm/); assert.match(text, /No AI mark/);
});
test('what ffmpeg grumbles about is not damage; the rest is', () => {
  assert.equal(damageIn('[null @ 0x1] non monotonically increasing dts\n[opus @ 0x55b1459287c0] Error parsing Opus packet header.\n'), '');
  assert.match(damageIn('[opus @ 0x55b1] Error parsing Opus packet header.\n[opus @ 0x55b1] Error decoding a SILK frame.\n'), /^\[opus @ 0x55b1\] Error decoding a SILK frame\.$/);
});
