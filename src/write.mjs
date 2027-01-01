// WRITING A DOCUMENT: `peer make document|slides|sheet|diagram|design`.
//
// An office file is made by a script that the model writes with the libraries of the trade: it says which, Peer fetches them,
// runs the script in the sandbox, reads the file, looks at its pages, and sends back what is wrong. When these tools cannot
// be had, or the model does not manage, it writes a plain text that Peer turns into the file by itself (documents.mjs).
// With --from, the work starts from what exists: a text, a script, or an office file to change.

import { createHash } from 'node:crypto';
import { constants, copyFileSync, existsSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, extname, join, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ask, settings, textAgent } from './ask.mjs';
import { saw, sayAs, seer } from './sight.mjs';
import { DEFAULT_MODEL, mermaidIn } from './rules.mjs';
import { hostFailure, stop } from './config.mjs';
import { answerOf, documentNamed, documentProblems, DOCUMENTS, makeDocument, otherEnding, sourceOf } from './documents.mjs';
import { APP, now, P, run, say } from './host.mjs';
import { inspect } from './office/inspect.mjs';
import { officeProgram, outlineOf, runScript, SCRIPTED, seen } from './scripts.mjs';

const TRIES = 3; const HEAVY = 20 * 1024 ** 2;
const guide = (name) => readFileSync(join(APP, 'prompts', `${name}.md`), 'utf8').trim();
// How a kind is written: by a script, or as the text that Peer turns into the file. Some are that text themselves.
export const guideOf = (kind, way = 'text') => [DOCUMENTS[kind].source && guide(way === 'script' ? 'script-office' : `text-${kind}`), guide(`make-${kind}`)].filter(Boolean).join('\n\n');
// A picture that a text names: inside its folder, whatever the name or a link says.
export const pictureIn = (folder) => (path) => {
  const at = resolve(folder, path); if (!existsSync(at)) return null;
  const real = realpathSync(at); if (!real.startsWith(`${realpathSync(folder)}${sep}`)) return null;
  const s = statSync(real); return s.isFile() && s.size <= HEAVY ? readFileSync(real) : null;
};
export const isScripted = (kind) => kind === 'file' || SCRIPTED.includes(DOCUMENTS[kind].files[0]);
const kindOfFile = (file) => Object.keys(DOCUMENTS).find((k) => [...DOCUMENTS[k].files, DOCUMENTS[k].source].includes(file));
// What another program of this computer makes of the file. Nothing here is a program that the model wrote.
const programFor = (file, base) => {
  if (file === 'pdf') return officeProgram() ?? stop(`a .pdf file needs LibreOffice: brew install --cask libreoffice, or your system's package. Without it: --out something.${base}`);
  const [names, install] = base === 'puml' ? [['plantuml'], 'PlantUML: brew install plantuml, or your system\'s package'] : [['mmdc'], 'Mermaid\'s own program: npm install -g @mermaid-js/mermaid-cli'];
  return names.find((n) => run(n, [base === 'puml' ? '-version' : '--version'], { timeout: 60_000 }).code === 0) ?? stop(`a .${file} file needs ${install}. Without it: --out something.${base}`);
};
const convert = (program, file, base, bytes) => {
  const at = mkdtempSync(join(tmpdir(), 'peer-document-')); const from = join(at, `file.${base}`); const to = join(at, `file.${file}`);
  try {
    writeFileSync(from, bytes);
    // Its own settings folder: a LibreOffice that is already open would take the work and do nothing of it.
    const r = file === 'pdf' ? run(program, [`-env:UserInstallation=${pathToFileURL(join(at, 'profile'))}`, '--headless', '--convert-to', 'pdf', '--outdir', at, from], { timeout: 300_000 })
      // No address and no other file, whatever the text asks for.
      : base === 'puml' ? run(program, ['-charset', 'UTF-8', `-t${file}`, from], { timeout: 300_000, env: { ...process.env, PLANTUML_SECURITY_PROFILE: 'SANDBOX' } }) : run(program, ['-i', from, '-o', to], { timeout: 300_000 });
    if (!existsSync(to)) hostFailure(`${program} made no .${file} file (code ${r.code}): ${r.output.trim().slice(-800)}`);
    if (r.code !== 0) stop(`${program} refuses this ${base === 'puml' ? 'diagram' : 'file'}: ${r.output.trim().slice(-800)}`);
    return readFileSync(to);
  } finally { rmSync(at, { recursive: true, force: true }); }
};

// Everything that can be refused before the model is asked.
export const planDocument = (word, prompt, { name, out, from, image, seed, lyrics } = {}) => {
  const { kind, file: named } = documentNamed(word); const { files, also = [] } = DOCUMENTS[kind]; const all = settings();
  if (seed !== undefined || lyrics !== undefined) stop(`${seed !== undefined ? '--seed' : '--lyrics'} has no meaning for a ${kind}`);
  if (!prompt && from === undefined) stop('describe what you want between quotes, or give your own text: --from <file>');
  const source = from === undefined ? undefined : resolve(from);
  if (source && !statSync(source, { throwIfNoEntry: false })?.isFile()) stop(`no text at ${from}`);
  if (source && statSync(source).size > HEAVY) stop(`${from} is above ${HEAVY / 1024 ** 2} MB`);
  // What the work starts from: an office file to change, the script that made one, or a text.
  const start = source && (SCRIPTED.includes(extname(source).slice(1).toLowerCase()) ? 'office' : extname(source) === '.py' ? 'script' : 'text');
  if (start === 'office' && (!DOCUMENTS[kind].files.includes(extname(source).slice(1).toLowerCase()) || !prompt)) stop(prompt ? `${from} is not a ${kind}` : 'say between quotes what to change in this file');
  if (start === 'script' && !isScripted(kind)) stop(`a ${kind} is not made by a script`);
  const given = out === undefined ? (source && !DOCUMENTS[kind].source ? extname(source).slice(1) : undefined) : extname(out).slice(1).toLowerCase();
  const file = given ?? named ?? files[0]; const free = kind === 'file';
  // Any other file is the one that its name says, and its script is all there is to change.
  if (free && !file) stop('a file is made under its name, which says what it is: --out agenda.ics'); if (free && otherEnding(file)) stop(`--out: ${otherEnding(file)}`);
  if (free && start && start !== 'script') stop(`a .${file} file is changed by the script that made it: --from ${basename(from)}.py`);
  if (!free && ![...files, ...also].includes(file)) stop(`--out: a ${kind} is written as ${[...files, ...also].map((f) => `.${f}`).join(', ')}, not .${file}${kindOfFile(file) ? `: peer make ${kindOfFile(file)}` : ''}`);
  const target = resolve(out ?? `${kind}-${new Date().toISOString().slice(0, 19).replace(/\D/g, '')}.${file}`);
  // What the text is made into first, when another program has the last word.
  const base = free || files.includes(file) ? file : kind === 'diagram' && (named === 'puml' || (source && extname(source) === '.puml')) ? 'puml' : files[0];
  const kept = file === base ? sourceOf(target, kind) : `${target}.${DOCUMENTS[kind].source ?? base}`;
  for (const f of [target, kept, `${target}.py`].filter(Boolean)) if (existsSync(f)) stop(`${f} already exists`);
  if (!existsSync(dirname(target))) stop(`no folder ${dirname(target)}`);
  const picture = image === undefined ? undefined : resolve(image);
  if (picture && !['document', 'slides', 'file'].includes(kind)) stop(`a ${kind} takes no picture`);
  if (picture && !statSync(picture, { throwIfNoEntry: false })?.isFile()) stop(`no picture at ${image}`);
  if (picture && !prompt) stop('--image goes with a description: your own text names its pictures itself');
  const chosen = name ?? all.use[kind === 'diagram' ? 'diagram' : 'document'] ?? all.use.text ?? DEFAULT_MODEL; const scripted = free || (SCRIPTED.includes(base) && start !== 'text');
  const model = chosen === DEFAULT_MODEL ? { kind: 'text', model: all.engine.model } : all.models[chosen] ?? stop(`unknown model "${chosen}": "peer models"`);
  if (prompt && model.kind !== 'text') stop(`${chosen} makes ${model.kind}, not the text of a ${kind}`);
  const program = file === base ? undefined : programFor(file, base);
  return { all, kind, file, base, target, kept, source, start, scripted, picture, chosen, model, program, document: true };
};

export const written = async ({ all, chosen, kind, base }, prompt, text, picture, shown) => {
  const messages = [
    { role: 'system', content: `${guideOf(kind)}\n\nAnswer with this text alone, ready to be saved as ${DOCUMENTS[kind].source ? `the source of a .${base} file` : `a .${base} file`}: no introduction, no comment, no block of code around it. Write in the language of the request. Never invent a fact, a name or a figure that you were not given: write that it is to be confirmed.` },
    { role: 'user', content: [prompt, shown && `One picture exists, and may be used: ${shown}`, text && `Change this text as asked above, keep the rest as it is, and give the whole text again:\n\n${text}`].filter(Boolean).join('\n\n') },
  ];
  let wrong = [];
  for (let attempt = 1; attempt <= TRIES; attempt += 1) {
    now({ doing: `writing a ${kind}`, attempt, tries: TRIES });
    const answer = await ask(all, chosen, messages); const got = (base === 'mmd' && mermaidIn(answer)) || answerOf(answer);
    wrong = documentProblems(kind, base, got, { picture }); if (wrong.length === 0) return got;
    say(`refused, ${attempt} of ${TRIES}: ${wrong.slice(0, 3).join(' · ')}`);
    messages.push({ role: 'assistant', content: answer }, { role: 'user', content: `This is refused:\n- ${wrong.slice(0, 20).join('\n- ')}\nCorrect it, and give the whole text again, alone.` });
  }
  return stop(`the model wrote no ${kind} that passes the checks: ${wrong.slice(0, 5).join(' · ')}\nSay it another way, or choose another model with --model`);
};
const saidBeside = (source) => { const files = [`${source}.json`, `${source.slice(0, -extname(source).length)}.json`]; const f = files.find(existsSync); try { return JSON.parse(readFileSync(f, 'utf8')).ai_generated === true; } catch { return false; } };

const LOOK = 'These are the pages of the file that your script made, as a person sees them. Look at each one: a text cut or over another, a thing that leaves the page, an empty page, a chart that cannot be read, words that say something else than what was asked. If all is right, answer with the one word RIGHT. Otherwise give the whole corrected script again, alone.';
const FOR_ANOTHER = (words) => `These are the pages of a file that a script made for this request: "${words.slice(0, 600)}". Look at each one: a text cut or over another, a thing that leaves the page, an empty page, a chart that cannot be read, words that say something else than what was asked. If all is right, answer with the one word RIGHT. Otherwise say what is wrong, page by page, and where.`;
const scriptIn = (answer) => (answer.match(/```(?:python|py)?[ \t]*\n([\s\S]*?)\n```/)?.[1] ?? answer).trim().concat('\n');
const LOOKS = 2;
// → { script, bytes, view }, or null once the other way has to serve.
const byScript = async ({ all, chosen, kind, base, source, start, picture }, prompt) => {
  const before = source && readFileSync(source); const given = { ...(start === 'office' ? { [`before.${base}`]: before } : {}), ...(picture ? { [basename(picture)]: readFileSync(picture) } : {}) };
  const outline = start === 'office' ? await outlineOf(before, base) : null; if (outline?.problem) stop(`${source} cannot be read: ${outline.problem}`);
  const parts = start === 'office' ? inspect(before, base) : null; if (parts?.problems.length > 0) stop(`${source} is not changed by a script: ${parts.problems.join(' · ')}`);
  const messages = [
    { role: 'system', content: `${guideOf(kind, 'script')}\n\nAnswer with the script alone. Write the file in the language of the request. Never invent a fact, a name or a figure that you were not given: write in the file that it is to be confirmed.` },
    { role: 'user', content: [`A .${base} file: ${prompt}`, picture && `One picture stands beside the script, and may be used: ${basename(picture)}`, outline && `Open before.${base}, which stands beside the script, change what is asked and save it under sys.argv[1]. It holds:\n\n${outline.text}`, start === 'script' && `This script made the file as it is. Change it as asked above:\n\n${before}`].filter(Boolean).join('\n\n') },
  ];
  // Another model looks for an author that reads words alone.
  const sees = textAgent(all, chosen).vision; const eyes = sees ? null : seer(all); let best = null; let looks = 0;
  for (let attempt = 1; attempt <= TRIES + LOOKS; attempt += 1) {
    now({ doing: `writing the script of a ${kind}`, attempt, tries: TRIES + LOOKS });
    const answer = await ask(all, chosen, messages); if (best && /^\W*RIGHT\b/.test(answer)) return best;
    const script = scriptIn(answer); const r = await runScript(script, base, { given, title: undefined });
    if (r.absent) { say(`made without the libraries of the trade: ${r.absent}`); return best; }
    const view = r.bytes ? await seen(r.bytes, base) : null; const wrong = r.problems ?? [...(view.errors ?? []), ...(view.broken ? [view.problem] : [])];
    messages.push({ role: 'assistant', content: answer });
    if (wrong.length > 0) {
      say(`the script is refused, ${attempt} time(s): ${wrong[0].split('\n').filter(Boolean).at(-1).slice(0, 300)}`);
      if (attempt >= TRIES) return best; messages.push({ role: 'user', content: `This is refused:\n- ${wrong.slice(0, 12).join('\n- ')}\nCorrect it, and give the whole script again, alone.` }); continue;
    }
    best = { script, bytes: r.bytes, view }; if (view.problem) say(view.problem);
    if ((!sees && !eyes) || !view.pages?.length || looks >= LOOKS) return best;
    if (eyes) {
      looks += 1; say(`${eyes} looks at ${view.pages.length} page(s) of it`); const said = await saw(view.pages, FOR_ANOTHER(prompt), { all, by: eyes }); if (/^\W*RIGHT\b/.test(said)) return best;
      messages.push({ role: 'user', content: `Somebody who sees looked at the pages of the file that your script made, and says:\n${said.slice(0, 6000)}\n\nIf nothing of it has to change, answer with the one word RIGHT. Otherwise give the whole corrected script again, alone.` }); continue;
    }
    // Only the last pages stay in the conversation: pictures weigh.
    looks += 1; messages.filter((m) => Array.isArray(m.content)).forEach((m) => { m.content = 'The pages of that version.'; });
    say(`looking at ${view.pages.length} page(s) of it`); messages.push({ role: 'user', content: [{ type: 'text', text: LOOK }, ...view.pages.map(sayAs)] });
  }
  return best;
};

export const writeDocument = async (prompt, plan) => {
  const { kind, file, base, target, kept, source, start, scripted, picture, chosen, model, program } = plan;
  const inside = pictureIn(dirname(source ?? target)); const shown = picture && basename(picture);
  const pictures = (p) => (shown && p === shown ? readFileSync(picture) : inside(p));
  say(prompt ? `${kind} with ${chosen}${model.license ? ` (${model.license})` : ''}` : `${kind} from ${basename(source)}`);
  // A text or a script that a model wrote stays one, however many times a person made a file of it.
  const ai = Boolean(prompt) || saidBeside(source); let made; let beside; let text;
  if (scripted) {
    const own = !prompt && await runScript(readFileSync(source, 'utf8'), base, { given: Object.fromEntries(readdirSync(dirname(source)).filter((f) => /\.(png|jpe?g|csv|json)$/i.test(f)).slice(0, 50).map((f) => [f, inside(f)]).filter(([, b]) => b)), ai });
    if (own && !own.bytes) stop(`${source} makes no .${base} file: ${own.absent ?? own.problems.join('\n')}`);
    const r = own ? { bytes: own.bytes, script: readFileSync(source, 'utf8') } : await byScript(plan, prompt);
    if (r) { made = file === 'pdf' ? r.view?.pdf ?? (await seen(r.bytes, base)).pdf ?? stop('LibreOffice made no .pdf file of it') : r.bytes; beside = [`${target}.py`, r.script]; } else if (start) stop('nothing was changed: the model wrote no script that works. Say it another way, or choose another model with --model');
    else if (kind === 'file') stop(`the model wrote no script that makes this .${base} file. Say it another way, or choose another model with --model`);
    else say('Peer makes the file by itself, from a plain text');
  }
  if (!made) {
    const before = source && readFileSync(source, 'utf8'); text = prompt ? await written(plan, prompt, before, pictures, shown) : before;
    const wrong = prompt ? [] : documentProblems(kind, base, text, { picture: pictures });
    if (wrong.length > 0) stop(`${source} cannot be made into a .${file} file:\n${wrong.slice(0, 20).map((w) => `  - ${w}`).join('\n')}`);
    const bytes = makeDocument(kind, base, text, { picture: pictures, ai }); made = program ? convert(program, file, base, bytes) : bytes; beside = kept && [kept, text];
  }
  writeFileSync(target, made, { flag: 'wx' });
  if (beside) writeFileSync(...beside, { flag: 'wx' });
  // The picture stands where the text says it is, for the next time.
  if (shown && text?.includes(`(${shown})`) && resolve(dirname(target), shown) !== picture && !existsSync(join(dirname(target), shown))) copyFileSync(picture, join(dirname(target), shown), constants.COPYFILE_EXCL);
  if (ai) writeFileSync(`${target}.json`, `${JSON.stringify({ ai_generated: true, kind, by: beside?.[0].endsWith('.py') ? 'a script of the model' : 'Peer, from a text of the model', ...(prompt ? { name: chosen, model: model.model, license: model.license, prompt } : {}), ...(source ? { from: basename(source) } : {}), project: P?.name, part: P?.part, made: new Date().toISOString(), sha256: createHash('sha256').update(made).digest('hex') }, null, 2)}\n`);
  say(`${kind}: ${target}`);
  if (beside) say(`what it is made from, to change it: peer make ${kind} "<what to change>" --from ${basename(beside[0])} --out <another file>`);
};
