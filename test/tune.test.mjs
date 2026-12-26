import assert from 'node:assert/strict';
import { test } from 'node:test';
import { keyOfSound, RATE, sameKey, sameTempo, tempoOf, tuneNotes } from '../src/tune.mjs';

const hz = (n) => 440 * 2 ** ((n - 69) / 12);
// Short plucked chords, one for each beat.
const play = (bpm, chords, seconds = 16) => Float32Array.from({ length: seconds * RATE }, (_, i) => {
  const t = i / RATE; const beat = Math.floor((t * bpm) / 60); const since = t - (beat * 60) / bpm;
  return chords[beat % chords.length].reduce((v, n) => v + Math.sin(2 * Math.PI * hz(n) * t), 0) * 0.2 * Math.exp(-since * 6);
});
const C = [[60, 64, 67], [65, 69, 72], [67, 71, 74], [60, 64, 67]]; const up = (chords, n) => chords.map((c) => c.map((x) => x + n));
const Am = [[57, 60, 64], [62, 65, 69], [64, 68, 71], [57, 60, 64]];

test('the tempo of a played beat is found, up to its double or half', () => {
  for (const bpm of [70, 96, 120, 150]) { const found = tempoOf(play(bpm, C)); assert.ok(found !== null && sameTempo(bpm, found), `${bpm}: ${found}`); }
  assert.equal(tempoOf(new Float32Array(RATE * 10)), null, 'silence has no beat');
  assert.equal(tempoOf(play(120, C, 2)), null, 'two seconds are too short');
  assert.ok(!sameTempo(100, 130) && !sameTempo(100, 150));
});
test('the key of simple chords is found', () => {
  assert.equal(keyOfSound(play(100, C)), 'C major');
  assert.equal(keyOfSound(play(100, up(C, 6))), 'F# major');
  assert.equal(keyOfSound(play(100, Am)), 'A minor');
  assert.equal(keyOfSound(new Float32Array(RATE * 10)), null);
  assert.ok(sameKey('Bb major', 'A# major') && !sameKey('C major', 'C minor'));
});
test('tempo and key are notes: they refuse nothing, and say what they are worth', () => {
  const notes = tuneNotes({ bpm: 60, key: 'C major' }, { tempo: 120, key: 'A minor' });
  assert.ok(notes.every((n) => n.state === 'note' && /not shown to be reliable/.test(n.detail)));
  assert.match(notes[0].detail, /about 120 .* for 60 asked: the same beat/); assert.match(notes[1].detail, /A minor for C major asked: the relative key/);
  assert.match(tuneNotes({ bpm: 60 }, { tempo: null, key: null })[0].detail, /no clear beat/);
  assert.deepEqual(tuneNotes({}, { tempo: 90, key: 'C major' }), []);
});
