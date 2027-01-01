// MEDIA IN A TASK: the plan asks for a picture, a sound or a film with a list, and Peer makes them.
//
// An agent never starts a generator and never names one: it says what it needs, where, and in which words. Where files
// may go is the project's choice, which model makes them is this machine's, and the person approves the list.

import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, extname, join, posix } from 'node:path';
import { HOME, Stop, stop } from './config.mjs';
import { documentProblems, DOCUMENTS, isDocument, makeDocument, otherEnding, sourceOf } from './documents.mjs';
import { bytesFromWork, gitList, now, P, policy, project, remoteFailure, run, say, tryGit, withoutModel } from './host.mjs';
import { generate } from './make.mjs';
import { needMarks, putMarks } from './marks.mjs';
import { measure, needFfmpeg } from './media.mjs';
import { ignoredSettings, isMedia, languageName, networkLoss, placeholdersIn, plainPicture, protectedPaths, takes } from './rules.mjs';
import { assetProblems, depthIn, framesFor, judge, plain, plainLines, refusals, seedFor } from './studio-rules.mjs';
import { isKnown } from './office/any.mjs';
import { officeProgram, PAGED, runScript, scriptProblems, seen } from './scripts.mjs';
import { lackOf } from './senses.mjs';
import { cleanPicture } from './sight.mjs';
import { voicesFor, voiceValues, whoseVoice } from './voices.mjs';
import { guideOf, isScripted, pictureIn } from './write.mjs';

const hash = (x) => createHash('sha256').update(x).digest('hex');
const MB = 1024 ** 2;
const TRIES = 3;
// The file itself is at fault, and not this computer: whoever asked for it may ask for another one.
export const unmade = (reason) => { throw Object.assign(new Stop(reason), { file: true }); };

// What this project lets a task ask for, with the models chosen for it here. Null when it accepts nothing.
// `made` needs a generator and your approval; `documents` are texts that Peer turns into files by itself.
export const mediaFor = () => {
  const { assets = { paths: [], kinds: [] }, documents } = project(); const all = policy();
  const made = Object.fromEntries(assets.kinds.map((kind) => [kind, all.use[kind]]).filter(([, name]) => name).map(([kind, name]) => [kind, { name, ...all.models[name] }]));
  // A generator that is chosen and not installed makes nothing: whoever plans is told before the file is counted on.
  const lacking = Object.fromEntries(Object.entries(made).map(([kind, m]) => [kind, lackOf(m.name, m)]).filter(([, why]) => why));
  return Object.keys(made).length + documents.kinds.length === 0 ? null : { ...assets, made, documents, lacking };
};
const ALL = `Each step that makes something may ask for files of its own later: list here what is sure already.

When these files are ALL that is asked for, and no code, text or setting has to change, write \`MEDIA ONLY\` on the first line of the plan, and one line for each criterion that says which file meets it. There is then no test and no code: the files themselves are judged. If anything else has to change, do not write it.`;
// The kinds that may start from a picture here, and those that cannot do without one.
const startsFrom = (media) => Object.keys(media.made).filter((k) => takes(media.made[k], 'image'));
const needsPicture = (media) => startsFrom(media).filter((k) => k === '3d' || placeholdersIn(media.made[k].run).includes('image'));
// How each kind is written, for the agent to read when it needs one.
export const guidesFor = ({ documents }) => documents.kinds.flatMap((kind) => [[`make-${kind}.md`, guideOf(kind, isScripted(kind) ? 'script' : 'text')], ...(isScripted(kind) && DOCUMENTS[kind].source ? [[`text-${kind}.md`, guideOf(kind)]] : [])]);
const offerDocuments = ({ kinds, paths }, planned) => `If ${planned ? 'the change' : 'this step'} needs a new document, or another version of one, add no library to the project for it and leave no office file: Peer makes it from what you write. For each one:
1. read \`.peer-task/make-<kind>.md\`, which says how it is written and what the trade expects;
2. write it in a file of \`.peer-task/\`: a Python script for a Word, PowerPoint or Excel file, and for any file of the kind "file", such as \`.peer-task/offer.py\`. It names the libraries it needs, Peer fetches them, runs it, and gives you back what is wrong. For a CSV, a diagram or a design, and when these libraries cannot be had, the text itself, as \`text-<kind>.md\` or \`make-<kind>.md\` says;
3. add it to \`.peer-task/assets.json\`, a list of 1 to 12: [{"path": "docs/offer.docx", "kind": "document", "words": "what it is for, in one line", "source": "offer.py"}].
- "kind" and the end of "path": ${kinds.map((k) => `${k} (${endsOf(k).map((f) => `.${f}`).join(' or ') || 'what it is, such as .pdf, .png, .epub or .ics'}), ${DOCUMENTS[k].says}`).join('; ')}. A ".pdf" of a document, of slides or of a sheet is made from the very script that makes the .docx, .pptx or .xlsx. "path" must match one of: ${paths.join(', ')}.
- What a document was made from stands beside it: \`offer.docx.py\` or \`offer.docx.md\` for \`offer.docx\`. To change that document, start from it. Without one, a script opens the file that exists and changes it.
- A picture in a text is named from the folder of the document. A script finds the pictures of this list beside it, under their "path", and the repository in \`os.environ["REPOSITORY"]\`.${planned ? '\nName these files in the plan. Without such a need, write no list.' : ''}`;
export const offer = (media) => [...kindsOffered(media, true), ALL].join('\n\n');
const kindsOffered = (media, planned) => [Object.keys(media.made).length > 0 && offerMedia(media, planned), media.documents.kinds.length > 0 && offerDocuments(media.documents, planned)].filter(Boolean);
// The same for a step under way, which reads it only when it needs a file.
export const offerLater = (media) => `# Files that Peer makes for this step

Ask for a file only when your step needs it and you cannot write it yourself. Write the list below, leave the rest of your work as it is, and end your session: Peer keeps what you did, makes the files, and plays this step again with them in place.

- List only what is new, or must change. To correct a file that Peer made, ask for the same "path" again: with words that say what was missed, or with the same words for another take. For a document, correct its "source".
- Say nothing of a file as if you had seen it before it is there. To see its pages, a film or what your tool does not open, write \`.peer-task/look.json\`, [{"file": "<its path>", "question": "<what you need to know of it>"}], and end your session: Peer calls you again with the answer.

${kindsOffered(media, false).join('\n\n')}`;
const offerMedia = ({ paths, made, max_mb: most, lacking = {} }, planned, voices = voicesFor(made.voice, P?.name)) => `${Object.keys(lacking).length > 0 ? `This session does not support making these, whose program is missing: ${Object.entries(lacking).map(([kind, why]) => `${kind} (${why})`).join('; ')}. If the request cannot be met without one, write that sentence in \`.peer-task/blocked.md\` and end. Of the others:\n\n` : ''}If ${planned ? 'the change' : 'this step'} needs new media, such as ${Object.keys(made).join(', ')}, do not draw it, download it or leave a placeholder: ask for it. Write \`.peer-task/assets.json\`, a list of 1 to 12:
[{"path": "…", "kind": "…", "words": "…"}]
- "kind" and the end of "path": ${Object.entries(made).map(([kind, m]) => `${kind} (.${m.file})`).join(', ')}. "path" must match one of: ${paths.join(', ')}. ${most} MB at most.
- "words" describe the result to a generator, in English; for a voice, they are the words to say, in their own language, with "language" such as "fr"${Object.keys(voices).length > 0 ? `, and "voice", one of: ${Object.entries(voices).map(([n, v]) => `${n} (${v})`).join('; ')}` : ''}.
- image and video: "width" and "height", multiples of 64. video, music and sound: "seconds".${offerStarts({ made })}${planned ? '\nName these files in the plan, and say what uses them. Peer makes them before the next step. Without such a need, write no list.' : ''}`;

const offerStarts = (media) => {
  const starts = startsFrom(media); const must = needsPicture(media); const may = starts.filter((k) => !must.includes(k)); if (starts.length === 0) return '';
  return `\n- ${[may.length > 0 && `${may.join(' and ')} may start from a picture`, must.length > 0 && `${must.join(' and ')} ${must.length > 1 ? 'start' : 'starts'} from one`].filter(Boolean).join(', ')}: "image", its path. It is a picture of this same list, one of the repository, or one that the person gave, such as \`.peer-task/picture-1.png\`. "words" then say what changes, and what stays as it is. To change a picture that is there, give its own path as "path" and as "image".${must.includes('3d') ? ' For 3d, it shows the whole object alone on a plain background.' : ''}`;
};
const typeOf = (path) => extname(path).slice(1);
const isScript = (a) => a.source.endsWith('.py');
// A document, a presentation or a workbook may be wanted as a PDF: its file is made first, then LibreOffice prints it. What a script
// makes of any other kind is the file itself.
const endsOf = (kind) => [...DOCUMENTS[kind].files, ...(DOCUMENTS[kind].source ? ['pdf'] : [])];
const printed = (a) => typeOf(a.path) === 'pdf' && a.kind !== 'file'; const baseOf = (a) => (printed(a) ? DOCUMENTS[a.kind].files[0] : typeOf(a.path));
// What a document is made from, kept beside it.
const besideOf = (a) => (isScript(a) ? `${a.path}.py` : sourceOf(a.path, a.kind));
// A picture that a document names, from its own folder: one of the repository, or one of the same list, made or not yet.
const picturesOf = (doc, list, found) => (path) => {
  const at = posix.normalize(posix.join(posix.dirname(doc.path), path)); if (at.startsWith('..') || posix.isAbsolute(at)) return null;
  return list.some((a) => a.kind === 'image' && a.path === at) ? found(at) : pictureIn(P.work)(at);
};
const lackingIn = (list, { lacking = {} }) => (Array.isArray(list) ? list : []).filter((a) => Object.hasOwn(lacking, a?.kind ?? '')).map((a) => `${a.path}: this session does not support making ${a.kind} files, ${lacking[a.kind]}. Do without it; if the request cannot be met without it, say exactly that in \`.peer-task/blocked.md\` and end`);
// `read` gives the text of a document by the name of its file. → { list, texts } or { problem }
export const readList = (text, media, read = () => null) => {
  let list; try { list = JSON.parse(text); } catch { return { problem: '`.peer-task/assets.json` is not JSON.' }; }
  if (Array.isArray(list) && list.length === 0) return { list, texts: {} };
  const wrong = lackingIn(list, media); wrong.push(...assetProblems(list, { paths: media.paths, extensions: Object.fromEntries(Object.entries(media.made).map(([k, m]) => [k, m.file])), pictured: needsPicture(media), starts: startsFrom(media), documents: { paths: media.documents.paths, files: Object.fromEntries(media.documents.kinds.map((k) => [k, k === 'file' ? otherEnding : endsOf(k)])) } }));
  if (wrong.length === 0) { const known = Object.keys(voicesFor(media.made.voice, P.name)); wrong.push(...list.filter((a) => a.voice !== undefined && !known.includes(a.voice)).map((a) => `${a.path}: "${a.voice}" is no voice here${known.length > 0 ? ` (${known.join(', ')})` : ', leave "voice" out'}`)); }
  const texts = {}; const written = wrong.length > 0 ? [] : list.filter((a) => isDocument(a.kind));
  for (const a of written) {
    texts[a.source] = read(a.source); if (texts[a.source] === null) { wrong.push(`${a.path}: there is no text at .peer-task/${a.source}`); continue; }
    if (printed(a) && !officeProgram()) { wrong.push(`${a.path}: a .pdf is printed by LibreOffice, which is not on this computer. Ask for .${baseOf(a)}, or for a .pdf of the kind "file" that your script draws by itself`); continue; }
    if (isScript(a)) { wrong.push(...(isScripted(a.kind) && typeOf(a.path) !== 'md' && typeOf(a.path) !== 'csv' ? scriptProblems(texts[a.source], { bare: a.kind === 'file' }) : [`a .${typeOf(a.path)} file is not made by a script: write its text`]).map((w) => `${a.source}: ${w}`)); continue; }
    wrong.push(...documentProblems(a.kind, baseOf(a), texts[a.source], { picture: picturesOf(a, list, () => plainPicture([0, 0, 0], 8)) }).map((w) => `${a.source}: ${w}`));
  }
  if (wrong.length === 0) wrong.push(...protectedPaths(list.flatMap((a) => [a.path, isDocument(a.kind) && besideOf(a)].filter(Boolean)), project().protected).map((p) => `${p}: only a human changes this file`));
  return wrong.length > 0 ? { problem: `\`.peer-task/assets.json\` is refused:\n- ${wrong.slice(0, 20).join('\n- ')}` } : { list, texts };
};
// The pictures that a list starts from without making them. Each is kept as it was when it was asked for: what the person approves is
// what the generator gets, and a picture changed in its own place is not changed twice after a stop. `start`: { sha256, width, height }.
const startAt = (folder, sha256) => join(folder, `start-${sha256.slice(0, 16)}.png`);
const startsIn = (folder) => { const file = join(folder, 'starts.json'); let kept = {}; try { kept = JSON.parse(readFileSync(file, 'utf8')); } catch { /* none yet */ } return { kept, save: () => writeFileSync(file, JSON.stringify(kept, null, 2)) }; };
const askedAs = (a) => hash(JSON.stringify(a)).slice(0, 16);
const starting = (list, a) => a.image !== undefined && !isDocument(a.kind) && (a.image === a.path || !list.some((x) => x.kind === 'image' && x.path === a.image));
export const withStarts = (list, folder) => { const { kept } = startsIn(folder); return list.map((a) => { const start = starting(list, a) && kept[askedAs(a)]; return start && existsSync(startAt(folder, start.sha256)) ? { ...a, start } : a; }); };
// `fresh`: whoever asks has just written the list, so the pictures are those of now. Another take of a change made in place starts from
// the picture that it had changed, and not from its own result. → { list } or { problem }
export const resolveStarts = async (list, media, folder, { fresh = false } = {}) => {
  const { kept, save } = startsIn(folder); const known = withStarts(list, folder); const wrong = []; const out = [];
  for (const [i, a] of list.entries()) {
    if (!starting(list, a) || (!fresh && known[i].start)) { out.push(known[i]); continue; }
    let bytes; try { bytes = bytesFromWork(a.image); } catch (e) { wrong.push(`${a.path}: ${e.message}`); continue; }
    if (!bytes) { wrong.push(`${a.path}: there is no picture at "${a.image}", neither in this list nor in the repository`); continue; }
    if (known[i].start && a.image === a.path && madeIn(folder).kept[jobsOf([known[i]], media)[0].key]?.sha256 === hash(bytes)) { out.push(known[i]); continue; }
    const r = await cleanPicture(bytes); if (r.problem) { wrong.push(`${a.path}: "${a.image}": ${r.problem}`); continue; }
    const start = { sha256: hash(r.bytes), width: r.width, height: r.height }; mkdirSync(folder, { recursive: true }); writeFileSync(startAt(folder, start.sha256), r.bytes); kept[askedAs(a)] = start; save(); out.push({ ...a, start });
  }
  return wrong.length > 0 ? { problem: `\`.peer-task/assets.json\` is refused:\n- ${wrong.join('\n- ')}` } : { list: out };
};
// Only what a generator makes: a document runs nothing here.
export const generated = (list) => list.filter((a) => !isDocument(a.kind));
const named = (list, media) => generated(list).map((a) => ({ ...a, model: media.made[a.kind].name }));
// It covers the words, the places and the model of each file: any other list is another approval.
export const listHash = (list, media) => hash(JSON.stringify(named(list, media))).slice(0, 12);
const exists = (p) => tryGit('cat-file', '-e', `HEAD:${p}`).code === 0;
export const sayList = (list, media) => named(list, media).map((a) => `${a.kind} ${a.path}${exists(a.path) ? ' (REPLACES the one there)' : ''}, with ${a.model}${a.image ? `, from ${a.image}` : ''}${a.voice ? `, in the voice "${a.voice}"` : ''}: ${plain(a.words)}${(whose => (whose ? `. ${whose}` : ''))(whoseVoice(media.made.voice, a.voice, P.name))}`);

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
// What starts from a picture has its proportions, unless the list says otherwise, and about as many points as anything else of its kind.
const likeOf = (a, list) => {
  const from = a.start ?? list.find((x) => x.kind === 'image' && x.path === a.image && x !== a); if (!from) return {}; const own = a.start ?? { ...likeOf(from, list), ...JSON.parse(JSON.stringify({ width: from.width, height: from.height })) };
  const ratio = (own.width ?? 1024) / (own.height ?? 1024); const points = a.kind === 'video' ? 1024 * 576 : 1024 ** 2; const near = (n) => Math.min(2048, Math.max(256, Math.round(n / 64) * 64));
  return { width: a.width ?? near(a.height ? a.height * ratio : Math.sqrt(points * ratio)), height: a.height ?? near(a.width ? a.width / ratio : Math.sqrt(points / ratio)) };
};
const valuesOf = ({ kind, words, width, height, seconds, language, voice }, model) => ({
  prompt: kind === 'voice' ? plainLines(words).trim() : plain(words),
  ...(['image', 'video'].includes(kind) ? { width: width ?? 1024, height: height ?? (kind === 'video' ? 576 : 1024) } : {}),
  ...(seconds === undefined ? {} : { seconds }), ...(kind === 'video' ? { fps: 24, frames: framesFor(seconds, 24) } : {}),
  ...(kind === 'voice' && language ? { language, language_name: languageName(language) } : {}), ...(kind === 'voice' ? voiceValues(model, voice, P.name) : {}),
});
const jobsOf = (list, media) => list.map((a) => { const model = media.made[a.kind]; const values = valuesOf(a.image === undefined || a.kind === '3d' ? a : { ...a, ...likeOf(a, list) }, model); const { kind, model: id, run, options, config, with_image: withImage, with_voice: withVoice } = model; return { ...a, model, values, key: hash(JSON.stringify([kind, id, run, options, config, values, ...(values.voice_sample ? [withVoice ?? ''] : []), ...(a.image ? [...(withImage ? [withImage] : []), a.start ? `start ${a.start.sha256}` : a.image] : [])])).slice(0, 16) }; });
const madeIn = (folder) => { const file = join(folder, 'made.json'); const kept = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}; return { kept, save: () => writeFileSync(file, JSON.stringify(kept, null, 2)) }; };
// What a judge refused is not proposed again: the same words give another take, from another seed. `paths`: those it named.
export const refuseTakes = (list, media, folder, paths) => {
  const { kept, save } = madeIn(folder);
  const out = jobsOf(list.filter((a) => media.made[a.kind]), media).filter((j) => paths.includes(j.path) && kept[j.key]?.file);
  out.forEach(({ key }) => { kept[key] = { refused: (kept[key].tried ?? 0) + 1 }; });
  if (out.length > 0) save();
};
// The pictures of the same list, where a script finds them: the real ones once they are made, a grey square before.
const beside = (list, made) => Object.fromEntries(generated(list).filter((a) => a.kind === 'image').map((a) => { const m = made?.find((x) => x.path === a.path); return [a.path, m ? readFileSync(m.from) : plainPicture([128, 128, 128], 256)]; }));
const script = (a, list, texts, made) => runScript(texts[a.source], baseOf(a), { given: beside(list, made), repository: P.work, title: a.words.slice(0, 100) });
// A picture is read to its end, there where nothing of it can do harm; anything else, as its pages.
const looked = async (bytes, type, most) => { const read = isMedia('image', bytes) ? await cleanPicture(bytes) : {}; return read.problem ? { errors: [], broken: true, problem: read.problem } : seen(bytes, type, most); };
// Each script is run once while its author can still correct it. → null, or what is wrong.
export const tryScripts = async (list, texts) => {
  const wrong = [];
  for (const a of list.filter((x) => isDocument(x.kind) && isScript(x))) {
    say(`trying ${a.source} for ${a.path}`); const r = await script(a, list, texts);
    if (r.absent) { say(`the libraries of the trade cannot be had: ${r.absent}`); wrong.push(`${a.source}: the libraries it needs cannot be had on this computer. ${DOCUMENTS[a.kind].source ? `Write the text instead, as \`.peer-task/text-${a.kind}.md\` says, and name that file in "source"` : 'Write it with Python alone, or do without this file'}`); continue; }
    const view = r.bytes && await looked(r.bytes, baseOf(a), 1); wrong.push(...(r.problems ?? [...(view.errors ?? []), ...(view.broken ? [view.problem] : [])]).map((w) => `${a.source}: ${w}`));
  }
  return wrong.length === 0 ? null : `\`.peer-task/assets.json\` is refused:\n- ${wrong.slice(0, 20).join('\n- ')}\nIf a script cannot be made to work, write the text of the document as \`.peer-task/text-<kind>.md\` says.`;
};
// A document and, beside it, the script or the text it is made from: what people read in the pull request, and change next time.
export const makeDocuments = async (list, media, texts, made, folder, author = 'the model that wrote the plan') => {
  const out = [];
  for (const a of list.filter((x) => isDocument(x.kind))) {
    const { path, kind, words, source } = a; const text = texts[source]; const from = besideOf(a); const type = typeOf(path); mkdirSync(folder, { recursive: true });
    const keep = (at, bytes, more) => { const sha256 = hash(bytes); const file = join(folder, `${sha256.slice(0, 16)}${extname(at)}`); writeFileSync(file, bytes); return { path: at, sha256, from: file, ...more }; };
    const base = baseOf(a); const r = isScript(a) ? await script(a, list, texts, made) : { bytes: makeDocument(kind, base, text, { picture: picturesOf(a, list, (at) => readFileSync(made.find((m) => m.path === at).from)) }) };
    if (!r.bytes) unmade(`${path} is not made: ${r.absent ?? r.problems.join('\n')}`);
    // Its pages, for the sessions that judge it.
    const view = PAGED.includes(base) || isMedia('image', r.bytes) ? await looked(r.bytes, base, 6) : {}; const bytes = printed(a) ? view.pdf : r.bytes; if (!bytes) unmade(`${path} is not made: ${view.problem ?? 'LibreOffice printed nothing'}`);
    if (bytes.length > media.documents.max_mb * MB) unmade(`${path} weighs ${(bytes.length / MB).toFixed(1)} MB, ${media.documents.max_mb} at most (documents.max_mb in project.yaml)`);
    const pages = (view.pages ?? []).map((b) => keep('page.png', b).from);
    const unread = kind === 'file' && !isKnown(bytes, type); if (unread) say(`${path}: Peer does not know this format, and nobody here has opened it`);
    say(`${path}: ${kind}, ${Math.ceil(bytes.length / 1024)} KB${view.count ? `, ${view.count} page(s)` : ''}`); if (view.problem) say(view.problem);
    out.push(keep(path, bytes, { kind, words, ...(unread ? { unread } : {}), name: from ? `Peer, from ${from}` : 'Peer', ...(from ? { source: from } : {}), ...(pages.length > 0 ? { pages } : {}) }), ...(from ? [keep(from, Buffer.from(text), { kind: 'text', words: `what ${path} is made from`, of: path, name: author })] : []));
  }
  return out;
};
// `folder` is the task's: what is made stays there, so an interruption makes nothing twice.
export const makeAssets = async (list, media, folder) => {
  needFfmpeg();
  mkdirSync(folder, { recursive: true });
  const minutes = policy().limits.make_minutes; const { kept, save } = madeIn(folder);
  const large = inLfs(list.map((a) => a.path));
  const jobs = jobsOf(list, media);
  // An object belongs to the very picture it was made from: another take of it, and the object is made again.
  const pictureOf = ({ image, start }) => (start ? { file: basename(startAt(folder, start.sha256)), sha256: start.sha256 } : image ? kept[jobs.find((j) => j.path === image).key] : undefined);
  const ready = (j) => { const k = kept[j.key]; return Boolean(k?.file) && existsSync(join(folder, k.file)) && hash(readFileSync(join(folder, k.file))) === k.sha256 && k.picture === pictureOf(j)?.sha256; };
  // One model after the other, so that each is loaded once. The pictures come before what starts from them.
  const left = jobs.filter((j) => !ready(j)).sort((a, b) => depthIn(list, a) - depthIn(list, b) || (a.model.name < b.model.name ? -1 : a.model.name > b.model.name ? 1 : 0));
  const one = async ({ path, kind, model, values, key, image, start }) => {
    let why = []; const picture = pictureOf({ image, start });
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
        if (size > media.max_mb * MB && !large.includes(path)) unmade(`${path} weighs ${(size / MB).toFixed(1)} MB, ${media.max_mb} at most (assets.max_mb in project.yaml). The file: ${from}`);
        const name = `${key}${extname(from)}`; copyFileSync(from, join(folder, name));
        kept[key] = { file: name, sha256: hash(readFileSync(join(folder, name))), seed, tried: n, ...(marks.length > 0 ? { marks } : {}), ...(picture ? { picture: picture.sha256 } : {}), ignored: ignoredSettings(model, given), when: new Date().toISOString() };
        save(); rmSync(at, { recursive: true, force: true });
        return;
      }
      say(`refused: ${why.join(' · ')}`);
      kept[key] = { refused: n + 1 }; save();
    }
    unmade(`no take of ${path} passes the checks: ${why.join(' · ')}\nChange its words, or choose another model for it`);
  };
  const go = async () => { for (const j of left) if (!ready(j)) await one(j); };
  if (left.some((j) => j.kind !== '3d')) await needMarks(policy());
  if (left.length > 0) await withoutModel(go);
  return jobs.map(({ path, kind, words, model, key, image, start }) => ({ path, kind, words, ...(image ? { image, ...(start ? { start: basename(startAt(folder, start.sha256)) } : {}) } : {}), name: model.name, model: model.model, license: model.license, seed: kept[key].seed, ...(kept[key].marks ? { marks: kept[key].marks } : {}), sha256: kept[key].sha256, from: join(folder, kept[key].file), ...(large.includes(path) ? { lfs: true, size: statSync(join(folder, kept[key].file)).size } : {}) }));
};
