// WHO LISTENS. No model that writes hears a sound, so two others hear it for the session: one turns speech into words (`use.transcript`),
// one tells noises and music (`use.listen`). Each is a program of the person, which runs with their rights: what it gets is a plain sound that ffmpeg wrote again in the sandbox,
// never the file that was sent.

import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { settings } from './ask.mjs';
import { HOME, HostFailure, Stop, stop } from './config.mjs';
import { bytesOf } from './files.mjs';
import { wordsGiven } from './given.mjs';
import { isAside, now, say, taskFolder, withoutModel } from './host.mjs';
import { generate } from './make.mjs';
import { soundReaderOf } from './media.mjs';
import { taken } from './scripts.mjs';
import { describer, ELSE, forFilm, listener, notSupported, senseOf } from './senses.mjs';
import { opened, picturesIn, seer, told } from './sight.mjs';

const MINUTES = 25; const WORDS = 60_000;
// → { bytes, seconds, cut } or { problem, silent: it holds no sound at all }
export const soundIn = (bytes, { rate = 16_000, most = MINUTES * 60 } = {}) => opened(bytes, async (at, go) => {
  const reader = soundReaderOf(bytes); if (!reader) return { problem: 'it is no sound that can be read' };
  const has = (await go('ffprobe', '-f', reader, '-select_streams', 'a', '-show_entries', 'stream=codec_type', '-of', 'csv=p=0', 'given')).output; if (!/\baudio\b/.test(has)) return { problem: 'it holds no sound', silent: true };
  const seconds = Number((await go('ffprobe', '-f', reader, '-show_entries', 'format=duration', '-of', 'csv=p=0', 'given')).output.trim().split('\n').at(-1)) || 0;
  const r = await go('ffmpeg', '-nostdin', '-y', '-f', reader, '-i', 'given', '-map', '0:a:0', '-ac', '1', '-ar', String(rate), '-t', String(most), 'sound.wav'); const out = taken(at, 'sound.wav');
  return out ? { bytes: out, seconds, cut: seconds > most } : { problem: `it is no sound that can be read: ${r.output.trim().split('\n').at(-1).slice(0, 200)}` };
});
// One model hears one sound, in a folder of its own. → its words
const through = async ({ name: by, entry }, bytes, name, asked = {}) => {
  mkdirSync(join(HOME, 'made'), { recursive: true }); const folder = mkdtempSync(join(HOME, 'made', 'heard-'));
  try {
    const audio = join(folder, 'sound.wav'); writeFileSync(audio, bytes); say(`${by} listens to ${name}`); now({ doing: `listening to ${name}, with ${by}` });
    const [out] = await withoutModel(() => generate(entry, { ...asked, audio: [audio] }, folder, settings().limits.make_minutes, by)); return readFileSync(out, 'utf8').trim().slice(0, WORDS);
  } finally { rmSync(folder, { recursive: true, force: true }); }
};
const orProblem = async (work) => { try { return await work(); } catch (e) { if (e instanceof HostFailure || !(e instanceof Stop)) throw e; return { problem: e.message.slice(0, 400) }; } };
// A sound that Peer has written itself, heard outside any task. → { text } or { problem }
export const wordsHeard = async (bytes, name) => { const by = listener(settings()); return by.why ? { problem: by.why } : orProblem(async () => ({ text: await through(by, bytes, name) })); };
// Those that tell noises and music hear half a minute at a time: of a longer sound, its beginning.
const PIECE = 30; const TELL = 'Describe what is heard in this sound for somebody who cannot hear it: voices and their tone, noises and what makes them, music with its instruments, mood and pace, silence, and what sounds wrong. Say only what is heard.';
// What is heard in it, kept with the task: heard once by each. → { text: the words that are said, sounds: the rest, by, seconds, cut } or { problem }
// `text` or `sounds` is absent when no model here hears that.
// `ask`: what a session wants to know of it, for the one that tells.
export const heard = async (number, bytes, name, { ask } = {}) => {
  const all = settings(); const words = listener(all); const noises = describer(all); if (words.why && noises.why) return { problem: words.why, deaf: true };
  const file = join(taskFolder(number), 'heard.json'); let kept = {}; try { kept = JSON.parse(readFileSync(file, 'utf8')); } catch { /* the first one */ }
  const prompt = ask ? `${TELL}\nThen answer this, or say that it cannot be heard: ${ask}` : TELL; const keyOf = (...x) => createHash('sha256').update(JSON.stringify(x)).update(bytes).digest('hex').slice(0, 20);
  const wants = [[words, 'text', {}], [noises, 'sounds', { prompt }]].filter(([m]) => !m.why).map(([m, part, asked]) => ({ m, part, asked, key: keyOf(m.name, m.entry.model, m.entry.run, asked) }));
  const length = keyOf('length'); const owed = wants.filter((w) => !Object.hasOwn(kept, w.key)); let sound;
  if (owed.length > 0 || !kept[length]) {
    // The memory is the task's: this waits for the loop.
    if (isAside()) return { problem: 'it is heard between two steps of the work under way, and nobody has heard it yet' };
    sound = await soundIn(bytes); if (sound.problem) return sound; kept[length] = { seconds: sound.seconds, cut: sound.cut };
  }
  return orProblem(async () => {
    for (const { m, part, asked, key } of owed) {
      const piece = part === 'sounds' && sound.seconds > PIECE ? await soundIn(bytes, { most: PIECE }) : sound; if (piece.problem) return piece;
      kept[key] = await through(m, piece.bytes, name, asked); mkdirSync(taskFolder(number), { recursive: true }); writeFileSync(file, JSON.stringify(kept, null, 2));
    }
    return { ...kept[length], ...Object.fromEntries(wants.map((w) => [w.part, kept[w.key]])), by: Object.fromEntries(wants.map((w) => [w.part, w.m.name])) };
  });
};
// What a session is told of it: who heard what, and what nobody here can tell.
export const sayHeard = (r) => {
  const quoted = (t) => t.replace(/^/gm, '> '); const { text: writer, sounds: teller } = r.by ?? {};
  return [`${r.seconds > 0 ? `${r.seconds.toFixed(1)} s` : 'a sound'}${r.cut ? `, of which the first ${MINUTES} minutes were heard` : ''}.`,
    r.text === undefined ? 'No model here writes down the words that are said in it.' : r.text ? `The words that ${writer} heard in it, which may be wrong in places:\n${quoted(r.text)}` : `${writer} heard no word in it.`,
    r.sounds === undefined ? 'Nobody here can tell its music or its noises.' : `What ${teller} hears${r.seconds > PIECE ? ` in its first ${PIECE} seconds` : ''}, which may be wrong:\n${quoted(r.sounds)}`].join('\n');
};

// --- what a person gave -----------------------------------------------------------------------------
const SHOWS = 'These are the beginning, the middle and the end of a film that comes with a request. Say what it shows, what happens between them, every word written in it, and what looks wrong.';
const filmed = async (number, bytes, name) => {
  const r = seer() === null ? { problem: 'no model that sees is at hand now' } : await picturesIn(bytes, name); const seen = r.pictures ? await told(number, r.pictures, SHOWS) : r; const sound = await heard(number, bytes, name);
  return { text: [`## What it shows${r.says ? `, from ${r.says}` : ''}\n${seen.problem ? `Nobody saw it: ${seen.problem}.` : seen.answer}`, `## What is heard in it\n${sound.silent ? 'It holds no sound.' : sound.problem ? `Nobody heard it: ${sound.problem}.` : sayHeard(sound)}`].join('\n\n') };
};
// Each thing that was given, as words, read by the model made for its kind. Stops with what the session does not support: nothing is
// done with a request of which a part was not read. `shown`: the names of the pictures that came with it.
export const readGiven = async (project, number, list = [], shown = [], { film = false } = {}) => {
  const sent = [...list, ...shown.map((name) => ({ name, sense: 'picture' }))]; const no = notSupported(film ? forFilm(sent) : sent); if (no) stop(`${no}\n${ELSE}`);
  const all = []; for (const g of await wordsGiven(project, list)) {
    const sense = senseOf(g.format); if (sense === 'film') { const { problem, ...rest } = g; all.push({ ...rest, ...await filmed(number, bytesOf(project, g.id), `${g.name}.${g.format}`) }); continue; }
    if (sense !== 'sound') { all.push(g); continue; } const r = await heard(number, bytesOf(project, g.id), g.name);
    if (r.problem) all.push({ ...g, problem: r.problem }); else { const { problem, ...rest } = g; all.push({ ...rest, text: sayHeard(r) }); }
  }
  const scans = all.filter((g) => g.format === 'pdf' && g.text === undefined && /holds no words/.test(g.problem ?? '')); const blind = notSupported(scans.map((g) => ({ name: g.name, sense: 'scan' }))); if (blind) stop(`${blind}\n${ELSE}`);
  return all;
};
