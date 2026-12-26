// THE GENERATORS: a picture, a film, a song, a sound, a voice, a 3D object or a diagram, made on this Mac.
//
// A generator is a program the user installed, described by its command in peer.yaml. No agent starts
// one, because it runs outside the sandbox: a task asks for media with a list that Peer reads (assets.mjs). A diagram is text, so the text model may write it.

import { createHash } from 'node:crypto';
import { constants, copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { resolveAgent } from './agents.mjs';
import { HOME, hostFailure, machine, stop } from './config.mjs';
import { marksOf, needMarks, putMarks } from './marks.mjs';
import { isMarked } from './media.mjs';
import { now, onHost, P, run, policy, say, serve, withoutModel } from './host.mjs';
import { DEFAULT_MODEL, fill, formatOf, FROM_FILE, glbProblem, isMedia, mermaidIn, MODEL_KINDS, placeholdersIn, takes, templateFor } from './rules.mjs';

export const settings = () => (P ? policy() : machine());
export const textAgent = (all, name) => resolveAgent('make', { ...all, agents: { make: { model: name } } });
const numbered = (file, i) => (i === 0 ? file : join(dirname(file), `${basename(file, extname(file))}-${i + 1}${extname(file)}`));

// The prompt goes to the shell quoted, and to a configuration file as a JSON string, which TOML and YAML read too.
export const commandFor = (model, values, folder, name = model.model ?? model.kind) => {
  const known = Object.fromEntries(Object.entries({ ...values, model: model.model ?? '', folder, out: join(folder, `result.${model.file}`), config: join(folder, 'generator.conf') }).filter(([, v]) => v !== undefined));
  const { run, options } = templateFor(model, values);
  // A setting this work does not give: "options" leaves such a piece out, a command cannot.
  for (const [key, text] of [[run === model.with_image ? 'with_image' : 'run', run], ['config', model.config]]) {
    const absent = placeholdersIn(text).find((p) => !Object.hasOwn(known, p));
    if (absent) stop(`models.${name}.${key} names {${absent}}, and this work gives no such value: write the piece that names it in models.${name}.options, which leaves it out`);
  }
  // Options go to the settings file when there is one, at the end of the command otherwise.
  const written = model.config && fill([model.config.trimEnd(), ...options, ''].join('\n'), Object.fromEntries(Object.entries({ ...known, seed: Number(known.seed) }).map(([k, v]) => [k, JSON.stringify(v)])), { quoted: false });
  return { shell: fill(model.config ? run : [run.trimEnd(), ...options].join(' '), known), config: written && { file: known.config, text: written } };
};

// One question to a text model of the catalogue, and its answer.
export const ask = async (all, name, messages) => {
  const agent = textAgent(all, name);
  if (!(await serve(agent))) hostFailure('the model does not answer: "peer logs engine"');
  const r = await fetch(`${agent.url}/v1/chat/completions`, {
    method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer local' }, signal: AbortSignal.timeout(all.limits.agent_minutes * 60_000),
    body: JSON.stringify({ model: agent.model, messages }),
  }).then(async (x) => (x.ok ? x.json() : stop(`the model answered ${x.status}: ${(await x.text()).slice(0, 300)}`)));
  return r.choices?.[0]?.message?.content ?? '';
};
const diagram = async (all, name, prompt) => {
  const answer = await ask(all, name, [{ role: 'system', content: 'Answer with one valid Mermaid diagram in a ```mermaid block, and nothing else.' }, { role: 'user', content: prompt }]);
  return mermaidIn(answer) ?? stop('the model wrote no Mermaid diagram: ask again, or choose another model with --model');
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
export const planMake = (kind, prompt, { name, out, seed, lyrics, image } = {}) => {
  const all = settings();
  if (['text', ...FROM_FILE].includes(kind) || !MODEL_KINDS.includes(kind)) stop(`kind: ${MODEL_KINDS.filter((k) => !['text', ...FROM_FILE].includes(k)).join(', ')}`);
  if (!prompt && !image) stop('describe what you want between quotes');
  if (seed !== undefined && !/^\d{1,9}$/.test(seed)) stop('--seed: a number of at most nine digits');
  if (lyrics && !existsSync(lyrics)) stop(`no lyrics at ${lyrics}`);
  const picture = image === undefined ? undefined : resolve(image);
  if (picture && !statSync(picture, { throwIfNoEntry: false })?.isFile()) stop(`no picture at ${image}`);
  const shown = picture && readFileSync(picture);
  if (picture && !isMedia('image', shown)) stop(`${image} is not a png, jpg or webp picture`);
  const chosen = name ?? all.use[kind] ?? stop(`no ${kind} model yet: describe one in "models", then peer config set use.${kind} <name>`);
  const model = chosen === DEFAULT_MODEL ? { kind: 'text', model: all.engine.model } : all.models[chosen] ?? stop(`unknown model "${chosen}": "peer models"`);
  const written = kind === 'diagram' && model.kind === 'text';
  if (model.kind !== kind && !written) stop(`${chosen} makes ${model.kind}, not ${kind}`);
  const from = !written && takes(model, 'image');
  if (picture && !from) stop(`${chosen} has no place for a picture`);
  if (!picture && from && !model.with_image && placeholdersIn(model.run).includes('image')) stop(`${chosen} starts from a picture: --image <file>`);
  const worded = written || takes(model, 'prompt');
  if (!prompt && worded) stop('describe what you want between quotes');
  const extension = written ? 'mmd' : model.file;
  const target = resolve(out ?? `${kind}-${new Date().toISOString().slice(0, 19).replace(/\D/g, '')}.${extension}`);
  if (extname(target) !== `.${extension}`) stop(`--out: ${chosen} writes .${extension} files`);
  if (existsSync(target)) stop(`${target} already exists`);
  return { all, chosen, model, written, extension, target, picture, shown, worded };
};
export const make = async (kind, prompt, choices = {}) => {
  const { seed, lyrics } = choices;
  const { all, chosen, model, written, extension, target, picture, shown, worded } = planMake(kind, prompt, choices);
  if (prompt && !worded) say(`${chosen} takes no words: yours are only kept beside the file`);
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
      ai_generated: true, ...(layers ? { marks: layers } : {}), kind, name: chosen, model: model.model, license: model.license, command: picture && model.with_image ? model.with_image : model.run, ...values, ...(picture ? { image: { file: basename(picture), format: formatOf(shown), sha256: createHash('sha256').update(shown).digest('hex') } } : {}), ...(lyrics ? { lyrics: readFileSync(lyrics, 'utf8') } : {}),
      project: P?.name, part: P?.part, made: new Date().toISOString(), sha256: createHash('sha256').update(readFileSync(file)).digest('hex'),
    }, null, 2)}\n`);
    say(`${kind}: ${file}`);
  };
  if (existsSync(target)) stop(`${target} already exists`);
  if (!existsSync(dirname(target))) stop(`no folder ${dirname(target)}`);
  say(`${kind} with ${chosen}${model.license ? ` (${model.license})` : ''}`);
  if (written) { const text = await diagram(all, chosen, prompt); await keep(target, (f) => writeFileSync(f, text)); return; }
  if (kind !== 'diagram' && kind !== '3d') await needMarks(all);
  mkdirSync(join(HOME, 'made'), { recursive: true });
  const folder = mkdtempSync(join(HOME, 'made', `${kind}-`));
  writeFileSync(join(folder, 'lyrics.txt'), lyrics ? readFileSync(lyrics) : '[Instrumental]\n');
  const files = await withoutModel(() => generate(model, { ...values, ...(picture ? { image: picture } : {}), lyrics: join(folder, 'lyrics.txt') }, folder, all.limits.make_minutes, chosen));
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
