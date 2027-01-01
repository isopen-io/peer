// The voice of a person is lent only to what its owner allows, and every sound is told by the models made for it.
import { home, host, origin, put } from './scene.mjs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const { agents } = await import('./scene.mjs');
const { checkText, machine, MACHINE_DEFAULTS } = await import('../src/config.mjs');
const { heard, sayHeard } = await import('../src/heard.mjs');
const { make } = await import('../src/make.mjs');
const { ignoredSettings, takes, templateFor } = await import('../src/rules.mjs');
const { sayReaders } = await import('../src/senses.mjs');
const { addVoice, keptVoices, removeVoice, voicesFor, voiceValues, whoseVoice } = await import('../src/voices.mjs');

const made = (name, d) => { try { execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', `sine=d=${d}`, join(home, name)]); return join(home, name); } catch { return null; } };
const TAKE = made('take.wav', 5); const LONG = made('long.wav', 40); const SHORT = made('short.wav', 1); const skip = !(TAKE && LONG && SHORT) && 'ffmpeg is not here';
put(home, 'speak.sh', `printf '%s\\n' "$@" > ${home}/spoken; cp ${home}/take.wav "$1"\n`); put(home, 'ear.sh', `cp "$1" ${home}/given.wav; printf '%s' "$3" > "$2/words.txt"\n`);
const VOICE = `  speak: { kind: voice, file: wav, run: "sh ${home}/speak.sh {out} {prompt}", with_voice: "sh ${home}/speak.sh {out} {prompt} LENT {voice_sample} {voice_words}", options: ["NAME {voice}"], voices: { Vivian: bright } }\n  plain: { kind: voice, file: wav, run: "sh ${home}/speak.sh {out} {prompt}" }\n`;
const EARS = `  ear: { kind: transcript, file: txt, run: "sh ${home}/ear.sh {audio} {folder} 'the words of it'" }\n  teller: { kind: listen, file: txt, run: "sh ${home}/ear.sh {audio} {folder} 'a flat hum' {prompt}" }\n`;
let there = false; const set = (use) => { agents({}, { extra: `models:\n${VOICE}${EARS}use: { ${use} }\n` }); if (!there) origin('demo'); there = true; };

test('the voice model that Peer comes with clones with the version made for it, and names no voice then', () => {
  const model = MACHINE_DEFAULTS.models['qwen3-tts']; const lent = templateFor(model, { prompt: 'x', voice_sample: '/a.wav', voice_words: 'hello', language_name: 'french' });
  assert.match(lent.run, /-Base-.*--ref_audio \{voice_sample\} --ref_text \{voice_words\}/); assert.doesNotMatch([lent.run, ...lent.options].join(' '), /--voice/); assert.deepEqual(lent.options, ['--lang_code {language_name}']);
  assert.match(templateFor(model, { prompt: 'x', voice: 'Ryan' }).run, /CustomVoice|\{model\}/); assert.ok(takes(model, 'voice_sample')); assert.deepEqual(ignoredSettings(model, { voice_sample: '/a.wav', voice_words: 'hello' }), []);
  assert.throws(() => checkText('machine', 'models: { x: { kind: voice, file: wav, run: "a {prompt}", with_voice: "a {nose}" } }'), /models\.x\.with_voice: unknown placeholder \{nose\}/);
});
test('a voice is kept with who agreed to it, and never without', { skip }, async () => {
  set('voice: speak, transcript: ear');
  for (const [args, why] of [[['ana', TAKE, {}], /did they agree/], [['ana', TAKE, { consent: '  ' }], /did they agree/], [['../x', TAKE, { consent: 'mine' }], /a voice has a name/], [['ana', LONG, { consent: 'mine' }], /lasts 40\.0 s/], [['ana', SHORT, { consent: 'mine' }], /lasts 1\.0 s/], [['ana', join(home, 'speak.sh'), { consent: 'mine' }], /no sound that can be read/]]) await assert.rejects(addVoice(...args), why);
  assert.equal(keptVoices().length, 0); await addVoice('ana', TAKE, { consent: 'Ana Diaz, in writing', about: 'low and calm' }); const [ana] = keptVoices(); assert.deepEqual([ana.words, ana.consent, ana.about], ['the words of it', 'Ana Diaz, in writing', 'low and calm']);
  assert.equal(statSync(ana.path).mode & 0o077, 0); assert.match(ana.path, /\/[0-9a-f]{16}\.wav$/); await assert.rejects(addVoice('ana', TAKE, { consent: 'mine' }), /already a voice "ana"/);
  await addVoice('ben', TAKE, { consent: 'mine', words: 'my own words', project: 'other' }); const { speak, plain } = machine().models;
  assert.deepEqual(Object.keys(voicesFor(speak, 'sounds')), ['Vivian', 'ana'], 'a voice kept for a project is no other one\'s'); assert.deepEqual(Object.keys(voicesFor(speak, 'other')), ['Vivian', 'ana', 'ben']); assert.deepEqual(voicesFor(plain, 'sounds'), {}, 'a model that does not clone lends none');
  assert.deepEqual(voiceValues(speak, 'Vivian'), { voice: 'Vivian' }); assert.deepEqual(voiceValues(speak, 'ana'), { voice_sample: ana.path, voice_words: 'the words of it' }); assert.equal(whoseVoice(speak, 'Vivian'), null); assert.match(whoseVoice(speak, 'ana'), /Who agreed: Ana Diaz/);
});
test('what is made with it says whose voice it is', { skip }, async () => {
  set('voice: speak'); await make('voice', 'bonjour', { voice: 'ana', out: join(home, 'said.wav') }); const spoken = readFileSync(join(home, 'spoken'), 'utf8').split('\n'); assert.deepEqual([spoken[1], spoken[2], spoken[4]], ['bonjour', 'LENT', 'the words of it']); assert.ok(!spoken.includes('NAME'));
  const beside = JSON.parse(readFileSync(join(home, 'said.wav.json'), 'utf8')); assert.equal(beside.ai_generated, true); assert.match(beside.cloned, /Ana Diaz/); assert.equal(beside.voice, 'ana');
  await make('voice', 'bonjour', { voice: 'Vivian', out: join(home, 'named.wav') }); assert.match(readFileSync(join(home, 'spoken'), 'utf8'), /\nNAME\nVivian\n/); assert.equal(JSON.parse(readFileSync(join(home, 'named.wav.json'), 'utf8')).cloned, undefined);
  await assert.rejects(make('voice', 'x', { voice: 'zoe' }), /has no voice "zoe" \(known: Vivian, ana\)/); await assert.rejects(make('voice', 'x', { voice: 'ana', name: 'plain' }), /plain has no voice "ana"/);
  removeVoice('ana'); assert.deepEqual(keptVoices().map((v) => v.name), ['ben']); assert.ok(existsSync(join(home, 'said.wav'))); assert.throws(() => removeVoice('..'), /no voice/);
});
test('one model writes the words of a sound, another tells its noises, and what nobody hears is said', { skip }, async () => {
  const bytes = readFileSync(LONG); const hear = async (n, use) => { set(use); host.useProject('demo'); return heard(n, bytes, 'a.wav'); };
  const both = await hear('r1', 'transcript: ear, listen: teller'); assert.deepEqual([both.text, both.sounds, both.by], ['the words of it', 'a flat hum', { text: 'ear', sounds: 'teller' }]); const told = sayHeard(both); assert.match(told, /The words that ear heard[\s\S]*> the words of it[\s\S]*What teller hears in its first 30 seconds[\s\S]*> a flat hum/);
  const asks = `sh ${home}/ear.sh {audio} {folder} {prompt}`; agents({}, { extra: `models:\n  teller: { kind: listen, file: txt, run: "${asks}" }\nuse: { listen: teller }\n` }); assert.match((await heard('r1', bytes, 'a.wav', { ask: 'is it cut?' })).sounds, /Describe what is heard[\s\S]*Then answer this[^\n]*is it cut\?/); set('transcript: ear, listen: teller');
  assert.ok(statSync(join(home, 'given.wav')).size < 30.1 * 32_000, 'half a minute for the one that tells'); assert.match(sayReaders(machine()), /what is said in them +ear\n +their noises and their music +teller/);
  assert.match(sayHeard(await hear('r2', 'transcript: ear')), /> the words of it\nNobody here can tell its music or its noises/); assert.match(sayHeard(await hear('r3', 'listen: teller')), /No model here writes down the words[\s\S]*> a flat hum/); assert.equal((await hear('r4', 'text: default')).deaf, true);
});
test('a task may ask for a sentence in the voice of a person, and whoever approves the list reads whose it is', { skip }, async () => {
  const { mediaFor, offer, readList, sayList } = await import('../src/assets.mjs');
  set('voice: speak'); await addVoice('cleo', TAKE, { consent: 'Cleo Roy, by mail', words: 'hello there' }); host.useProject('demo'); const media = { paths: ['media/**'], made: { voice: { ...machine().models.speak, name: 'speak' } }, max_mb: 5, documents: { kinds: [], paths: [] } };
  assert.match(offer(media), /"voice", one of: Vivian \(bright\); cleo \(the cloned voice of a person who agreed\)/); assert.equal(typeof mediaFor, 'function');
  const list = (voice) => JSON.stringify([{ path: 'media/hi.wav', kind: 'voice', words: 'welcome', voice }]); const read = readList(list('cleo'), media); assert.equal(read.problem, undefined); assert.match(sayList(read.list, media)[0], /in the voice "cleo": welcome\. .*Who agreed: Cleo Roy/);
  assert.match(readList(list('ben'), media).problem, /"ben" is no voice here \(Vivian, cleo\)/, 'kept for another project');
});
