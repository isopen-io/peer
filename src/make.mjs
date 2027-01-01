// THE GENERATORS: a picture, a film, a song, a sound, a voice or a 3D object, made on this computer.
//
// A generator is a program the user installed, described by its command in peer.yaml. No agent starts
// one, because it runs outside the sandbox: a task asks for media with a list that Peer reads (assets.mjs).
// A document, a workbook or a diagram is text, so the text model writes it: write.mjs.

import { createHash } from 'node:crypto';
import { constants, copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { settings, textAgent } from './ask.mjs';
import { HOME, stop } from './config.mjs';
import { DOCUMENT_KINDS, documentNamed } from './documents.mjs';
import { marksOf, needMarks, putMarks } from './marks.mjs';
import { isMarked } from './media.mjs';
import { now, onHost, P, run, say, serve, withoutModel } from './host.mjs';
import { DEFAULT_MODEL, fill, formatOf, FROM_FILE, glbProblem, isMedia, MODEL_KINDS, placeholdersIn, takes, templateFor } from './rules.mjs';
import { voicesFor, voiceValues, whoseVoice } from './voices.mjs';
import { planDocument, writeDocument } from './write.mjs';

const numbered = (file, i) => (i === 0 ? file : join(dirname(file), `${basename(file, extname(file))}-${i + 1}${extname(file)}`));

// The prompt goes to the shell quoted, and to a configuration file as a JSON string, which TOML and YAML read too.
export const commandFor = (model, values, folder, name = model.model ?? model.kind) => {
  const known = Object.fromEntries(Object.entries({ ...values, model: model.model ?? '', folder, out: join(folder, `result.${model.file}`), config: join(folder, 'generator.conf') }).filter(([, v]) => v !== undefined));
  const { run, options } = templateFor(model, values);
  // A setting this work does not give: "options" leaves such a piece out, a command cannot.
  for (const [key, text] of [[['with_image', 'with_voice'].find((k) => run === model[k]) ?? 'run', run], ['config', model.config]]) {
    const absent = placeholdersIn(text).find((p) => !Object.hasOwn(known, p));
    if (absent) stop(`models.${name}.${key} names {${absent}}, and this work gives no such value: write the piece that names it in models.${name}.options, which leaves it out`);
  }
  // Options go to the settings file when there is one, at the end of the command otherwise.
  const written = model.config && fill([model.config.trimEnd(), ...options, ''].join('\n'), Object.fromEntries(Object.entries({ ...known, seed: Number(known.seed) }).map(([k, v]) => [k, JSON.stringify(v)])), { quoted: false });
  return { shell: fill(model.config ? run : [run.trimEnd(), ...options].join(' '), known), config: written && { file: known.config, text: written } };
};

export const generate = async (model, values, folder, minutes, name) => {
  const { shell, config } = commandFor(model, values, folder, name);
  if (config) writeFileSync(config.file, config.text);
  const trace = join(folder, 'generator.log');
  say(`working; to follow it: tail -f ${trace}`);
  now({ log: trace });
  const r = await onHost(shell, { cwd: folder, minutes, trace });
  const missing = (r.code === 127 || /no such file|can't cd/i.test(r.output)) && model.install ? `\nInstall it: ${model.install}` : '';
  if (r.code !== 0) stop(`the generator failed (code ${r.code}): ${r.output.trim().slice(-1500)}${missing}`);
  const files = readdirSync(folder, { recursive: true }).map(String).filter((f) => extname(f) === `.${model.file}`).sort().map((f) => join(folder, f));
  if (files.length === 0) stop(`the generator wrote no .${model.file} file: ${trace}`);
  const wrong = files.find((f) => !isMedia(model.kind, readFileSync(f)));
  if (wrong) stop(`${wrong} does not hold ${model.kind}`);
  const broken = model.file === 'glb' && files.map((f) => [f, glbProblem(readFileSync(f))]).find(([, why]) => why);
  if (broken) stop(`${broken[0]}: ${broken[1]}`);
  return files;
};

// Everything that can be refused without the model, so that nobody waits an hour for the model to read it.
export const planMake = (kind, prompt, choices = {}) => {
  const { name, out, seed, lyrics, image, from: text, voice } = choices; const all = settings();
  // A program may draw the diagrams of this machine: it is then a generator like another.
  if (documentNamed(kind) && !(kind === 'diagram' && all.models[name ?? all.use.diagram]?.kind === 'diagram')) return planDocument(kind, prompt, choices);
  if (['text', ...FROM_FILE].includes(kind) || !MODEL_KINDS.includes(kind)) stop(`kind: ${[...new Set([...MODEL_KINDS.filter((k) => !['text', ...FROM_FILE].includes(k)), ...DOCUMENT_KINDS])].join(', ')}`);
  if (text !== undefined) stop(`--from is for ${DOCUMENT_KINDS.join(', ')}`);
  if (!prompt && !image) stop('describe what you want between quotes');
  if (seed !== undefined && !/^\d{1,9}$/.test(seed)) stop('--seed: a number of at most nine digits');
  if (lyrics && !existsSync(lyrics)) stop(`no lyrics at ${lyrics}`);
  const picture = image === undefined ? undefined : resolve(image);
  if (picture && !statSync(picture, { throwIfNoEntry: false })?.isFile()) stop(`no picture at ${image}`);
  const shown = picture && readFileSync(picture);
  if (picture && !isMedia('image', shown)) stop(`${image} is not a png, jpg or webp picture`);
  const chosen = name ?? all.use[kind] ?? stop(`no ${kind} model yet: describe one in "models", then peer config set use.${kind} <name>`);
  const model = chosen === DEFAULT_MODEL ? { kind: 'text' } : all.models[chosen] ?? stop(`unknown model "${chosen}": "peer models"`);
  if (model.kind !== kind) stop(`${chosen} makes ${model.kind}, not ${kind}`);
  const from = takes(model, 'image');
  if (picture && !from) stop(`${chosen} has no place for a picture`);
  if (!picture && from && !model.with_image && placeholdersIn(model.run).includes('image')) stop(`${chosen} starts from a picture: --image <file>`);
  if (voice !== undefined) { if (kind !== 'voice') stop('--voice is for a voice'); const known = Object.keys(voicesFor(model, P?.name)); if (!known.includes(voice)) stop(`${chosen} has no voice "${voice}"${known.length > 0 ? ` (known: ${known.join(', ')})` : ''}: peer voice`); }
  const worded = takes(model, 'prompt');
  if (!prompt && worded) stop('describe what you want between quotes');
  const target = resolve(out ?? `${kind}-${new Date().toISOString().slice(0, 19).replace(/\D/g, '')}.${model.file}`);
  if (extname(target) !== `.${model.file}`) stop(`--out: ${chosen} writes .${model.file} files`);
  if (existsSync(target)) stop(`${target} already exists`);
  return { all, chosen, model, target, picture, shown, worded };
};
export const make = async (kind, prompt, choices = {}) => {
  const { seed, lyrics, voice } = choices;
  const plan = planMake(kind, prompt, choices); if (plan.document) return writeDocument(prompt, plan);
  const { all, chosen, model, target, picture, shown, worded } = plan;
  if (prompt && !worded) say(`${chosen} takes no words: yours are only kept beside the file`);
  const lent = voiceValues(model, voice, P?.name); const whose = whoseVoice(model, voice, P?.name); if (whose) say(whose);
  const values = { ...(prompt ? { prompt } : {}), seed: seed ?? String(Math.floor(Math.random() * 1e9)) };
  // Told where it comes from: which model, under which licence, from which words. It can be made again.
  // The mark goes in before the hash is taken. Without ffmpeg, a sound or a video gets none, and that is said.
  const layersOf = async (file, shown) => {
    if (!['image', 'video', 'music', 'sound', 'voice'].includes(kind)) return undefined;
    // Peer writes the metadata of a picture by itself: only the other layers, and the other kinds, take ffmpeg.
    if ((kind !== 'image' || marksOf(all).length > 0) && run('ffprobe', ['-version']).code !== 0) { say(`${shown} says nowhere that it is AI-generated: ffmpeg is missing, brew install ffmpeg`); return []; }
    const layers = await putMarks(file, { all });
    const metadata = isMarked(file);
    if (!metadata) say(`${shown}: no AI mark in its metadata, its format or its content did not allow it`);
    layers.forEach((l) => say(`${l.layer}, ${l.name}: ${l.detail}`));
    return [...(metadata ? [{ layer: 'metadata', state: 'found' }] : []), ...layers.map(({ layer, name: by, state }) => ({ layer, name: by, state }))];
  };
  const keep = async (file, content) => {
    if (existsSync(file)) stop(`${file} already exists`);
    // Marked aside: a mark that fails leaves no unmarked file under the name asked.
    const aside = join(dirname(file), `.${process.pid}-${basename(file)}`);
    let layers;
    try { content(aside); layers = await layersOf(aside, file); copyFileSync(aside, file, constants.COPYFILE_EXCL); } finally { rmSync(aside, { force: true }); }
    writeFileSync(`${file}.json`, `${JSON.stringify({
      ai_generated: true, ...(layers ? { marks: layers } : {}), kind, name: chosen, model: model.model, license: model.license, command: templateFor(model, { ...(picture ? { image: picture } : {}), ...lent }).run, ...values, ...(voice === undefined ? {} : { voice, ...(whose ? { cloned: whose } : {}) }), ...(picture ? { image: { file: basename(picture), format: formatOf(shown), sha256: createHash('sha256').update(shown).digest('hex') } } : {}), ...(lyrics ? { lyrics: readFileSync(lyrics, 'utf8') } : {}),
      project: P?.name, part: P?.part, made: new Date().toISOString(), sha256: createHash('sha256').update(readFileSync(file)).digest('hex'),
    }, null, 2)}\n`);
    say(`${kind}: ${file}`);
  };
  if (existsSync(target)) stop(`${target} already exists`);
  if (!existsSync(dirname(target))) stop(`no folder ${dirname(target)}`);
  say(`${kind} with ${chosen}${model.license ? ` (${model.license})` : ''}`);
  if (kind !== 'diagram' && kind !== '3d') await needMarks(all);
  mkdirSync(join(HOME, 'made'), { recursive: true });
  const folder = mkdtempSync(join(HOME, 'made', `${kind}-`));
  writeFileSync(join(folder, 'lyrics.txt'), lyrics ? readFileSync(lyrics) : '[Instrumental]\n');
  const files = await withoutModel(() => generate(model, { ...values, ...lent, ...(picture ? { image: picture } : {}), lyrics: join(folder, 'lyrics.txt') }, folder, all.limits.make_minutes, chosen));
  for (const [i, f] of files.entries()) await keep(numbered(target, i), (to) => copyFileSync(f, to));
  rmSync(folder, { recursive: true, force: true });
};

// Loads a text model and has it answer once: the moment to download it, rather than during a task.
export const tryModel = async (name) => {
  const all = settings(); const model = all.models[name];
  if (name !== DEFAULT_MODEL && model?.kind !== 'text') stop(model ? `${name} makes ${model.kind}: peer make ${model.kind} "…" --model ${name}` : `unknown model "${name}": "peer models"`);
  if (!(await serve(textAgent(all, name), { minutes: 240 }))) stop('the model does not answer: "peer logs engine"');
  say(`${name} answers`);
};
