// THE RULES OF A PRODUCTION: a film or a piece of music. Pure functions, no input or output.
//
// What cannot be measured is never called good: a check says passed, failed, or not verified.

import { createHash } from 'node:crypto';
import { schema } from './config.mjs';
import { MADE } from './shape.mjs';
import { matches, MODEL_KINDS } from './rules.mjs';

const { shape, list } = schema;

export const sha256 = (data) => createHash('sha256').update(data).digest('hex');
export const keyOf = (made) => sha256(JSON.stringify(made)).slice(0, 16);

// --- production.yaml --------------------------------------------------------------------------------
// Control characters would speak to the terminal of the person who reads the plan.
const line = (max) => (v, at) => (typeof v !== 'string' || v.trim() === '' || v.length > max ? [`${at}: expected a text of 1 to ${max} characters`]
  : /[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/.test(v) ? [`${at}: holds a control character`] : []);
const whole = (min, max) => (v, at) => (Number.isInteger(v) && v >= min && v <= max ? [] : [`${at}: expected a whole number from ${min} to ${max}`]);
const between = (min, max) => (v, at) => (Number.isFinite(v) && v >= min && v <= max ? [] : [`${at}: expected a number from ${min} to ${max}`]);
const like = (pattern, wanted) => (v, at) => (typeof v === 'string' && pattern.test(v) ? [] : [`${at}: expected ${wanted}`]);
const some = (item, min, max) => (v, at) => (Array.isArray(v) && (v.length < min || v.length > max) ? [`${at}: expected ${min} to ${max} of them, not ${v.length}`] : list(item)(v, at));
const even = (v, at) => (Number.isInteger(v) && v % 2 === 0 && v >= 64 && v <= 3840 ? [] : [`${at}: expected an even number from 64 to 3840`]);

const language = like(/^[a-z]{2,3}$/, 'a language code, such as en or fr');
const seed = whole(0, 999_999_999);
const bpm = whole(30, 300);
const key = like(/^[A-G][#b]? (major|minor)$/, 'a key, such as C major or F# minor');
const TRIES = whole(1, 10);
// One step made more or less often than the others: its name is the one of the graph.
const limitsFor = (kind) => shape({ tries: TRIES, each: shape(Object.fromEntries(MADE[kind].map((n) => [n, TRIES]))), word_errors: between(0, 1), loudness: between(-30, -8) });
const use = shape(Object.fromEntries(MODEL_KINDS.filter((k) => !['text', 'diagram', '3d', 'mark'].includes(k)).map((k) => [k, line(100)])));
// Only a person may choose a model, open a file of theirs or move a limit: the text model that writes the plan cannot.
const own = (person, keys) => (person ? keys : {});

const film = (person, pictures) => shape({
  title: line(120), language, style: line(400),
  characters: some(shape({ name: line(60), look: line(500), voice: line(60), voice_notes: line(300), ...own(person || pictures, { picture: line(300) }) }, ['name']), 0, 8),
  shots: some(shape({
    scene: line(120), seconds: between(0.5, 20), image: line(900), motion: line(600), characters: list(line(60)),
    dialogue: some(shape({ speaker: line(60), line: line(400) }, ['speaker', 'line']), 0, 6), sound: line(400), ...own(person, { seed }), ...own(person || pictures, { picture: line(300) }),
  }, ['seconds', 'image', 'motion']), 1, 40),
  music: shape({ brief: line(400), bpm, key, ...own(person, { seed }) }, ['brief']),
  ...own(person, { kind: () => [], idea: line(4000), format: shape({ width: even, height: even, fps: whole(8, 60) }), seed, use, limits: limitsFor('film'), storyboard: like(/^approve$/, '"approve"'), judge: (v, at) => (typeof v === 'boolean' ? [] : [`${at}: expected true or false`]) }),
}, ['title', 'language', 'shots']);
const music = (person) => shape({
  title: line(120), language, brief: line(400), structure: some(line(60), 1, 20), lyrics: line(4000), bpm, key, seconds: whole(10, 600),
  ...own(person, { kind: () => [], idea: line(4000), seeds: some(seed, 1, 8), use, limits: limitsFor('music') }),
}, ['title', 'language', 'brief', 'seconds']);

// The media a task asks for: what the plan of an agent may say, and nothing that names a program or a model.
const side = (v, at) => (Number.isInteger(v) && v % 64 === 0 && v >= 256 && v <= 2048 ? [] : [`${at}: expected a multiple of 64, from 256 to 2048`]);
const asset = { path: line(200), kind: line(20), words: line(900) };
const ASSETS = {
  image: shape({ ...asset, width: side, height: side, image: line(200) }, ['path', 'kind', 'words']), video: shape({ ...asset, width: side, height: side, seconds: between(1, 20), image: line(200) }, ['path', 'kind', 'words', 'seconds']),
  sound: shape({ ...asset, seconds: between(0.5, 30) }, ['path', 'kind', 'words', 'seconds']), music: shape({ ...asset, seconds: whole(10, 300) }, ['path', 'kind', 'words', 'seconds']),
  voice: shape({ ...asset, language, voice: line(60) }, ['path', 'kind', 'words']), '3d': shape({ ...asset, image: line(200) }, ['path', 'kind', 'words']),
};
const written = shape({ ...asset, source: line(80) }, ['path', 'kind', 'words', 'source']);
export const ASSET_KINDS = Object.keys(ASSETS);
// `documents`: the kinds that Peer makes from a text, with where they may go. Each is written as one of several files, or as
// any file that a function of its ending does not refuse.
// `starts`: the kinds whose generator takes a picture to start from; `pictured`: those that are made from nothing else. That picture is
// one of the same list, or another one that whoever calls looks for: of the repository, or given with the request.
// Made before what starts from it: 0 for what starts from no other file of the list. A ring of them has no first one.
export const depthIn = (list, a, met = []) => { const from = a.image !== undefined && a.image !== a.path && list.find((x) => x?.kind === 'image' && x.path === a.image); return !from ? 0 : met.includes(from) ? Infinity : 1 + depthIn(list, from, [...met, from]); };
export const assetProblems = (raw, { paths, extensions, pictured = [], starts = pictured, documents = { paths: [], files: {} } }) => {
  if (!Array.isArray(raw) || raw.length > 12) return ['expected a list of 1 to 12 files'];
  const same = raw.map((a) => String(a?.path).normalize('NFKC').toLowerCase());
  return raw.flatMap((a, i) => {
    const at = `[${i}]`;
    const text = Object.hasOwn(documents.files, a?.kind ?? '');
    if (!text && !Object.hasOwn(extensions, a?.kind ?? '')) return [`${at}.kind: "${a?.kind}" is not one of ${[...Object.keys(extensions), ...Object.keys(documents.files)].join(', ')}`];
    const problems = (text ? written : ASSETS[a.kind])(a, at); const places = text ? documents.paths : paths; const files = text ? documents.files[a.kind] : [extensions[a.kind]];
    if (problems.length > 0) return problems;
    return [
      ...(!/^[\p{L}\p{N}_@.+ ()-]+(\/[\p{L}\p{N}_@.+ ()-]+)*$/u.test(a.path) || a.path.split('/').some((s) => /^[-.\s]|\s$/.test(s)) ? [`${at}.path: "${a.path}" must be a plain path inside the repository`]
        : !matches(a.path, places) ? [`${at}.path: "${a.path}" is not where this project keeps its ${text ? 'documents' : 'media'} (${places.join(', ')})`] : []),
      ...(typeof files === 'function' ? [files(/\.([^./]*)$/.exec(a.path)?.[1] ?? '')].filter(Boolean).map((why) => `${at}.path: ${why}`) : files.some((f) => a.path.endsWith(`.${f}`)) ? [] : [`${at}.path: ${a.kind} is written as .${files.join(' or .')} here`]),
      ...(text && (!/^\w[\w.-]*$/.test(a.source) || ['plan.md', 'assets.json'].includes(a.source) || a.source.startsWith('make-')) ? [`${at}.source: the name of the file that you wrote in .peer-task, such as offer.md`] : []),
      ...(a.image !== undefined && !starts.includes(a.kind) ? [`${at}.image: what makes ${a.kind} here starts from no picture`]
        : a.image !== undefined && !/\.(png|jpe?g|webp)$/i.test(a.image) ? [`${at}.image: "${a.image}" is not a picture: png, jpg or webp`]
          : a.image !== undefined && depthIn(raw, a) === Infinity ? [`${at}.image: "${a.image}" is made from this one: one of them has to start from something else`]
            : a.image === undefined && pictured.includes(a.kind) ? [`${at}.image: missing, the "path" of the picture that it starts from`] : []),
      ...(same.indexOf(same[i]) !== i ? [`${at}.path: "${a.path}" appears twice`] : []),
    ];
  });
};

const seconds = (n) => Number(n.toFixed(3));
export const filmSeconds = (p) => seconds(p.shots.reduce((t, s) => t + s.seconds, 0));
export const wordsOf = (text, lang = 'en') => {
  const clean = text.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
  // Languages written without spaces are compared sign by sign.
  return ['zh', 'yue', 'ja', 'th'].includes(lang) ? [...clean.replaceAll(' ', '')] : clean.split(' ').filter(Boolean);
};

// `voices` are the names the voice model knows, `pictures` those the person showed: a model may name no other file. `byModel` is the stricter reading of a plan nobody has corrected yet.
export const productionProblems = (kind, raw, { byModel = false, voices = [], pictures = [] } = {}) => {
  const problems = (kind === 'film' ? film : music)(!byModel, pictures.length > 0)(raw, '');
  if (problems.length > 0) return problems;
  if (kind === 'music') return new Set(raw.seeds ?? []).size !== (raw.seeds ?? []).length ? ['seeds: the same number appears twice'] : [];
  const names = (raw.characters ?? []).map((c) => c.name);
  const total = filmSeconds(raw);
  return [
    ...names.filter((n, i) => names.indexOf(n) !== i).map((n) => `characters: "${n}" appears twice`),
    ...(voices.length > 0 ? (raw.characters ?? []).flatMap((c, i) => (c.voice === undefined || voices.includes(c.voice) ? [] : [`characters[${i}].voice: "${c.voice}" is not one of ${voices.join(', ')}`])) : []),
    ...(byModel ? [['characters', raw.characters ?? []], ['shots', raw.shots]].flatMap(([k, all]) => all.flatMap((x, i) => (x.picture === undefined || pictures.includes(x.picture) ? [] : [`${k}[${i}].picture: "${x.picture}" is not one of ${pictures.join(', ')}`]))) : []),
    ...raw.shots.flatMap((s, i) => [
      ...(s.characters ?? []).filter((n) => !names.includes(n)).map((n) => `shots[${i}].characters: "${n}" is not in characters`),
      ...(s.dialogue ?? []).filter((d) => !names.includes(d.speaker)).map((d) => `shots[${i}].dialogue: "${d.speaker}" is not in characters`),
      ...(s.dialogue ?? []).filter((d) => wordsOf(d.line, raw.language).length === 0).map(() => `shots[${i}].dialogue: a line has no word to say`),
    ]),
    ...(total > 60 ? [`shots: ${total} seconds in all, 60 at most`] : []),
    ...(byModel && total < 30 ? [`shots: ${total} seconds in all, 30 at least`] : []),
    ...(byModel ? raw.shots.flatMap((s, i) => {
      const said = (s.dialogue ?? []).reduce((n, d) => n + wordsOf(d.line).length, 0);
      return said > s.seconds * 2.5 ? [`shots[${i}]: ${said} words do not fit in ${s.seconds} seconds (2.5 words a second)`] : [];
    }) : []),
  ];
};

export const withDefaults = (kind, raw) => (kind === 'film'
  ? { ...raw, format: { width: 1280, height: 704, fps: 24, ...raw.format }, seed: raw.seed ?? 1, characters: raw.characters ?? [], limits: { tries: 3, word_errors: 0.3, loudness: -14, ...raw.limits } }
  : { ...raw, seeds: raw.seeds ?? [1, 2, 3, 4], limits: { tries: 3, word_errors: 0.5, loudness: -14, ...raw.limits } });

// The plan in a model's answer: JSON is YAML, so both are read. Prose around it is left out.
export const planIn = (answer) => answer.match(/```(?:json|ya?ml)?\s*\n([\s\S]*?)```/)?.[1] ?? (answer.includes('{') ? answer.slice(answer.indexOf('{'), answer.lastIndexOf('}') + 1) : answer);

// Words given to a generator hold no control character and never start like an option: "--output=…" would be one for many programs.
export const plain = (text) => text.toWellFormed().replace(/[\u0000-\u0020\u007f-\u009f\u2028\u2029]+/g, ' ').replace(/^[\s\-–—]+/, '').trim();
export const plainLines = (text) => text.toWellFormed().replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f]+/g, ' ');

// --- the work ---------------------------------------------------------------------------------------
// Video models want sides that are multiples of 64: the edit crops what is over.
export const renderSize = ({ width, height }) => ({ width: Math.ceil(width / 64) * 64, height: Math.ceil(height / 64) * 64 });
// 8k+1 pictures is the grid of LTX. Never fewer than the shot needs.
export const framesFor = (length, fps) => Math.ceil((length * fps) / 8) * 8 + 1;
export const seedFor = (base, n) => (base + n * 1009) % 1_000_000_000;
// The first number no take holds: a lost file is made again with its own seed.
export const nextTake = (takes) => { let n = 0; while (takes.some((t) => t.n === n)) n += 1; return n; };
// An interruption does not give more tries; asking again after a stop does.
export const lastTake = (made, tries) => (Math.floor(made / tries) + 1) * tries;

export const filmPrompts = (p, shot) => {
  const cast = p.characters.filter((c) => c.look && (shot.characters ?? []).includes(c.name)).map((c) => `${c.name}: ${c.look}`);
  const join = (...parts) => plain(parts.flat().filter(Boolean).map((t) => t.trim().replace(/[.\s]+$/, '')).join('. '));
  return { image: join(shot.image, cast, p.style), video: join(shot.motion, shot.image, cast, p.style) };
};
export const musicPrompt = (p) => plain([p.brief, p.structure && `structure: ${p.structure.join(', ')}`].filter(Boolean).join('. '));

// When each line starts in its shot, or null when the voices are longer than the shot.
export const placeLines = (length, voices) => {
  const free = length - voices.reduce((a, b) => a + b, 0);
  if (free < 0) return null;
  const gap = Math.min(0.3, free / (voices.length + 1));
  return voices.map((_, i) => seconds(gap * (i + 1) + voices.slice(0, i).reduce((a, b) => a + b, 0)));
};
// Shots are cut on whole pictures: the sound follows the pictures, not the seconds asked.
export const timeline = (shots, fps) => {
  let at = 0;
  return shots.map((s) => { const frames = Math.max(1, Math.round(s.seconds * fps)); const start = at / fps; at += frames; return { frames, start, seconds: frames / fps }; });
};

const clock = (t) => { const ms = Math.max(0, Math.round(t * 1000)); const pad = (n, size = 2) => String(n).padStart(size, '0'); return `${pad(Math.floor(ms / 3_600_000))}:${pad(Math.floor(ms / 60_000) % 60)}:${pad(Math.floor(ms / 1000) % 60)},${pad(ms % 1000, 3)}`; };
// A player reads <…> and {…} as styling, and an empty line as the end of a subtitle.
const caption = (text) => plainLines(text).replace(/\s+/g, ' ').replace(/[<>{}]/g, '').trim().split(' ').reduce((rows, word) => {
  const last = rows.at(-1);
  return last !== undefined && `${last} ${word}`.length <= 42 ? [...rows.slice(0, -1), `${last} ${word}`] : [...rows, word];
}, []).join('\n');
export const srt = (cues) => cues.map((c, i) => `${i + 1}\n${clock(c.start)} --> ${clock(c.end)}\n${caption(c.text)}\n`).join('\n');

// --- the words --------------------------------------------------------------------------------------
// Case and punctuation do not count; accents do, because they change words.
export const wordErrors = (written, heard, lang) => {
  const a = wordsOf(written.replace(/^\s*\[[^\]\n]*\]\s*$/gm, ' '), lang); const b = wordsOf(heard, lang);
  if (a.length === 0) return b.length === 0 ? 0 : 1;
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  a.forEach((w, i) => { const next = [i + 1]; b.forEach((x, j) => next.push(Math.min(row[j + 1] + 1, next[j] + 1, row[j] + (w === x ? 0 : 1)))); row = next; });
  return row[b.length] / a.length;
};

// --- the checks -------------------------------------------------------------------------------------
const check = (name, ok, detail) => ({ name, state: ok === null ? 'not verified' : ok ? 'passed' : 'failed', detail });
const note = (name, detail) => ({ name, state: 'note', detail });
export const refusals = (checks) => checks.filter((c) => c.state === 'failed').map((c) => `${c.name}: ${c.detail}`);
const sum = (spans) => spans.reduce((t, s) => t + s.seconds, 0);
const s1 = (n) => `${n.toFixed(1)} s`;
const db = (n, unit) => (n === null ? 'not measurable' : `${n.toFixed(1)} ${unit}`);
const readable = (m) => check('reads to the end', m.errors === '', m.errors === '' ? 'decoded without error' : m.errors);
// EBU R128 measures blocks of 0.4 s: a shorter sound has no loudness, however loud it is.
const brief = (m) => m.loudness === null && m.seconds < 0.5;
// What the mix starts from. The highest sample of a voice stands about 12 dB above its loudness.
export const levelOf = (m) => m.loudness ?? (m.top === null ? null : m.top - 12);
const audible = (m) => (m.audio && brief(m) ? check('sound', m.top !== null && m.top > -50, `${s1(m.seconds)}, too short for a loudness; highest sample ${db(m.top, 'dBFS')}`) : m.audio ? check('sound', sum(m.silence) < m.seconds * 0.95 && m.loudness !== null, `${s1(sum(m.silence))} of silence in ${s1(m.seconds)}`) : check('sound', false, 'no audio stream'));
// Flat tops, more than now and then, are clipping where the scale ends. Lower, a square wave and a clean low tone have them too: the listener decides.
const clipped = (m) => {
  const detail = `${(m.peaks * 100).toFixed(2)} % of samples at the highest level, ${db(m.top, 'dBFS')}, flat factor ${m.flat.toFixed(1)}`;
  const flat = m.flat > 1 && m.peaks > 0.001;
  return flat && (m.top === null || m.top < -0.1) ? note('clipping', `${detail}: a low tone, or clipped before its volume was lowered; yours to judge`) : check('clipping', !flat, detail);
};

export const wordCheck = ({ written, heard, language: lang, limit }) => {
  if (written === undefined) return [];
  if (heard === undefined) return [check('words', null, 'words not verified: no transcriber configured (use.transcript)')];
  const rate = wordErrors(written, heard, lang);
  // A limit of 1 asks for the measure only: more words may be heard than were written.
  return [check('words', limit >= 1 || rate <= limit, `${Math.round(rate * 100)} % of words differ, ${limit >= 1 ? 'any share' : `${Math.round(limit * 100)} %`} allowed; this limit is not calibrated; heard: "${heard.replace(/\s+/g, ' ').trim().slice(0, 200)}"`)];
};

// --- the model that sees ----------------------------------------------------------------------------
// It judges a shot question by question, from three pictures. It may be wrong, so a doubt never refuses, and an answer
// that cannot be read is not an answer.
export const QUESTIONS_OF_A_SHOT = ['who', 'where', 'doing'];
const SURE = ['yes', 'no', 'unsure'];
const answerOf = (x) => (SURE.includes(x?.answer) ? { answer: x.answer, seen: plain(String(x.seen ?? '')).slice(0, 160) } : null);
const objectIn = (text) => { try { const read = JSON.parse(planIn(text)); return read !== null && typeof read === 'object' ? read : {}; } catch { return {}; } };
export const readSight = (text) => { const read = objectIn(text); return Object.fromEntries(QUESTIONS_OF_A_SHOT.map((q) => [q, answerOf(read[q])])); };
export const readFace = (text) => answerOf(objectIn(text));
const sees = (a) => (a.seen ? `${a.answer}: "${a.seen}"` : a.answer);
export const sightChecks = ({ shows, faces = {} }) => [
  ...QUESTIONS_OF_A_SHOT.map((q) => (!shows[q] ? check(`shows ${q}`, null, 'the model that sees gave no answer Peer can read') : shows[q].answer === 'unsure' ? note(`shows ${q}`, `the model that sees is ${sees(shows[q])}`) : check(`shows ${q}`, shows[q].answer === 'yes', `the model that sees says ${sees(shows[q])}`))),
  // Nobody has compared these answers with a person's yet: they refuse nothing.
  ...Object.entries(faces).map(([name, a]) => note(`same face, ${name}`, a ? `against the reference picture, the model that sees says ${sees(a)}. Not shown to be reliable` : 'the model that sees gave no answer Peer can read')),
];
export const whoIsThere = (p, shot) => p.characters.filter((c) => c.look && (shot.characters ?? []).includes(c.name)).map((c) => `${c.name} (${plain(c.look)})`).join('; ') || 'whoever the next line describes, and nobody else in front';

// `wanted` holds what was asked and whether the generator was told: a length it was never given cannot be its fault.
export const judge = (kind, m, wanted = {}) => {
  const first = readable(m);
  if (first.state === 'failed') return [first];
  if (kind === 'image') return [first, check('picture', Boolean(m.video), m.video ? `${m.video.width}×${m.video.height}` : 'no picture')];
  if (kind === 'video') {
    if (!m.video) return [first, check('picture', false, 'no video stream')];
    // The pictures' own length: a file lasts as long as its longest stream, which may be its sound.
    const { seconds: long } = m.video; const still = sum(m.frozen); const dark = sum(m.black);
    return [
      first, check('length', long >= wanted.seconds - 0.1, `${s1(long)} for a shot of ${s1(wanted.seconds)}`),
      check('not black', dark < long * 0.9, `${s1(dark)} black`), check('moves', still < long * 0.9, `${s1(still)} without movement`),
      ...(m.video.width !== wanted.width || m.video.height !== wanted.height || Math.abs(m.video.fps - wanted.fps) > 0.1
        ? [note('format', `${m.video.width}×${m.video.height} at ${m.video.fps} pictures a second instead of ${wanted.width}×${wanted.height} at ${wanted.fps}: the edit converts it`)] : []),
    ];
  }
  if (!m.audio) return [first, audible(m)];
  if (kind === 'voice') return [first, audible(m), clipped(m)];
  if (kind === 'sound') return [first, audible(m), ...(m.seconds < wanted.seconds - 0.1 ? [note('length', `${s1(m.seconds)} for a shot of ${s1(wanted.seconds)}: the rest has no sound effect`)] : [])];
  if (kind === 'stems') return [first, check('length', Math.abs(m.seconds - wanted.seconds) <= 0.5, `${s1(m.seconds)} for a track of ${s1(wanted.seconds)}`)];
  const slack = Math.max(2, wanted.seconds * 0.05); const hole = Math.max(0, ...m.silence.map((x) => x.seconds));
  const length = `${s1(m.seconds)} for ${s1(wanted.seconds)} asked`;
  return [
    first, audible(m), clipped(m), wanted.told ? check('length', Math.abs(m.seconds - wanted.seconds) <= slack, length) : note('length', `${length}; the generator was not told`),
    check('no hole', hole < 5, `longest silence ${s1(hole)}`),
  ];
};

export const judgeFinal = (kind, m, wanted) => {
  const first = readable(m);
  if (first.state === 'failed') return [first];
  const near = kind === 'film' ? 0.15 : 0.5; const lengths = kind === 'film' ? [m.video?.seconds ?? 0, m.audio?.seconds ?? 0] : [m.seconds];
  return [
    first, check('length', lengths.every((s) => Math.abs(s - wanted.seconds) <= near), `${kind === 'film' ? `pictures ${lengths[0].toFixed(2)} s, sound ${lengths[1].toFixed(2)} s` : `${m.seconds.toFixed(2)} s`} for ${wanted.seconds.toFixed(2)} s`),
    ...(kind === 'film' ? [
      check('streams', Boolean(m.video && m.audio) && (!wanted.subtitles || m.subtitles > 0), `${m.video ? 'video' : 'no video'}, ${m.audio ? 'audio' : 'no audio'}, ${m.subtitles} subtitle track(s)`),
      check('format', m.video?.width === wanted.width && m.video?.height === wanted.height && Math.abs((m.video?.fps ?? 0) - wanted.fps) < 0.01, `${m.video?.width}×${m.video?.height} at ${m.video?.fps} pictures a second`),
      ...m.black.map((x) => note('black', `${s1(x.seconds)} from ${s1(x.start)}: yours to judge`)), ...m.frozen.map((x) => note('still', `${s1(x.seconds)} from ${s1(x.start)}: yours to judge`)),
    ] : [check('streams', Boolean(m.audio), `audio at ${m.audio?.rate} Hz, ${m.audio?.channels} channel(s)`)]),
    ...(wanted.silent ? [note('loudness', 'nothing in this film makes a sound')] : [
      m.loudness !== null && m.loudness < wanted.loudness - 1 ? note('loudness', `${db(m.loudness, 'LUFS')}, quieter than the ${wanted.loudness} asked: its peaks leave no more room`)
        : check('loudness', m.loudness !== null && m.loudness <= wanted.loudness + 1, `${db(m.loudness, 'LUFS')} for ${wanted.loudness} asked`),
      check('true peak', m.peak !== null && m.peak <= -0.5, `${db(m.peak, 'dBTP')}, -0.5 at most`), clipped(m),
      ...m.silence.filter((x) => x.seconds >= 2).map((x) => note('silence', `${s1(x.seconds)} from ${s1(x.start)}: yours to judge`)),
    ]),
    check('marking', m.marked, m.marked ? 'the metadata says it is AI-generated' : 'the metadata does not say it is AI-generated'),
  ];
};

// Which take to keep first. It ranks defects, never beauty: the listener may choose another one.
export const rankTakes = (takes) => [...takes].sort((a, b) => (a.wordRate ?? 0) - (b.wordRate ?? 0) || a.measures.peaks * a.measures.flat - b.measures.peaks * b.measures.flat
  || sum(a.measures.silence) - sum(b.measures.silence) || Math.abs(a.measures.seconds - a.wanted) - Math.abs(b.measures.seconds - b.wanted));

// --- the approvals ----------------------------------------------------------------------------------
// Two, given by a person: the plan, bound to every byte of production.yaml, then the finished file.
// With `storyboard: approve`, the plan is approved with its key pictures: `board` names them, or is null while they are not made.
export const approvalState = ({ plan, final }, { digest, finished, board }) => ({
  plan: plan?.sha256 === digest && (board === undefined || (board !== null && plan.board === board)), edited: Boolean(plan) && plan.sha256 !== digest,
  final: plan?.sha256 === digest && (board === undefined || (board !== null && plan.board === board)) && Boolean(finished) && final?.sha256 === finished,
});

// --- the report -------------------------------------------------------------------------------------
const cell = (t) => String(t).replace(/\s+/g, ' ').replaceAll('|', '\\|').replace(/[<>]/g, (c) => (c === '<' ? '&lt;' : '&gt;'));
const table = (checks) => ['| Check | Result | Measure |', '|---|---|---|', ...checks.map((c) => `| ${cell(c.name)} | ${c.state} | ${cell(c.detail)} |`)].join('\n');
export const reportOf = ({ title, kind, file, sha, checks, items, notes, digest, judged }, approved) => `# ${cell(title)}

${file}, sha256 ${sha}
Made from production.yaml ${digest.slice(0, 12)}, whose plan a person approved.
${approved ? `Approved by a person on ${approved}.` : `Not approved yet: ${kind === 'film' ? 'watch' : 'listen to'} the whole file, then "peer approve".`}

## The finished file

${table(checks)}

## What nobody measured

${['Whether it is good: the pictures, the acting, the music and the story are for you to judge.', kind === 'film' && `Whether a character looks the same from shot to shot, whether lips follow the voices, ${judged ? 'whether the model that looked at the shots saw them right' : 'whether the pictures show what was asked'}, and whether the voices stay clear over the music.`, kind === 'music' && 'Tempo and key: only estimated, as a note, when the plan asks for them. How often the estimate is right is not measured yet.', 'Likeness to an existing work, person or voice.', ...notes].filter(Boolean).map((n) => `- ${cell(n)}`).join('\n')}

## Each asset

${items.map((i) => `### ${cell(i.label)}\n\n${cell(i.file)}: ${cell(i.name)}${i.license ? ` (${cell(i.license)})` : ''}, seed ${i.seed}, take ${i.n + 1}${i.ignored.length > 0 ? `\nNot passed to the generator, which has no setting for it: ${i.ignored.join(', ')}` : ''}${i.marked ? '' : '\nNo AI mark inside this file: its format or its content did not allow it.'}\n\n${table(i.checks)}`).join('\n\n')}
`;
