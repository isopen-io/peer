// THE MEASURES: what each model of the catalogue really does on this machine.
//
// One small job for each, always the same, judged like the work of the studio. A failure is a result too: it is kept
// with its reason. A measure belongs to one machine and one description of the model; when either changes, it is
// no longer shown.

import { createHash } from 'node:crypto';
import { appendFileSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statfsSync, writeFileSync } from 'node:fs';
import { cpus, homedir, totalmem } from 'node:os';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { HOME, HostFailure, machine, setValue, Stop, stop } from './config.mjs';
import { APP, run, say, serve, want, wanted, withoutModel } from './host.mjs';
import { settings, textAgent } from './ask.mjs';
import { generate } from './make.mjs';
import { ffmpeg, measure, needFfmpeg } from './media.mjs';
import { DEFAULT_MODEL, engineFor, MODEL_KINDS, takes } from './rules.mjs';
import { sayReaders } from './senses.mjs';
import { framesFor, judge, refusals } from './studio-rules.mjs';
import { awayNow } from './models/away.mjs';
import { keyMissing } from './models/keys.mjs';
import { PROVIDERS, providerNamed, spokenTo } from './models/providers.mjs';
import { listOf } from './models/reach.mjs';
import { moneyText, spendLines, spentToday } from './models/spend.mjs';
import { converse } from './models/talk.mjs';

const FILE = join(HOME, 'measures.jsonl');
const SAMPLES = join(HOME, 'measures');
const GB = 1024 ** 3;
const round = (x, digits = 1) => Number(x.toFixed(digits));

// --- this machine -----------------------------------------------------------------------------------
const thisMachine = () => ({ chip: (process.platform === 'darwin' && run('sysctl', ['-n', 'machdep.cpu.brand_string']).text) || cpus()[0]?.model || 'unknown chip', memory: Math.round(totalmem() / GB) });

// The GPU of a Mac takes its memory from the whole machine, where the size of a process does not show it. So the whole
// machine is read, before and during: what other programs take meanwhile is counted with it.
export const usedMemory = (text) => {
  const linux = Object.fromEntries([...text.matchAll(/^(MemTotal|MemAvailable):\s+(\d+) kB/gm)].map(([, k, v]) => [k, Number(v) * 1024]));
  if (linux.MemTotal && linux.MemAvailable) return linux.MemTotal - linux.MemAvailable;
  const page = Number(text.match(/page size of (\d+) bytes/)?.[1]);
  const pages = ['Anonymous pages', 'Pages wired down', 'Pages occupied by compressor'].map((k) => Number(text.match(new RegExp(`^"?${k}"?:\\s+(\\d+)`, 'm'))?.[1]));
  return page && pages.every(Number.isFinite) ? pages.reduce((a, b) => a + b, 0) * page : null;
};
const memoryNow = () => usedMemory(process.platform === 'darwin' ? run('vm_stat', []).text : existsSync('/proc/meminfo') ? readFileSync('/proc/meminfo', 'utf8') : '');
const watched = async (work) => {
  const before = memoryNow(); let peak = before; const start = Date.now();
  const timer = setInterval(() => { peak = Math.max(peak ?? 0, memoryNow() ?? 0); }, 1000);
  try {
    const result = await work();
    return { result, seconds: round((Date.now() - start) / 1000), memory: before === null ? null : round(Math.max(0, peak - before) / GB) };
  } finally { clearInterval(timer); }
};

// --- what is kept -----------------------------------------------------------------------------------
const described = (all, name) => (name === DEFAULT_MODEL ? { kind: 'text', ...engineFor(all, name) } : all.models[name]);
// A new licence or a new way to install it changes nothing of what it does.
const markOf = ({ license, install, ...model }) => createHash('sha256').update(JSON.stringify(Object.entries(model).sort(([a], [b]) => (a < b ? -1 : 1)))).digest('hex').slice(0, 12);
const kept = () => (existsSync(FILE) ? readFileSync(FILE, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
export const lastMeasure = (all, name, here = thisMachine()) => {
  const mark = markOf(described(all, name));
  return kept().findLast((m) => m.name === name && m.mark === mark && m.machine.chip === here.chip && m.machine.memory === here.memory);
};
export const sayMeasure = (m) => {
  if (!m) return 'never run here';
  const day = m.when.slice(0, 10);
  const install = m.why?.match(/\nInstall it: (.*)/)?.[1];
  if (install) return `not installed here (${day})`;
  if (!m.works) return `does not work here (${day}): ${m.why.split('\n')[0].slice(0, 160)}`;
  return [`works here (${day})`, m.speed && `${m.speed} tokens/s`, m.first !== undefined && `first token in ${m.first} s`, m.tools && `${m.tools} tool calls right`,
    m.job && `${m.job} in ${m.seconds} s`, m.cost && `for ${m.cost}`, m.memory && `about ${m.memory} GB more memory in use`].filter(Boolean).join(' · ');
};

// --- the jobs ---------------------------------------------------------------------------------------
const FILM = { width: 512, height: 320, fps: 24, seconds: 2 };
const JOBS = {
  image: { job: 'a 512×512 picture', prompt: 'a lighthouse on a rock at dawn, calm sea', values: { width: 512, height: 512 } },
  video: { job: 'a 2 s shot of 512×320', prompt: 'waves break slowly on a rock below a lighthouse, fixed camera', values: { ...FILM, frames: framesFor(FILM.seconds, FILM.fps) } },
  music: { job: '20 s of music', prompt: 'calm acoustic guitar and soft piano, instrumental', values: { seconds: 20, bpm: 90, key: 'D minor', language: 'en' } },
  sound: { job: '3 s of sound', prompt: 'waves breaking on rocks', values: { seconds: 3 } },
  voice: { job: 'one spoken sentence', prompt: 'The lighthouse keeper found a letter on the last step of the stairs.', values: { language: 'en', language_name: 'english' } },
  // Made from a picture that Peer draws: it shows that the program works, not what its objects are worth.
  '3d': { job: 'one object from a picture', prompt: 'a red box standing on a plain white floor', values: {} },
};
const BOX = 'color=white:size=512x512,drawbox=x=136:y=136:w=240:h=240:color=red:t=fill,drawbox=x=316:y=136:w=60:h=240:color=0x800000:t=fill';
const makeOne = async (name, model, minutes) => {
  const { job, prompt, values } = JOBS[model.kind];
  needFfmpeg();
  mkdirSync(join(HOME, 'made'), { recursive: true });
  const folder = mkdtempSync(join(HOME, 'made', 'test-'));
  if (model.kind === 'music') writeFileSync(join(folder, 'lyrics.txt'), '[Instrumental]\n');
  const picture = model.kind === '3d' && takes(model, 'image') ? join(folder, 'box.png') : undefined;
  if (picture) ffmpeg(['-f', 'lavfi', '-i', BOX, '-frames:v', '1', picture]);
  const given = { ...values, prompt, seed: '1', ...(picture ? { image: picture } : {}), ...(model.kind === 'music' ? { lyrics: join(folder, 'lyrics.txt') } : {}), ...(model.voices ? { voice: Object.keys(model.voices)[0] } : {}) };
  try {
    const { result: [file], seconds, memory } = await withoutModel(() => watched(() => generate(model, given, folder, minutes, name)));
    mkdirSync(SAMPLES, { recursive: true });
    const sample = join(SAMPLES, `${name}.${model.file}`);
    copyFileSync(file, sample);
    // Nothing here opens an object: "generate" has read its structure.
    const wrong = model.kind === '3d' ? [] : refusals(judge(model.kind, measure(file), { ...values, told: true }));
    return { works: wrong.length === 0, ...(wrong.length > 0 ? { why: wrong.join(' · ') } : {}), job, seconds, memory, sample };
  } finally { rmSync(folder, { recursive: true, force: true }); }
};

const TOOL = { type: 'function', function: { name: 'read_file', description: 'Reads some lines of a file', parameters: { type: 'object', properties: { path: { type: 'string' }, from: { type: 'integer' }, lines: { type: 'integer' } }, required: ['path', 'from', 'lines'] } } };
const CALLS = [['src/cart.mjs', 1, 40], ['docs/a guide.md', 12, 5], ['src/é/été.ts', 100, 1], ['test/"quoted".test.js', 7, 20], ['a/b/c/d.json', 0, 3]];
const post = async (agent, body, minutes) => {
  const r = await fetch(`${agent.url}/v1/chat/completions`, {
    method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer local' }, signal: AbortSignal.timeout(minutes * 60_000), body: JSON.stringify({ model: agent.model, temperature: 0, ...body }),
  });
  return r.ok ? r : stop(`the model answered ${r.status}: ${(await r.text()).slice(0, 300)}`);
};
const rightCall = async (agent, [path, from, lines], minutes) => {
  const r = await (await post(agent, { max_tokens: 4000, tools: [TOOL], messages: [{ role: 'user', content: `Call read_file on the file ${path}, from line ${from}, for ${lines} line(s).` }] }, minutes)).json();
  const calls = r.choices?.[0]?.message?.tool_calls ?? [];
  if (calls.length !== 1 || calls[0].function?.name !== 'read_file') return false;
  try { const a = JSON.parse(calls[0].function.arguments); return a.path === path && a.from === from && a.lines === lines; } catch { return false; }
};
const speedOf = async (agent, minutes) => {
  const start = Date.now(); let first; let last; let tokens; let left = ''; const decoder = new TextDecoder();
  const r = await post(agent, { max_tokens: 1200, stream: true, stream_options: { include_usage: true }, messages: [{ role: 'user', content: 'Write a JavaScript module that parses CSV text with quoted fields, line breaks inside quotes and a configurable separator, then its tests.' }] }, minutes);
  for await (const bytes of r.body) {
    const lines = (left + decoder.decode(bytes, { stream: true })).split('\n'); left = lines.pop();
    for (const line of lines.filter((l) => /^data: *\{/.test(l))) {
      const { choices, usage } = JSON.parse(line.slice(5));
      tokens = usage?.completion_tokens ?? tokens;
      const { content, reasoning_content: thought, reasoning } = choices?.[0]?.delta ?? {};
      if (content || thought || reasoning) { last = Date.now(); first ??= last; }
    }
  }
  if (first === undefined) stop('the model wrote nothing');
  // A server that does not count its tokens gives no speed: none is guessed.
  return { first: round((first - start) / 1000, 2), ...(tokens > 1 && last > first ? { speed: round((tokens - 1) / ((last - first) / 1000)) } : {}) };
};
// At a provider, the same five calls by the way that the mind takes: how fast it writes is its own affair, and is not paid for.
const farAnswer = async (agent, all) => {
  if (!(await serve(agent))) stop(`the provider "${agent.provider.name}" does not answer`);
  const tools = [{ name: TOOL.function.name, does: TOOL.function.description, args: TOOL.function.parameters }]; const start = Date.now(); const before = spentToday().money; let right = 0;
  for (const [path, from, lines] of CALLS) {
    const { calls } = await converse(agent, { messages: [{ role: 'user', text: `Call read_file on the file ${path}, from line ${from}, for ${lines} line(s).` }], tools, most: 4000, minutes: all.limits.agent_minutes, role: 'judge' });
    if (calls.length === 1 && calls[0].name === 'read_file' && isDeepStrictEqual(calls[0].args, { path, from, lines })) right += 1;
  }
  const works = right === CALLS.length; const cost = spentToday().money - before;
  return { works, ...(works ? {} : { why: `${right} of ${CALLS.length} tool calls right: an agent needs all of them` }), tools: `${right}/${CALLS.length}`, job: 'five questions', seconds: round((Date.now() - start) / 1000), ...(agent.price && { cost: moneyText(Math.max(0, cost), all.currency) }) };
};
const answer = async (name, all) => {
  const agent = textAgent(all, name); if (agent.provider) return farAnswer(agent, all); const before = wanted();
  try {
    if (!(await serve(agent, { minutes: 240 }))) stop('the model does not answer: "peer logs engine"');
    const minutes = all.limits.agent_minutes;
    const speed = await speedOf(agent, minutes);
    let right = 0;
    for (const call of CALLS) if (await rightCall(agent, call, minutes)) right += 1;
    const works = right === CALLS.length;
    return { works, ...(works ? {} : { why: `${right} of ${CALLS.length} tool calls right: an agent needs all of them` }), ...speed, tools: `${right}/${CALLS.length}` };
  } finally { want(before ?? DEFAULT_MODEL); }
};

// --- peer models test -------------------------------------------------------------------------------
const testable = (kind) => kind === 'text' || Object.hasOwn(JOBS, kind);
const testOne = async (all, name) => {
  const model = described(all, name);
  say(`${name}: ${model.provider ? `five tool calls, asked of the provider "${model.provider}"` : model.kind === 'text' ? 'its speed, then five tool calls' : JOBS[model.kind].job}`);
  let found;
  try { found = model.kind === 'text' ? await answer(name, all) : await makeOne(name, model, all.limits.make_minutes); } catch (e) {
    // What this machine interrupted says nothing of the model.
    if (e instanceof HostFailure) throw e;
    found = { works: false, why: e.message.slice(0, 2000) };
  }
  const result = { name, kind: model.kind, model: model.model, mark: markOf(model), ...found, machine: thisMachine(), peer: run('git', ['-C', APP, 'rev-parse', '--short', 'HEAD']).text, when: new Date().toISOString() };
  appendFileSync(FILE, `${JSON.stringify(result)}\n`);
  say(`${name}: ${sayMeasure(result)}${result.sample ? `\n  look at it, or listen to it: ${result.sample}` : ''}${result.works ? '' : `\n${result.why}`}`);
  return result;
};
export const testModels = async (asked) => {
  const all = settings();
  if (asked !== 'all') {
    if (asked !== DEFAULT_MODEL && !Object.hasOwn(all.models, asked)) stop(`unknown model "${asked}": "peer models"`);
    const { kind } = described(all, asked);
    if (!testable(kind)) stop(`${asked}: no test for ${kind} yet, only for text, ${Object.keys(JOBS).join(', ')}`);
  }
  const names = asked === 'all' ? [...new Set(MODEL_KINDS.filter(testable).map((k) => all.use[k]).filter(Boolean))] : [asked];
  const results = [];
  for (const name of names) results.push(await testOne(all, name));
  const lost = results.filter((r) => !r.works);
  if (lost.length > 0) stop(`${lost.length} of ${results.length} do not work here: ${lost.map((r) => r.name).join(', ')}`);
  say(`${results.length === 1 ? 'it works' : `all ${results.length} work`} here: "peer models" keeps these measures`);
};

// --- peer models add --------------------------------------------------------------------------------
// A server that already runs, here or elsewhere: it is written in the catalogue only if it answers fast enough to be of use.
const newName = (all, name, usage) => {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(name ?? '') || name === DEFAULT_MODEL) stop(`usage: ${usage}, a name of lower-case letters, digits and dashes`);
  if (Object.hasOwn(all.models, name)) stop(`"${name}" is already in the catalogue: choose another name, or "peer config unset models.${name}"`);
};
// A model of a provider. Nothing is bought for it: its provider is asked for its list, when there is a key to ask with.
export const addFrom = async (name, from, model) => {
  const all = machine(); newName(all, name, 'peer models add <name> --provider <provider> <model>');
  const provider = providerNamed(from, all.providers) ?? stop(`"${from}" is not a provider (built in: ${Object.keys(PROVIDERS).join(', ')}; yours go in "providers")`);
  const speaks = Object.keys(provider.at)[0]; const missing = keyMissing(spokenTo(provider, speaks)); let known = null;
  if (!missing) try { const r = await listOf(spokenTo(provider, speaks), speaks); if ([401, 403].includes(r.status)) stop(`the provider "${from}" refuses the key (${r.status}): "peer keys add ${from}" replaces it`); known = r.models?.length > 0 ? r.models : null; } catch (e) { if (e instanceof Stop) throw e; say(`the provider "${from}" does not answer now: the name of the model is not checked`); }
  if (!model) stop(`which one? peer models add ${name} --provider ${from} <model>${known ? `: ${known.slice(0, 40).map((m) => m.id).join(', ')}` : ''}`);
  const found = known?.find((m) => [model, `models/${model}`].includes(m.id));
  if (known && !found) { const near = known.filter((m) => model.split(/[/:-]/).some((w) => w.length > 2 && m.id.includes(w))); stop(`the provider "${from}" has no "${model}": ${(near.length > 0 ? near : known).slice(0, 20).map((m) => m.id).join(', ')}`); }
  setValue(`models.${name}`, JSON.stringify({ kind: 'text', provider: from, model, ...(found?.context && { context: found.context }) }));
  say([`${name}: ${model}, at the provider "${from}"${found ? '' : known ? '' : ', a name that nobody has checked'}. Nothing uses it yet, and nothing leaves until you say so:`, ...(missing ? [`  ${missing}`] : []), `  peer models test ${name}                       five questions, to see that it calls a tool right`,
    `  peer config set models.${name}.price '{ in: 3, out: 15 }'    its price for a million tokens, so that limits.spend holds it`, `  peer config set use.mind ${name}                it decides, and the model of this machine writes`].join('\n'));
};
export const addModel = async (name, address, id) => {
  const all = machine(); newName(all, name, 'peer models add <name> <url> [model]');
  if (!/^https?:\/\/[^\s/?#@]+(\/[^\s?#@]*)?$/.test(address ?? '')) stop('the address is http://… or https://…, such as http://192.168.1.20:8000');
  const url = address.replace(/\/+$/, '').replace(/\/v1$/, '');
  const list = await fetch(`${url}/v1/models`, { headers: { authorization: 'Bearer local' }, signal: AbortSignal.timeout(30_000) }).then((r) => (r.ok ? r.json() : null), () => null);
  const known = (Array.isArray(list?.data) ? list.data : []).map((x) => x?.id).filter((x) => typeof x === 'string' && x !== '');
  if (known.length === 0) stop(`${url}/v1/models does not answer with a model: start the server first`);
  const model = id ?? (known.length === 1 ? known[0] : stop(`which one? peer models add ${name} ${url} <model>: ${known.slice(0, 20).join(', ')}`));
  if (!known.includes(model)) stop(`this server has no "${model}": ${known.slice(0, 20).join(', ')}`);
  say(`${model} answers a first question, to measure its speed`);
  const { speed, first } = await speedOf({ url, model }, all.limits.agent_minutes);
  if (speed === undefined) stop('this server does not count its tokens (stream_options.include_usage): its speed cannot be measured, write the entry by hand in "peer config edit"');
  if (speed < 1) stop(`${speed} tokens a second: a review would take hours, nothing was written`);
  setValue(`models.${name}`, JSON.stringify({ kind: 'text', model, url }));
  say(`${name}: ${speed} tokens a second, first token in ${first} s. Give it one step first, such as a review: "peer help models"`);
  if (speed < 10) say('that is slow: raise limits.agent_silence_minutes, and keep it for a review');
};

export const listModels = () => {
  const m = machine(); const here = thisMachine(); const { bavail, bsize } = statfsSync(homedir());
  const line = (text) => `${' '.repeat(28)}${text}`;
  const chosen = (use) => ['mind', ...MODEL_KINDS, 'vision'].filter((k) => use?.[k]).map((k) => `${k} ${[use[k]].flat().join(', then ')}`).join(' · ');
  console.log(`this machine      ${here.chip}, ${here.memory} GB of memory, ${Math.floor((bavail * bsize) / 1e9)} GB of disk free\n`);
  console.log(`${DEFAULT_MODEL.padEnd(16)}${'text'.padEnd(12)}${m.engine.model}\n${line(sayMeasure(lastMeasure(m, DEFAULT_MODEL, here)))}`);
  Object.entries(m.models).forEach(([name, x]) => console.log([
    `${name.padEnd(16)}${x.kind.padEnd(12)}${x.model ?? x.run.split('\n')[0].slice(0, 80)}`, ...[x.provider && `at the provider "${x.provider}"${x.price ? `, ${x.price.in} and ${x.price.out} ${m.currency} for a million tokens read and written` : ', without a price'}`, x.license, x.install && `install: ${x.install}`, testable(x.kind) && sayMeasure(lastMeasure(m, name, here))].filter(Boolean).map(line),
  ].join('\n')));
  console.log(`\nused everywhere   ${chosen(m.use)}`);
  console.log(`\n${sayReaders(m)}\n`);
  Object.entries(m.projects).forEach(([name, p]) => {
    if (p.use) console.log(`${name}   ${chosen(p.use)}`);
    (p.parts ?? []).forEach((x) => console.log(`${name}, ${x.part}   ${chosen(x.use) || 'its own agents'}`));
  });
  const away = awayNow(m).filter((p) => p.away.length > 0); if (away.length > 0) console.log(`\nwhat leaves this machine for a model\n${away.flatMap((p) => p.away.map(({ agent, what }) => `  ${p.name}   ${agent.entry ?? agent.model}${agent.provider ? `, at the provider "${agent.provider.name}"` : ''}: ${what.join(', ')}${p.refused ? '. REFUSED by its settings' : ''}`)).join('\n')}`);
  const paid = spendLines(m); if (paid.length > 0) console.log(`\nspent at providers\n${paid.map((l) => `  ${l}`).join('\n')}`);
  console.log('\n"peer models test all" runs each model in use once and keeps its speed and its memory.');
};
