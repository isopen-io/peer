// MEDIA IN A TASK: the plan asks for a picture, a sound or a film with a list, and Peer makes them.
//
// An agent never starts a generator and never names one: it says what it needs, where, and in which words. Where files
// may go is the project's choice, which model makes them is this machine's, and the person approves the list.

import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { HOME, stop } from './config.mjs';
import { gitList, now, policy, project, remoteFailure, run, say, tryGit, withoutModel } from './host.mjs';
import { generate } from './make.mjs';
import { needMarks, putMarks } from './marks.mjs';
import { measure, needFfmpeg } from './media.mjs';
import { ignoredSettings, languageName, networkLoss, protectedPaths, takes } from './rules.mjs';
import { assetProblems, framesFor, judge, plain, plainLines, refusals, seedFor } from './studio-rules.mjs';

const hash = (x) => createHash('sha256').update(x).digest('hex');
const MB = 1024 ** 2;
const TRIES = 3;

// What this project lets a task ask for, with the models chosen for it here. Null when it accepts nothing.
export const mediaFor = () => {
  const { assets } = project(); const all = policy();
  if (!assets) return null;
  const made = Object.fromEntries(assets.kinds.map((kind) => [kind, all.use[kind]]).filter(([, name]) => name).map(([kind, name]) => [kind, { name, ...all.models[name] }]));
  // An object starts from a picture of the same list: without pictures here, none can be asked for.
  if (made['3d'] && takes(made['3d'], 'image') && !made.image) delete made['3d'];
  return Object.keys(made).length === 0 ? null : { ...assets, made };
};
export const offer = ({ paths, made, max_mb: most }) => `If the change needs new media, such as ${Object.keys(made).join(', ')}, do not draw it, download it or leave a placeholder: ask for it. Write \`.peer-task/assets.json\`, a list of 1 to 12:
[{"path": "…", "kind": "…", "words": "…"}]
- "kind" and the end of "path": ${Object.entries(made).map(([kind, m]) => `${kind} (.${m.file})`).join(', ')}. "path" must match one of: ${paths.join(', ')}. ${most} MB at most.
- "words" describe the result to a generator, in English; for a voice, they are the words to say, in their own language, with "language" such as "fr".
- image and video: "width" and "height", multiples of 64. video, music and sound: "seconds".${made['3d'] ? '\n- 3d: "image", the "path" of a picture of this same list that shows the whole object alone on a plain background: the object is made from it.' : ''}
Name these files in the plan, and say what uses them. Peer makes them before the tests. Without such a need, write no list.
When these files are ALL that is asked for, and no code, text or setting has to change, write \`MEDIA ONLY\` on the first line of the plan, and one line for each criterion that says which file meets it. There is then no test and no code: the files themselves are judged. If anything else has to change, do not write it.`;

export const readList = (text, media) => {
  let list; try { list = JSON.parse(text); } catch { return { problem: '`.peer-task/assets.json` is not JSON.' }; }
  if (Array.isArray(list) && list.length === 0) return { list };
  const wrong = assetProblems(list, { paths: media.paths, extensions: Object.fromEntries(Object.entries(media.made).map(([k, m]) => [k, m.file])), pictured: Object.keys(media.made).filter((k) => k === '3d' && takes(media.made[k], 'image')) });
  if (wrong.length === 0) wrong.push(...protectedPaths(list.map((a) => a.path), project().protected).map((p) => `${p}: only a human changes this file`));
  return wrong.length > 0 ? { problem: `\`.peer-task/assets.json\` is refused:\n- ${wrong.slice(0, 20).join('\n- ')}` } : { list };
};
const named = (list, media) => list.map((a) => ({ ...a, model: media.made[a.kind].name }));
// It covers the words, the places and the model of each file: any other list is another approval.
export const listHash = (list, media) => hash(JSON.stringify(named(list, media))).slice(0, 12);
const exists = (p) => tryGit('cat-file', '-e', `HEAD:${p}`).code === 0;
export const sayList = (list, media) => named(list, media).map((a) => `${a.kind} ${a.path}${exists(a.path) ? ' (REPLACES the one there)' : ''}, with ${a.model}${a.image ? `, from ${a.image}` : ''}: ${plain(a.words)}`);

// --- Git LFS ----------------------------------------------------------------------------------------
// The project says which paths it keeps there, in .gitattributes, which no agent may change. Git's own settings, written once
// by "git lfs install", put a pointer in the commit and the file aside. Peer runs no hook, so it sends that file itself.
const filtersOf = (paths) => { const said = paths.length === 0 ? [] : gitList('check-attr', '-z', 'filter', '--', ...paths); return new Map(paths.map((p, i) => [p, said[i * 3 + 2]])); };
export const inLfs = (paths) => { const filters = filtersOf(paths); return paths.filter((p) => filters.get(p) === 'lfs'); };
const lfsReady = () => tryGit('config', 'filter.lfs.clean').code === 0;
export const storeProblem = (paths) => {
  const filters = filtersOf(paths); const other = paths.filter((p) => !['lfs', 'unspecified', 'unset'].includes(filters.get(p)));
  if (other.length > 0) return `${other.join(', ')} goes through a filter of git that Peer does not know: make the file with "peer make", commit it, then ask for the rest`;
  if (inLfs(paths).length === 0) return null;
  if (run('git', ['lfs', 'version']).code !== 0) return `${inLfs(paths).join(', ')} belongs to Git LFS, which is not installed here: brew install git-lfs, or your system's package, then git lfs install`;
  return lfsReady() ? null : `${inLfs(paths).join(', ')} belongs to Git LFS, which is installed but not switched on: git lfs install --skip-repo`;
};
const pointer = ({ sha256, size }) => `version https://git-lfs.github.com/spec/v1\noid sha256:${sha256}\nsize ${size}\n`;
// A commit that would hold the file itself, or point to another one, is not sent.
export const badPointers = (made) => made.filter((a) => a.lfs && tryGit('show', `HEAD:${a.path}`).raw !== pointer(a)).map((a) => a.path);
// Before the branch: a server refuses a commit whose files it has not received.
// What the agent itself changed there goes too. A computer that never switched Git LFS on has nothing aside to send.
export const sendLarge = (branch, paths) => {
  if (inLfs(paths).length === 0 || !lfsReady()) return;
  // Git LFS reads its server's address in this file: one that the agent left, even ignored by git, sends nothing.
  if (gitList('ls-files', '-z', '--others', '--', '.lfsconfig').length > 0 || tryGit('diff', '--quiet', 'HEAD', '--', '.lfsconfig').code !== 0) stop('.lfsconfig in the working tree is not the one of the commit: nothing is sent to Git LFS');
  const r = tryGit('lfs', 'push', 'origin', branch);
  if (r.code !== 0) (networkLoss(r.output) ? remoteFailure : stop)(`Git LFS did not take the files of this task: ${r.output.trim().slice(-600)}`);
};

// --- making them ------------------------------------------------------------------------------------
const valuesOf = ({ kind, words, width, height, seconds, language }) => ({
  prompt: kind === 'voice' ? plainLines(words).trim() : plain(words),
  ...(['image', 'video'].includes(kind) ? { width: width ?? 1024, height: height ?? (kind === 'video' ? 576 : 1024) } : {}),
  ...(seconds === undefined ? {} : { seconds }), ...(kind === 'video' ? { fps: 24, frames: framesFor(seconds, 24) } : {}),
  ...(kind === 'voice' && language ? { language, language_name: languageName(language) } : {}),
});
const jobsOf = (list, media) => list.map((a) => { const model = media.made[a.kind]; const values = valuesOf(a); const { kind, model: id, run, options, config } = model; return { ...a, model, values, key: hash(JSON.stringify([kind, id, run, options, config, values, ...(a.image ? [a.image] : [])])).slice(0, 16) }; });
const madeIn = (folder) => { const file = join(folder, 'made.json'); const kept = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}; return { kept, save: () => writeFileSync(file, JSON.stringify(kept, null, 2)) }; };
// What a judge refused is not proposed again: the same words give another take, from another seed. `paths`: those it named.
export const refuseTakes = (list, media, folder, paths) => {
  const { kept, save } = madeIn(folder);
  const out = jobsOf(list.filter((a) => media.made[a.kind]), media).filter((j) => paths.includes(j.path) && kept[j.key]?.file);
  out.forEach(({ key }) => { kept[key] = { refused: (kept[key].tried ?? 0) + 1 }; });
  if (out.length > 0) save();
};
// `folder` is the task's: what is made stays there, so an interruption makes nothing twice.
export const makeAssets = async (list, media, folder) => {
  needFfmpeg();
  mkdirSync(folder, { recursive: true });
  const minutes = policy().limits.make_minutes; const { kept, save } = madeIn(folder);
  const large = inLfs(list.map((a) => a.path));
  const jobs = jobsOf(list, media);
  // An object belongs to the very picture it was made from: another take of it, and the object is made again.
  const pictureOf = ({ image }) => (image ? kept[jobs.find((j) => j.path === image).key] : undefined);
  const ready = (j) => { const k = kept[j.key]; return Boolean(k?.file) && existsSync(join(folder, k.file)) && hash(readFileSync(join(folder, k.file))) === k.sha256 && k.picture === pictureOf(j)?.sha256; };
  // One model after the other, so that each is loaded once. The pictures come before what starts from them.
  const left = jobs.filter((j) => !ready(j)).sort((a, b) => Boolean(a.image) - Boolean(b.image) || (a.model.name < b.model.name ? -1 : a.model.name > b.model.name ? 1 : 0));
  const one = async ({ path, kind, model, values, key, image }) => {
    let why = []; const picture = pictureOf({ image });
    for (let i = 0; i < TRIES; i += 1) {
      // A take that was refused is not made again, even after a stop.
      const n = kept[key]?.refused ?? 0; const seed = seedFor(1, n);
      say(`${path} with ${model.name}${n > 0 ? `, take ${n + 1}` : ''}`); now({ doing: `making ${path} with ${model.name}` });
      mkdirSync(join(HOME, 'made'), { recursive: true });
      const at = mkdtempSync(join(HOME, 'made', `${kind}-`)); const lyrics = join(at, 'lyrics.txt'); writeFileSync(lyrics, '[Instrumental]\n');
      const given = { ...values, seed, ...(kind === 'music' ? { lyrics } : {}), ...(picture ? { image: join(folder, picture.file) } : {}) };
      const [from] = await generate(model, given, at, minutes, model.name);
      // Nothing here opens a 3D object: "generate" has read its structure, and it carries no mark.
      why = kind === '3d' ? [] : refusals(judge(kind, measure(from), { ...values, told: !ignoredSettings(model, given).includes('seconds') }));
      if (why.length === 0) {
        // The layers of use.mark, as `peer make` puts them; the metadata alone when none is chosen.
        const marks = kind === '3d' ? [] : (await putMarks(from)).filter((l) => l.state === 'found').map((l) => l.name);
        const size = statSync(from).size;
        if (size > media.max_mb * MB && !large.includes(path)) stop(`${path} weighs ${(size / MB).toFixed(1)} MB, ${media.max_mb} at most (assets.max_mb in project.yaml). The file: ${from}`);
        const name = `${key}${extname(from)}`; copyFileSync(from, join(folder, name));
        kept[key] = { file: name, sha256: hash(readFileSync(join(folder, name))), seed, tried: n, ...(marks.length > 0 ? { marks } : {}), ...(picture ? { picture: picture.sha256 } : {}), ignored: ignoredSettings(model, given), when: new Date().toISOString() };
        save(); rmSync(at, { recursive: true, force: true });
        return;
      }
      say(`refused: ${why.join(' · ')}`);
      kept[key] = { refused: n + 1 }; save();
    }
    stop(`no take of ${path} passes the checks: ${why.join(' · ')}\nChange its words, or choose another model for it`);
  };
  const go = async () => { for (const j of left) if (!ready(j)) await one(j); };
  if (left.some((j) => j.kind !== '3d')) await needMarks(policy());
  if (left.length > 0) await withoutModel(go);
  return jobs.map(({ path, kind, words, model, key }) => ({ path, kind, words, name: model.name, model: model.model, license: model.license, seed: kept[key].seed, ...(kept[key].marks ? { marks: kept[key].marks } : {}), sha256: kept[key].sha256, from: join(folder, kept[key].file), ...(large.includes(path) ? { lfs: true, size: statSync(join(folder, kept[key].file)).size } : {}) }));
};
