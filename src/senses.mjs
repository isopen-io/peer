// WHAT A SESSION OF THIS COMPUTER CAN READ, and by which model. A kind of file goes to a model made for it: words to the one that
// writes, pictures, pages and films to one that sees, sounds to one that listens. Where there is none, the person is told that this
// session does not support that kind, before anything is done with it: nothing works on a file that nobody has read.

import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';
import { resolveAgent } from './agents.mjs';
import { settings, textAgent } from './ask.mjs';
import { localEntry, PATH } from './host.mjs';
import { DEFAULT_MODEL, takes } from './rules.mjs';

const PICTURES = ['png', 'jpg', 'jpeg', 'webp']; export const FILMS = ['mp4', 'mov', 'webm']; export const SOUNDS = ['mp3', 'wav', 'm4a', 'flac', 'ogg'];
// → 'picture', 'film', 'sound', or null for what is read as words
export const senseOf = (format) => (PICTURES.includes(format) ? 'picture' : FILMS.includes(format) ? 'film' : SOUNDS.includes(format) ? 'sound' : null);
export const MANY = { picture: 'pictures', film: 'films', sound: 'sounds', scan: 'pages that are pictures' };

// The first program that a command of the catalogue starts and that is not on this computer, or null. What cannot be told is not said.
const SHELL = ['echo', 'printf', 'test', 'true', 'set', 'export', 'exec', 'if', 'for', 'while', 'case', '.', ':'];
export const missingProgram = (command) => {
  const own = (p) => (p.startsWith('~/') ? join(homedir(), p.slice(2)) : p); let at = null;
  for (const piece of /["';|`$(\n]/.test(command) ? [command.split(/["';|`$(\n]|&&/)[0]] : command.split('&&')) {
    const words = piece.trim().split(/\s+/); while (/^[A-Za-z_]\w*=\S*$/.test(words[0])) words.shift(); const [first = '', to = ''] = words;
    if (first === 'cd') { at = resolve(at ?? '/', own(to)); if (!existsSync(at)) return to; continue; }
    if (!/^[\w./~+-]+$/.test(first) || SHELL.includes(first)) continue; const path = own(first);
    if (path.includes('/')) { if ((path.startsWith('/') || at) && !existsSync(resolve(at ?? '/', path))) return first; } else if (!PATH.split(delimiter).some((d) => existsSync(join(d, first)) || existsSync(join(d, `${first}.exe`)))) return first;
  }
  return null;
};
// → what a model of the catalogue lacks to run here, in words, or null
export const lackOf = (name, entry) => { const program = entry?.run && missingProgram(entry.run); return program ? `${name} is not installed here (${program})${entry.install ? `. Install it: ${entry.install}` : ''}` : null; };

// `use.vision` first, then whoever writes, then the model that Peer comes with, where Peer serves the one that writes: a computer whose
// models are all elsewhere may not have it. → their names, the nearest choice first
const agentOf = (all, name) => { try { return textAgent(all, name); } catch { return null; } };
export const thatSee = (all) => { const writes = agentOf(all, all.use.text); return [...new Set([all.use.vision, all.use.text, writes && localEntry(writes) && DEFAULT_MODEL])].filter((n) => n && agentOf(all, n)?.vision); };
// The one that reads the request and plans may see where no other does: what it read, it writes for those that follow.
const planner = (all) => {
  const step = all.flow?.[0]; if (!step || (!step.model && !all.agents[step.agent]?.model && !all.agents[step.agent]?.url)) return null;
  try { const a = resolveAgent(step.agent, step.model ? { ...all, agents: { ...all.agents, [step.agent]: { ...all.agents[step.agent], model: step.model } } } : all); return a.vision ? a.entry ?? a.model : null; } catch { return null; }
};
// Two models listen: one writes the words that are said, one tells noises and music. → { name, entry } of each, or { why }
const earOf = (all, kind, why) => {
  const name = all.use[kind]; if (!name) return { why };
  const entry = Object.hasOwn(all.models, name) ? all.models[name] : null; if (entry?.kind !== kind) return { why: `use.${kind} names "${name}", which is no ${kind} model of the catalogue` };
  const lack = lackOf(name, entry); return lack ? { why: lack } : { name, entry };
};
export const listener = (all) => earOf(all, 'transcript', 'no model that listens is chosen here: peer config set use.transcript whisper');
export const describer = (all) => earOf(all, 'listen', 'no model that tells noises and music is chosen here: peer config set use.listen qwen2-audio');
const OPENS = () => (missingProgram('ffmpeg') ? 'ffmpeg, which opens them, is not on this computer' : null);
// → for each kind of file, { by: the model that reads it } or { why: nobody does }
export const readers = (all = settings()) => {
  const [eyes = planner(all)] = thatSee(all); const words = listener(all); const noises = describer(all); const ears = words.why ? noises : words; const picture = eyes ? { by: eyes } : { why: 'no model that sees is chosen here. Describe one with "vision: true", then: peer config set use.vision <its name>' };
  return { picture, scan: picture, film: eyes && OPENS() ? { why: OPENS() } : picture, sound: ears.why ? { why: words.why } : OPENS() ? { why: OPENS() } : { by: ears.name } };
};
// `files`: [{ name, format }], or { name, sense }. → what the person is told, or null when each has its reader
export const notSupported = (files, all = settings()) => {
  const by = readers(all); const lost = Object.keys(MANY).map((sense) => [sense, files.filter((f) => (f.sense ?? senseOf(f.format)) === sense).map((f) => f.name)]).filter(([sense, names]) => names.length > 0 && by[sense].why);
  return lost.length === 0 ? null : lost.map(([sense, names]) => `This session does not support ${MANY[sense]} (${names.slice(0, 5).join(', ')}${names.length > 5 ? `, and ${names.length - 5} more` : ''}): ${by[sense].why}.`).join('\n');
};
// In a film, a picture is also what a shot starts from: the generator that opens it is a reader too, and nobody has to see it.
export const forFilm = (files, all = settings()) => (['image', 'video'].some((k) => { const m = all.models?.[all.use[k]]; return m && takes(m, 'image') && !lackOf(all.use[k], m); }) ? files.filter((f) => (f.sense ?? senseOf(f.format)) !== 'picture') : files);
// What to do about it, for whoever has just sent them.
export const ELSE = 'Choose such a model and send it again, or ask without this file.';
// Beside a task, only the model in memory answers: a file that another one reads waits for the loop, between two steps.
export const needsAnother = (given, pictures, all = settings()) => given.some((g) => ['sound', 'film'].includes(senseOf(g.format))) || (pictures.length > 0 && !agentOf(all, all.use.text)?.vision);

// What `peer models` says of it.
export const sayReaders = (all) => {
  const by = readers(all); const one = (sense, what) => `  ${what.padEnd(34)}${by[sense].by ?? `not supported: ${by[sense].why}`}`;
  return ['a session here reads', `  ${'words, Office files, PDF'.padEnd(34)}${all.use.text}`, one('picture', 'pictures, and pages as they look'), one('film', 'films, in three pictures'), one('sound', 'sounds: a model for one of these'), ...(by.sound.by ? [[listener(all), 'what is said in them'], [describer(all), 'their noises and their music']].map(([m, what]) => `    ${what.padEnd(32)}${m.name ?? `nobody: ${m.why}`}`) : [])].join('\n');
};
