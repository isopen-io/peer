// THE GENERATORS: a picture, a film, a song, a sound, a voice, a 3D object or a diagram, made on this Mac.
//
// A generator is a program the user installed, described by its command in peer.yaml. Only the user starts one:
// no agent can, because it runs outside the sandbox. A diagram is text, so the text model may write it.

import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { resolveAgent } from './agents.mjs';
import { HOME, machine, stop } from './config.mjs';
import { onHost, P, policy, say, serve, withoutModel } from './host.mjs';
import { DEFAULT_MODEL, fill, FROM_SOUND, isMedia, mermaidIn, MODEL_KINDS, placeholdersIn, templateFor } from './rules.mjs';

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
  if (!(await serve(agent))) stop('the model does not answer: "peer logs engine"');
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
  const r = await onHost(shell, { cwd: folder, minutes, trace });
  const missing = (r.code === 127 || /no such file|can't cd/i.test(r.output)) && model.install ? `\nInstall it: ${model.install}` : '';
  if (r.code !== 0) stop(`the generator failed (code ${r.code}): ${r.output.trim().slice(-1500)}${missing}`);
  const files = readdirSync(folder, { recursive: true }).map(String).filter((f) => extname(f) === `.${model.file}`).sort().map((f) => join(folder, f));
  if (files.length === 0) stop(`the generator wrote no .${model.file} file: ${trace}`);
  const wrong = files.find((f) => !isMedia(model.kind, readFileSync(f)));
  if (wrong) stop(`${wrong} does not hold ${model.kind}`);
  return files;
};

export const make = async (kind, prompt, { name, out, seed, lyrics } = {}) => {
  const all = settings();
  if (['text', ...FROM_SOUND].includes(kind) || !MODEL_KINDS.includes(kind)) stop(`kind: ${MODEL_KINDS.filter((k) => !['text', ...FROM_SOUND].includes(k)).join(', ')}`);
  if (!prompt) stop('describe what you want between quotes');
  if (seed !== undefined && !/^\d{1,9}$/.test(seed)) stop('--seed: a number of at most nine digits');
  if (lyrics && !existsSync(lyrics)) stop(`no lyrics at ${lyrics}`);
  const chosen = name ?? all.use[kind] ?? stop(`no ${kind} model yet: describe one in "models", then peer config set use.${kind} <name>`);
  const model = chosen === DEFAULT_MODEL ? { kind: 'text', model: all.engine.model } : all.models[chosen] ?? stop(`unknown model "${chosen}": "peer models"`);
  const written = kind === 'diagram' && model.kind === 'text';
  if (model.kind !== kind && !written) stop(`${chosen} makes ${model.kind}, not ${kind}`);
  const extension = written ? 'mmd' : model.file;
  const target = resolve(out ?? `${kind}-${new Date().toISOString().slice(0, 19).replace(/\D/g, '')}.${extension}`);
  if (extname(target) !== `.${extension}`) stop(`--out: ${chosen} writes .${extension} files`);
  const values = { prompt, seed: seed ?? String(Math.floor(Math.random() * 1e9)) };
  // Told where it comes from: which model, under which licence, from which words. It can be made again.
  const keep = (file, content) => {
    if (existsSync(file)) stop(`${file} already exists`);
    content(file);
    writeFileSync(`${file}.json`, `${JSON.stringify({
      kind, name: chosen, model: model.model, license: model.license, command: model.run, ...values, ...(lyrics ? { lyrics: readFileSync(lyrics, 'utf8') } : {}),
      project: P?.name, part: P?.part, made: new Date().toISOString(), sha256: createHash('sha256').update(readFileSync(file)).digest('hex'),
    }, null, 2)}\n`);
    say(`${kind}: ${file}`);
  };
  if (existsSync(target)) stop(`${target} already exists`);
  if (!existsSync(dirname(target))) stop(`no folder ${dirname(target)}`);
  say(`${kind} with ${chosen}${model.license ? ` (${model.license})` : ''}`);
  if (written) { const text = await diagram(all, chosen, prompt); keep(target, (f) => writeFileSync(f, text)); return; }
  mkdirSync(join(HOME, 'made'), { recursive: true });
  const folder = mkdtempSync(join(HOME, 'made', `${kind}-`));
  writeFileSync(join(folder, 'lyrics.txt'), lyrics ? readFileSync(lyrics) : '[Instrumental]\n');
  const files = await withoutModel(() => generate(model, { ...values, lyrics: join(folder, 'lyrics.txt') }, folder, all.limits.make_minutes, chosen));
  files.forEach((f, i) => keep(numbered(target, i), (to) => copyFileSync(f, to)));
  rmSync(folder, { recursive: true, force: true });
};

// Loads a text model and has it answer once: the moment to download it, rather than during a task.
export const tryModel = async (name) => {
  const all = settings(); const model = all.models[name];
  if (name !== DEFAULT_MODEL && model?.kind !== 'text') stop(model ? `${name} makes ${model.kind}: peer make ${model.kind} "…" --model ${name}` : `unknown model "${name}": "peer models"`);
  if (!(await serve(textAgent(all, name), { minutes: 240 }))) stop('the model does not answer: "peer logs engine"');
  say(`${name} answers`);
};

export const listModels = () => {
  const m = machine();
  const chosen = (use) => MODEL_KINDS.filter((k) => use?.[k]).map((k) => `${k} ${use[k]}`).join(' · ');
  console.log(`${DEFAULT_MODEL.padEnd(16)}${'text'.padEnd(12)}${m.engine.model}`);
  Object.entries(m.models).forEach(([name, x]) => console.log(`${name.padEnd(16)}${x.kind.padEnd(12)}${x.model ?? x.run.split('\n')[0].slice(0, 80)}${x.license ? `\n${' '.repeat(28)}${x.license}` : ''}${x.install ? `\n${' '.repeat(28)}install: ${x.install}` : ''}`));
  console.log(`\nused everywhere   ${chosen(m.use)}`);
  Object.entries(m.projects).forEach(([name, p]) => {
    if (p.use) console.log(`${name}   ${chosen(p.use)}`);
    (p.parts ?? []).forEach((x) => console.log(`${name}, ${x.part}   ${chosen(x.use) || 'its own agents'}`));
  });
};
