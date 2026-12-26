// TEMPO AND KEY, estimated from the samples. Pure functions: ffmpeg reads the file (media.mjs), nothing is written here.
//
// Both are guesses that a listener may contradict: a beat is often heard at twice or half its speed, and a key shares
// its notes with its neighbours. So they are notes. They never refuse a track, and never choose one.

export const RATE = 11025;

// The energy of each frequency, for a window whose length is a power of two.
const spectrum = (samples, from, size, window) => {
  const re = new Float64Array(size); const im = new Float64Array(size);
  for (let i = 0; i < size; i += 1) re[i] = (samples[from + i] ?? 0) * window[i];
  for (let i = 1, j = 0; i < size; i += 1) {
    let bit = size >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) [re[i], re[j]] = [re[j], re[i]];
  }
  for (let len = 2; len <= size; len *= 2) {
    const half = len / 2;
    for (let k = 0; k < half; k += 1) {
      const c = Math.cos((-2 * Math.PI * k) / len); const s = Math.sin((-2 * Math.PI * k) / len);
      for (let i = k; i < size; i += len) {
        const a = re[i + half] * c - im[i + half] * s; const b = re[i + half] * s + im[i + half] * c;
        re[i + half] = re[i] - a; im[i + half] = im[i] - b; re[i] += a; im[i] += b;
      }
    }
  }
  return Float64Array.from({ length: size / 2 }, (_, i) => Math.hypot(re[i], im[i]));
};
const hann = (size) => Float64Array.from({ length: size }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size));
const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;

// How much louder each frequency has become since the window before: a note or a drum that starts.
const HOP = 128; const SHORT = 512;
const onsets = (samples) => {
  const window = hann(SHORT); const count = Math.max(0, Math.floor((samples.length - SHORT) / HOP)); const rises = new Float64Array(count);
  let before = null;
  for (let n = 0; n < count; n += 1) {
    const now = spectrum(samples, n * HOP, SHORT, window).map((x) => Math.log1p(100 * x));
    if (before) rises[n] = now.reduce((t, x, i) => t + Math.max(0, x - before[i]), 0);
    before = now;
  }
  return rises;
};
// The delay after which the starts look most like themselves, or null when nothing repeats.
export const tempoOf = (samples, rate = RATE) => {
  const rises = onsets(samples);
  if (rises.length * HOP < rate * 4) return null;
  const level = mean(rises); const flat = rises.map((x) => x - level); const whole = flat.reduce((t, x) => t + x * x, 0);
  if (whole === 0) return null;
  const like = (lag) => { let t = 0; for (let i = lag; i < flat.length; i += 1) t += flat[i] * flat[i - lag]; return (t / whole) * (flat.length / (flat.length - lag)); };
  const perMinute = (60 * rate) / HOP; const first = Math.floor(perMinute / 200); const last = Math.ceil(perMinute / 50);
  const scores = Array.from({ length: last + 2 }, (_, lag) => (lag < first - 1 ? 0 : like(lag)));
  // Of a beat and its multiples, people tap the one nearest to two a second.
  const weight = (lag) => scores[lag] * Math.exp(-0.5 * (Math.log2(perMinute / lag / 120) / 1.2) ** 2);
  let best = first;
  for (let lag = first; lag <= last; lag += 1) if (weight(lag) > weight(best)) best = lag;
  if (scores[best] < 0.1) return null;
  // Between two windows, along the curve that joins the three highest points.
  const [a, b, c] = [scores[best - 1], scores[best], scores[best + 1]]; const bend = a - 2 * b + c;
  return Math.round(perMinute / (best + (bend < 0 ? (a - c) / (2 * bend) : 0)));
};

// Which of the twelve notes sound, and the scale they fit best: the profiles measured by Krumhansl and Kessler in 1982.
const NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const PROFILES = { major: [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88], minor: [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17] };
const alike = (a, b) => {
  const [x, y] = [mean(a), mean(b)]; const sum = (f) => a.reduce((t, _, i) => t + f(a[i] - x, b[i] - y), 0);
  const size = Math.sqrt(sum((p) => p * p) * sum((_, q) => q * q));
  return size === 0 ? 0 : sum((p, q) => p * q) / size;
};
const LONG = 8192;
export const keyOfSound = (samples, rate = RATE) => {
  const window = hann(LONG); const heard = new Array(12).fill(0);
  for (let at = 0; at + LONG <= samples.length; at += LONG / 2) {
    const now = spectrum(samples, at, LONG, window); const notes = new Array(12).fill(0);
    for (let i = Math.ceil((65 * LONG) / rate); i < Math.min(now.length - 1, (2100 * LONG) / rate); i += 1) {
      if (now[i] < now[i - 1] || now[i] < now[i + 1]) continue;
      notes[((Math.round(12 * Math.log2((i * rate) / LONG / 440)) + 9) % 12 + 12) % 12] += now[i];
    }
    // Each moment counts once, however loud it is.
    const all = notes.reduce((a, b) => a + b, 0);
    if (all > 1e-3) notes.forEach((x, i) => { heard[i] += x / all; });
  }
  const fits = NOTES.flatMap((note, n) => Object.entries(PROFILES).map(([mode, profile]) => ({ key: `${note} ${mode}`, fit: alike(heard, heard.map((_, i) => profile[(i - n + 12) % 12])) }))).sort((a, b) => b.fit - a.fit);
  return fits[0].fit < 0.5 ? null : fits[0].key;
};

// --- against what was asked ---------------------------------------------------------------------------
const FLATS = { Db: 'C#', Eb: 'D#', Gb: 'F#', Ab: 'G#', Bb: 'A#', Cb: 'B', Fb: 'E', 'E#': 'F', 'B#': 'C' };
const readKey = (key) => { const [note, mode] = key.split(' '); return { n: NOTES.indexOf(FLATS[note] ?? note), mode }; };
// `same` is what the bench counts: the ear agrees, whatever the name of the note or the beat it taps.
export const sameTempo = (asked, found) => [1, 2, 0.5].some((k) => Math.abs(found * k - asked) <= asked * 0.04);
export const sameKey = (asked, found) => { const [a, b] = [readKey(asked), readKey(found)]; return a.n === b.n && a.mode === b.mode; };
const relative = (asked, found) => { const [a, b] = [readKey(asked), readKey(found)]; return a.mode !== b.mode && (a.mode === 'major' ? (a.n + 9) % 12 : (a.n + 3) % 12) === b.n; };
export const tuneNotes = ({ bpm, key }, { tempo, key: heard }) => [
  ...(bpm === undefined ? [] : [{ name: 'tempo', state: 'note', detail: `${tempo === null ? 'no clear beat found' : `about ${tempo} beats a minute`} for ${bpm} asked${tempo !== null && Math.abs(tempo - bpm) > bpm * 0.04 && sameTempo(bpm, tempo) ? ': the same beat, counted twice or half as fast' : ''}; an estimate, not shown to be reliable` }]),
  ...(key === undefined ? [] : [{ name: 'key', state: 'note', detail: `${heard === null ? 'no clear key found' : `sounds like ${heard}`} for ${key} asked${heard !== null && relative(key, heard) ? ': the relative key, which has the same notes' : ''}; an estimate, not shown to be reliable` }]),
];
