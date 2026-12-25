// MEDIA IN A TASK: the plan asks for a picture, a sound or a film with a list, and Peer makes them.
//
// An agent never starts a generator and never names one: it says what it needs, where, and in which words. Where files
// may go is the project's choice, which model makes them is this machine's, and the person approves the list.

import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { HOME, stop } from './config.mjs';
import { now, policy, project, say, tryGit, withoutModel } from './host.mjs';
import { generate } from './make.mjs';
import { mark, measure, needFfmpeg } from './media.mjs';
import { ignoredSettings, languageName, protectedPaths } from './rules.mjs';
import { assetProblems, framesFor, judge, plain, plainLines, refusals, seedFor } from './studio-rules.mjs';

const hash = (x) => createHash('sha256').update(x).digest('hex');
const MB = 1024 ** 2;
const TRIES = 3;

// What this project lets a task ask for, with the models chosen for it here. Null when it accepts nothing.
export const mediaFor = () => {
  const { assets } = project(); const all = policy();
  if (!assets) return null;
  const made = Object.fromEntries(assets.kinds.map((kind) => [kind, all.use[kind]]).filter(([, name]) => name).map(([kind, name]) => [kind, { name, ...all.models[name] }]));
  return Object.keys(made).length === 0 ? null : { ...assets, made };
};
export const offer = ({ paths, made, max_mb: most }) => `If the change needs new media, such as ${Object.keys(made).join(', ')}, do not draw it, download it or leave a placeholder: ask for it. Write \`.peer-task/assets.json\`, a list of 1 to 12:
[{"path": "…", "kind": "…", "words": "…"}]
- "kind" and the end of "path": ${Object.entries(made).map(([kind, m]) => `${kind} (.${m.file})`).join(', ')}. "path" must match one of: ${paths.join(', ')}. ${most} MB at most.
- "words" describe the result to a generator, in English; for a voice, they are the words to say, in their own language, with "language" such as "fr".
- image and video: "width" and "height", multiples of 64. video, music and sound: "seconds".
Name these files in the plan, and say what uses them. Peer makes them before the tests. Without such a need, write no list.`;

export const readList = (text, media) => {
  let list; try { list = JSON.parse(text); } catch { return { problem: '`.peer-task/assets.json` is not JSON.' }; }
  if (Array.isArray(list) && list.length === 0) return { list };
  const wrong = assetProblems(list, { paths: media.paths, extensions: Object.fromEntries(Object.entries(media.made).map(([k, m]) => [k, m.file])) });
  if (wrong.length === 0) wrong.push(...protectedPaths(list.map((a) => a.path), project().protected).map((p) => `${p}: only a human changes this file`));
  return wrong.length > 0 ? { problem: `\`.peer-task/assets.json\` is refused:\n- ${wrong.slice(0, 20).join('\n- ')}` } : { list };
};
const named = (list, media) => list.map((a) => ({ ...a, model: media.made[a.kind].name }));
// It covers the words, the places and the model of each file: any other list is another approval.
export const listHash = (list, media) => hash(JSON.stringify(named(list, media))).slice(0, 12);
const exists = (p) => tryGit('cat-file', '-e', `HEAD:${p}`).code === 0;
export const sayList = (list, media) => named(list, media).map((a) => `${a.kind} ${a.path}${exists(a.path) ? ' (REPLACES the one there)' : ''}, with ${a.model}: ${plain(a.words)}`);

// --- making them ------------------------------------------------------------------------------------
const valuesOf = ({ kind, words, width, height, seconds, language }) => ({
  prompt: kind === 'voice' ? plainLines(words).trim() : plain(words),
  ...(['image', 'video'].includes(kind) ? { width: width ?? 1024, height: height ?? (kind === 'video' ? 576 : 1024) } : {}),
  ...(seconds === undefined ? {} : { seconds }), ...(kind === 'video' ? { fps: 24, frames: framesFor(seconds, 24) } : {}),
  ...(kind === 'voice' && language ? { language, language_name: languageName(language) } : {}),
});
// `folder` is the task's: what is made stays there, so an interruption makes nothing twice.
export const makeAssets = async (list, media, folder) => {
  needFfmpeg();
  mkdirSync(folder, { recursive: true });
  const minutes = policy().limits.make_minutes; const file = join(folder, 'made.json');
  const kept = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
  const save = () => writeFileSync(file, JSON.stringify(kept, null, 2));
  const jobs = list.map((a) => { const model = media.made[a.kind]; const values = valuesOf(a); const { kind, model: id, run, options, config } = model; return { ...a, model, values, key: hash(JSON.stringify([kind, id, run, options, config, values])).slice(0, 16) }; });
  const ready = ({ key }) => { const k = kept[key]; return Boolean(k?.file) && existsSync(join(folder, k.file)) && hash(readFileSync(join(folder, k.file))) === k.sha256; };
  // One model after the other, so that each is loaded once.
  const left = jobs.filter((j) => !ready(j)).sort((a, b) => (a.model.name < b.model.name ? -1 : a.model.name > b.model.name ? 1 : 0));
  const one = async ({ path, kind, model, values, key }) => {
    let why = [];
    for (let i = 0; i < TRIES; i += 1) {
      // A take that was refused is not made again, even after a stop.
      const n = kept[key]?.refused ?? 0; const seed = seedFor(1, n);
      say(`${path} with ${model.name}${n > 0 ? `, take ${n + 1}` : ''}`); now({ doing: `making ${path} with ${model.name}` });
      mkdirSync(join(HOME, 'made'), { recursive: true });
      const at = mkdtempSync(join(HOME, 'made', `${kind}-`)); const lyrics = join(at, 'lyrics.txt'); writeFileSync(lyrics, '[Instrumental]\n');
      const given = { ...values, seed, ...(kind === 'music' ? { lyrics } : {}) };
      const [from] = await generate(model, given, at, minutes, model.name);
      const m = measure(from); why = refusals(judge(kind, m, { ...values, told: !ignoredSettings(model, given).includes('seconds') }));
      if (why.length === 0) {
        mark(from);
        const size = statSync(from).size;
        if (size > media.max_mb * MB) stop(`${path} weighs ${(size / MB).toFixed(1)} MB, ${media.max_mb} at most (assets.max_mb in project.yaml). The file: ${from}`);
        const name = `${key}${extname(from)}`; copyFileSync(from, join(folder, name));
        kept[key] = { file: name, sha256: hash(readFileSync(join(folder, name))), seed, ignored: ignoredSettings(model, given), when: new Date().toISOString() };
        save(); rmSync(at, { recursive: true, force: true });
        return;
      }
      say(`refused: ${why.join(' · ')}`);
      kept[key] = { refused: n + 1 }; save();
    }
    stop(`no take of ${path} passes the checks: ${why.join(' · ')}\nChange its words, or choose another model for it`);
  };
  const go = async () => { for (const j of left) if (!ready(j)) await one(j); };
  if (left.length > 0) await withoutModel(go);
  return jobs.map(({ path, kind, words, model, key }) => ({ path, kind, words, name: model.name, model: model.model, license: model.license, seed: kept[key].seed, sha256: kept[key].sha256, from: join(folder, kept[key].file) }));
};
