// WHO LISTENS. No model that writes hears a sound, so the one that turns speech into words (`use.transcript`) hears it for the session.
// It is a program of the person, which runs with their rights: what it gets is a plain sound that ffmpeg wrote again in the sandbox,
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
import { ELSE, forFilm, listener, notSupported, senseOf } from './senses.mjs';
import { opened, picturesIn, seer, told } from './sight.mjs';

const MINUTES = 25; const WORDS = 60_000;
// → { bytes, seconds, cut } or { problem, silent: it holds no sound at all }
export const soundIn = (bytes) => opened(bytes, async (at, go) => {
  const reader = soundReaderOf(bytes); if (!reader) return { problem: 'it is no sound that can be read' };
  const has = (await go('ffprobe', '-f', reader, '-select_streams', 'a', '-show_entries', 'stream=codec_type', '-of', 'csv=p=0', 'given')).output; if (!/\baudio\b/.test(has)) return { problem: 'it holds no sound', silent: true };
  const seconds = Number((await go('ffprobe', '-f', reader, '-show_entries', 'format=duration', '-of', 'csv=p=0', 'given')).output.trim().split('\n').at(-1)) || 0;
  const r = await go('ffmpeg', '-nostdin', '-y', '-f', reader, '-i', 'given', '-map', '0:a:0', '-ac', '1', '-ar', '16000', '-t', String(MINUTES * 60), 'sound.wav'); const out = taken(at, 'sound.wav');
  return out ? { bytes: out, seconds, cut: seconds > MINUTES * 60 } : { problem: `it is no sound that can be read: ${r.output.trim().split('\n').at(-1).slice(0, 200)}` };
});
// The words that are said in it, kept with the task: heard once. → { text, seconds, cut } or { problem }
export const heard = async (number, bytes, name) => {
  const all = settings(); const by = listener(all); if (by.why) return { problem: by.why, deaf: true };
  const file = join(taskFolder(number), 'heard.json'); let kept = {}; try { kept = JSON.parse(readFileSync(file, 'utf8')); } catch { /* the first one */ }
  const key = createHash('sha256').update(JSON.stringify([by.name, by.entry.model, by.entry.run])).update(bytes).digest('hex').slice(0, 20); if (kept[key]) return kept[key];
  // The memory is the task's: this waits for the loop.
  if (isAside()) return { problem: 'it is heard between two steps of the work under way, and nobody has heard it yet' };
  const sound = await soundIn(bytes); if (sound.problem) return sound;
  mkdirSync(join(HOME, 'made'), { recursive: true }); const folder = mkdtempSync(join(HOME, 'made', 'heard-'));
  try {
    const audio = join(folder, 'sound.wav'); writeFileSync(audio, sound.bytes); say(`${by.name} listens to ${name}`); now({ doing: `listening to ${name}, with ${by.name}` });
    const [out] = await withoutModel(() => generate(by.entry, { audio: [audio] }, folder, all.limits.make_minutes, by.name));
    const said = { text: readFileSync(out, 'utf8').trim().slice(0, WORDS), seconds: sound.seconds, cut: sound.cut };
    mkdirSync(taskFolder(number), { recursive: true }); writeFileSync(file, JSON.stringify({ ...kept, [key]: said }, null, 2)); return said;
  } catch (e) { if (e instanceof HostFailure || !(e instanceof Stop)) throw e; return { problem: e.message.slice(0, 400) }; } finally { rmSync(folder, { recursive: true, force: true }); }
};
// What a session is told of it. A transcriber writes words, and says nothing of a tune or a noise.
export const sayHeard = (r, by = settings().use.transcript) => `${r.seconds > 0 ? `${r.seconds.toFixed(1)} s` : 'a sound'}${r.cut ? `, of which the first ${MINUTES} minutes were heard` : ''}. ${r.text ? `The words that ${by} heard in it, which may be wrong in places:` : `${by} heard no word in it.`} Nobody here can tell its music or its noises`;

// --- what a person gave -----------------------------------------------------------------------------
const SHOWS = 'These are the beginning, the middle and the end of a film that comes with a request. Say what it shows, what happens between them, every word written in it, and what looks wrong.';
const filmed = async (number, bytes, name) => {
  const r = seer() === null ? { problem: 'no model that sees is at hand now' } : await picturesIn(bytes, name); const seen = r.pictures ? await told(number, r.pictures, SHOWS) : r; const sound = await heard(number, bytes, name);
  return { text: [`## What it shows${r.says ? `, from ${r.says}` : ''}\n${seen.problem ? `Nobody saw it: ${seen.problem}.` : seen.answer}`, `## What is said in it\n${sound.silent ? 'It holds no sound.' : sound.problem ? `Nobody heard it: ${sound.problem}.` : `${sayHeard(sound)}.\n\n${sound.text}`}`].join('\n\n') };
};
// Each thing that was given, as words, read by the model made for its kind. Stops with what the session does not support: nothing is
// done with a request of which a part was not read. `shown`: the names of the pictures that came with it.
export const readGiven = async (project, number, list = [], shown = [], { film = false } = {}) => {
  const sent = [...list, ...shown.map((name) => ({ name, sense: 'picture' }))]; const no = notSupported(film ? forFilm(sent) : sent); if (no) stop(`${no}\n${ELSE}`);
  const all = []; for (const g of await wordsGiven(project, list)) {
    const sense = senseOf(g.format); if (sense === 'film') { const { problem, ...rest } = g; all.push({ ...rest, ...await filmed(number, bytesOf(project, g.id), `${g.name}.${g.format}`) }); continue; }
    if (sense !== 'sound') { all.push(g); continue; } const r = await heard(number, bytesOf(project, g.id), g.name);
    if (r.problem) all.push({ ...g, problem: r.problem }); else { const { problem, ...rest } = g; all.push({ ...rest, text: `${sayHeard(r)}.\n\n${r.text}` }); }
  }
  const scans = all.filter((g) => g.format === 'pdf' && g.text === undefined && /holds no words/.test(g.problem ?? '')); const blind = notSupported(scans.map((g) => ({ name: g.name, sense: 'scan' }))); if (blind) stop(`${blind}\n${ELSE}`);
  return all;
};
