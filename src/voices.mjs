// THE VOICES OF PEOPLE: a voice that was recorded, which a model that clones then lends to new words.
//
//   ~/.peer/voices/<name>/voice.json    what it is like, the words of the recording, who agreed to it
//                        /<hash>.wav    the recording, written again by Peer
//
// Only whoever holds this computer adds one, in a terminal, and says who agreed: no request, no model and no page can. What is made
// with it carries the marks of any other generated sound, and the file beside it says whose voice it is.

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { settings } from './ask.mjs';
import { HOME, stop } from './config.mjs';
import { wordsHeard, soundIn } from './heard.mjs';
import { say } from './host.mjs';
import { takes } from './rules.mjs';
import { secretIn } from './trust.mjs';

const ROOT = join(HOME, 'voices'); const NAME = /^[a-z][a-z0-9-]{1,39}$/; const LEAST = 3; const MOST = 30; const RATE = 24_000;
const readOne = (name) => { try { const v = JSON.parse(readFileSync(join(ROOT, name, 'voice.json'), 'utf8')); const file = join(ROOT, name, v.file); return existsSync(file) ? { ...v, name, path: file } : null; } catch { return null; } };
export const keptVoices = () => (existsSync(ROOT) ? readdirSync(ROOT).filter((n) => NAME.test(n)).sort().map(readOne).filter(Boolean) : []);
const lent = (project) => keptVoices().filter((v) => !v.project || v.project === project);
// Whether this model lends a recorded voice to new words.
export const clones = (entry) => Boolean(entry?.with_voice) || Boolean(entry && takes(entry, 'voice_sample'));
// → the names that a work of this project may choose, each with a few words on it: those of the model, then those of people.
export const voicesFor = (entry, project) => ({ ...entry?.voices, ...(clones(entry) ? Object.fromEntries(lent(project).map((v) => [v.name, `${v.about ? `${v.about}, ` : ''}the cloned voice of a person who agreed`])) : {}) });
const personal = (entry, name, project) => (clones(entry) ? lent(project).find((v) => v.name === name) : undefined);
// What a generator gets for a name: the recording and its words, or the name itself when the model knows it.
export const voiceValues = (entry, name, project) => { if (name === undefined) return {}; const v = personal(entry, name, project); return v ? { voice_sample: v.path, voice_words: v.words } : { voice: name }; };
// Said beside what is made with it, or null for a voice that is nobody's.
export const whoseVoice = (entry, name, project) => { const v = name !== undefined && personal(entry, name, project); return v ? `"${v.name}" is the cloned voice of a person. Who agreed: ${v.consent}` : null; };

// --- the command ------------------------------------------------------------------------------------
const plain = (text, most, what) => { const t = String(text ?? '').replace(/[\p{C}\s]+/gu, ' ').trim(); if (t.length > most) stop(`${what}: ${most} characters at most`); if (secretIn(t)) stop(`${what} holds what looks like a secret`); return t; };
export const addVoice = async (name, file, { consent, words, about, project } = {}) => {
  if (!NAME.test(name ?? '')) stop('a voice has a name in lower-case letters, digits and dashes, such as ana');
  if (!file) stop('usage: peer voice add <name> <recording> --consent "<who agreed, and when>" [--words "<what is said in it>"] [--about "<what it is like>"]');
  const all = settings(); if (Object.values(all.models).some((m) => Object.hasOwn(m.voices ?? {}, name))) stop(`"${name}" is already a voice of a model`);
  const agreed = plain(consent, 300, '--consent'); if (agreed.length < 4) stop('whose voice is it, and did they agree? Say it: --consent "mine", or --consent "Ana Diaz, in writing, 3 May 2026". Without that agreement, do not clone it');
  const at = resolve(file); if (!statSync(at, { throwIfNoEntry: false })?.isFile()) stop(`no recording at ${file}`); if (readOne(name)) stop(`there is already a voice "${name}": peer voice remove ${name}`);
  const sound = await soundIn(readFileSync(at), { rate: RATE, most: MOST }); if (sound.problem) stop(`${basename(file)}: ${sound.problem}`);
  if (sound.seconds < LEAST || sound.seconds > MOST + 0.5) stop(`${basename(file)} lasts ${sound.seconds.toFixed(1)} s: a clean recording of ${LEAST} to ${MOST} seconds is needed, one person, no music`);
  let said = plain(words, 2000, '--words');
  if (!said) { const r = await wordsHeard(sound.bytes, basename(file)); if (r.problem) stop(`the words of the recording are needed, exactly as they are said: --words "…" (nobody could hear them here: ${r.problem})`); said = plain(r.text, 2000, 'what was heard'); if (!said) stop('no word was heard in it: --words "…"'); say(`heard in it: "${said}". If a word is wrong, remove this voice and add it again with --words`); }
  mkdirSync(ROOT, { recursive: true, mode: 0o700 }); const fresh = mkdtempSync(join(ROOT, '.new-')); const sha256 = createHash('sha256').update(sound.bytes).digest('hex'); const kept = `${sha256.slice(0, 16)}.wav`;
  const like = plain(about, 200, '--about');
  writeFileSync(join(fresh, kept), sound.bytes, { mode: 0o600 }); writeFileSync(join(fresh, 'voice.json'), `${JSON.stringify({ file: kept, sha256, seconds: sound.seconds, words: said, ...(like ? { about: like } : {}), ...(project ? { project } : {}), consent: agreed, at: new Date().toISOString() }, null, 2)}\n`, { mode: 0o600 });
  renameSync(fresh, join(ROOT, name)); const model = all.models[all.use.voice];
  say(`the voice "${name}" is kept on this computer${project ? `, for ${project} alone` : ''}${clones(model) ? `: peer make voice "…" --voice ${name}` : `. ${all.use.voice ?? 'No voice model'} does not clone: choose one whose entry has "with_voice"`}`);
};
export const removeVoice = (name) => { if (!NAME.test(name ?? '') || !existsSync(join(ROOT, name))) stop(`no voice "${name}": peer voice`); rmSync(join(ROOT, name), { recursive: true, force: true }); say(`the voice "${name}" is gone. What was already made with it stays where it is`); };
export const voiceCommand = ([action, name, file, ...more], options) => {
  if (action === 'add' && more.length === 0) return addVoice(name, file, options); if (action === 'remove' && name && !file) return removeVoice(name); if (action) return stop('usage: peer voice [add <name> <recording> --consent "<who agreed>" | remove <name>]');
  const all = settings(); const entry = all.models[all.use.voice]; const mine = keptVoices();
  const list = (o) => Object.entries(o).map(([n, v]) => `  ${n.padEnd(16)}${v}`);
  return console.log([`those of ${all.use.voice ?? 'no voice model'}`, ...list(entry?.voices ?? {}), '', `those of people${clones(entry) ? '' : ', which this model cannot lend: its entry has no "with_voice"'}`,
    ...(mine.length > 0 ? mine.map((v) => `  ${v.name.padEnd(16)}${v.about ? `${v.about}, ` : ''}${v.seconds.toFixed(1)} s${v.project ? `, for ${v.project} alone` : ''}. Who agreed: ${v.consent}`) : ['  none: peer voice add <name> <recording> --consent "<who agreed, and when>"'])].join('\n'));
};
