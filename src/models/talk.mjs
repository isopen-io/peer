// ONE EXCHANGE WITH A MODEL, with tools, wherever it is and whichever of the two languages it speaks.
//
//   messages  { role: 'user', text, pictures } · { role: 'model', text, calls, kept } · { role: 'result', id, text, bad }
//   tools     { name, does, args: <JSON schema> }
//   →         { text, calls: [{ id, name, args, problem }], usage: { in, out, cached, written }, stop: 'end' | 'calls' | 'length' | 'refused', kept }
//
// Whoever calls adds the answer as it is: messages.push({ role: 'model', ...answer }). `kept` holds what the provider wants back
// unchanged, its thoughts above all: only the same model reads it. When you shorten or rewrite what was said before, drop `kept` in
// every message: thoughts about a conversation that changed are refused.

import { BadSettings, hostFailure, Stop, stop } from '../config.mjs';
import { without } from './keys.mjs';
import { overSpent, spend } from './spend.mjs';
import { counter, guessed, MOST, pathOf, reader, send, usedIn, whole } from './wire.mjs';

const isMap = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
// Who wrote a message: another model would not read its thoughts.
const writerOf = (agent) => `${agent.provider?.at ?? agent.url} ${agent.model}`;
const keptBy = (m, by) => (m.kept?.by === by ? m.kept : null);

// --- what a model asks for --------------------------------------------------------------------------
// Arguments that are not what was asked are given back as a problem: the caller shows it to the model, which writes them again.
export const argsFrom = (raw) => {
  if (isMap(raw)) return { args: raw };
  if (raw === undefined || raw === null || String(raw).trim() === '') return { args: {} };
  let args; try { args = JSON.parse(raw); } catch (e) { return { args: null, problem: `the arguments are not valid JSON (${e.message.split('\n')[0].slice(0, 120)}): ${String(raw).slice(0, 200)}` }; }
  return isMap(args) ? { args } : { args: null, problem: `the arguments are not a JSON object: ${String(raw).slice(0, 200)}` };
};
// A server that gives no name to a call, or the same one twice, gets one: each result must find its question.
const numbered = (calls) => calls.map((c, i) => ({ ...c, id: typeof c.id === 'string' && c.id !== '' && calls.findIndex((x) => x.id === c.id) === i ? c.id : `call_${i + 1}_${Math.random().toString(36).slice(2, 10)}` }));
// What could not be read goes back as words, since each language wants an object there.
const sentArgs = (c) => (isMap(c.args) ? c.args : { unreadable: String(c.problem ?? '').slice(0, 1000) });
const ended = (stop, calls) => (stop ?? (calls.length > 0 ? 'calls' : 'end'));

// --- the language "openai" --------------------------------------------------------------------------
const THOUGHTS = ['reasoning_content', 'reasoning_details', 'reasoning'];
const only = (from, names) => Object.fromEntries(names.filter((k) => from?.[k] !== undefined && from[k] !== null && from[k] !== '').map((k) => [k, from[k]]));
const shown = ({ mime, data }) => ({ type: 'image_url', image_url: { url: `data:${mime};base64,${data}` } });
export const toOpenai = ({ model, system, messages, tools = [], most, mostAs = 'max_tokens', stream, by }) => ({
  model,
  messages: [...(system ? [{ role: 'system', content: system }] : []), ...messages.map((m) => {
    if (m.role === 'result') return { role: 'tool', tool_call_id: m.id, content: m.bad ? `ERROR: ${m.text}` : String(m.text ?? '') };
    if (m.role === 'user') return { role: 'user', content: m.pictures?.length > 0 ? [{ type: 'text', text: m.text }, ...m.pictures.map(shown)] : m.text };
    return { role: 'assistant', content: m.text || (m.calls?.length > 0 ? null : ''), ...(m.calls?.length > 0 ? { tool_calls: m.calls.map((c) => ({ id: c.id, type: 'function', function: { name: c.name, arguments: JSON.stringify(sentArgs(c)) }, ...(keptBy(m, by)?.calls?.[c.id] ?? {}) })) } : {}), ...(keptBy(m, by)?.thoughts ?? {}) };
  })],
  ...(tools.length > 0 ? { tools: tools.map((t) => ({ type: 'function', function: { name: t.name, description: t.does, parameters: t.args } })) } : {}),
  ...(most ? { [mostAs]: most } : {}), ...(stream ? { stream: true, stream_options: { include_usage: true } } : {}),
});
export const fromOpenai = (json, by) => {
  const choice = json.choices?.[0]; const m = choice?.message; if (!isMap(m)) return null;
  const text = Array.isArray(m.content) ? m.content.filter((p) => p?.type === 'text').map((p) => p.text).join('') : m.content ?? '';
  const calls = numbered((Array.isArray(m.tool_calls) ? m.tool_calls : []).filter((c) => c?.function?.name).map((c) => ({ id: c.id, name: c.function.name, ...argsFrom(c.function.arguments), extra: only(c, ['extra_content']) })));
  const why = m.refusal || choice.finish_reason === 'content_filter' ? 'refused' : choice.finish_reason === 'length' ? 'length' : undefined;
  const thoughts = only(m, THOUGHTS); const extras = Object.fromEntries(calls.filter((c) => Object.keys(c.extra).length > 0).map((c) => [c.id, c.extra]));
  return {
    text: text || m.refusal || '', calls: why === 'refused' ? [] : calls.map(({ extra, ...c }) => c), usage: usedIn('openai', json.usage ?? choice.usage) ?? { in: 0, out: 0, cached: 0, written: 0 }, stop: ended(why, calls),
    ...(Object.keys(thoughts).length + Object.keys(extras).length > 0 ? { kept: { by, thoughts, calls: extras } } : {}),
  };
};
// The pieces of a stream, put back together as the answer they make. Null when it was cut before its end.
const thoughtsJoined = (all, more) => more.reduce((list, d) => {
  const same = list.find((x) => x.index !== undefined && x.index === d.index && x.type === d.type); if (!same) return [...list, { ...d }];
  for (const [k, v] of Object.entries(d)) same[k] = ['text', 'summary', 'data'].includes(k) && typeof v === 'string' && typeof same[k] === 'string' ? same[k] + v : v ?? same[k]; return list;
}, all);
export const wholeOpenai = (events) => {
  const m = { content: '', tool_calls: [] }; let finish = null; let usage; let over = false; let failed;
  for (const e of events) {
    if (e === null) { over = true; continue; }
    if (e.error) { failed = e.error; continue; }
    const c = e.choices?.[0]; usage = e.usage ?? c?.usage ?? usage; if (!c) continue;
    finish = c.finish_reason ?? finish; const d = c.delta ?? c.message ?? {};
    for (const k of ['content', 'refusal', 'reasoning_content', 'reasoning']) if (typeof d[k] === 'string') m[k] = (m[k] ?? '') + d[k];
    if (Array.isArray(d.reasoning_details)) m.reasoning_details = thoughtsJoined(m.reasoning_details ?? [], d.reasoning_details);
    for (const t of Array.isArray(d.tool_calls) ? d.tool_calls : []) {
      // Some servers give no number, or the same one to two calls: a new name is then a new call.
      const last = m.tool_calls.at(-1); let to = t.index === undefined ? (t.id && t.id !== last?.id ? undefined : last) : m.tool_calls.findLast((x) => x.at === t.index);
      if (to && t.id && to.id && t.id !== to.id && t.function?.name) to = undefined;
      if (!to) m.tool_calls.push(to = { at: t.index, function: { name: '', arguments: '' } });
      to.id ||= t.id; to.function.name ||= t.function?.name ?? ''; const a = t.function?.arguments; if (typeof a === 'string') to.function.arguments += a; else if (isMap(a)) to.function.arguments = a; if (t.extra_content) to.extra_content = t.extra_content;
    }
  }
  return failed ? { error: failed } : finish === null && !over ? null : { choices: [{ message: m, finish_reason: finish }], usage };
};

// --- the language "anthropic" -----------------------------------------------------------------------
const MARK = { cache_control: { type: 'ephemeral' } };
// What was read once is read again from the memory of the provider: up to the rules, and up to the last message.
const marked = (blocks) => blocks.map((b, i) => (i === blocks.length - 1 ? { ...b, ...MARK } : b));
const words = (text) => (String(text ?? '').trim() === '' ? [] : [{ type: 'text', text: String(text) }]);
export const toAnthropic = ({ model, system, messages, tools = [], most = 16_000, stream, by }) => {
  const turns = messages.map((m) => {
    if (m.role === 'result') return { role: 'user', content: [{ type: 'tool_result', tool_use_id: m.id, content: words(m.text), ...(m.bad ? { is_error: true } : {}) }] };
    if (m.role === 'user') return { role: 'user', content: [...(m.pictures ?? []).map(({ mime, data }) => ({ type: 'image', source: { type: 'base64', media_type: mime, data } })), ...words(m.text)] };
    return { role: 'assistant', content: keptBy(m, by)?.content ?? [...words(m.text), ...(m.calls ?? []).map((c) => ({ type: 'tool_use', id: c.id, name: c.name, input: sentArgs(c) }))] };
  }).filter((t) => t.content.length > 0);
  // All the results of one turn go in one message, or the model learns to ask for one thing at a time.
  const joined = turns.reduce((all, t) => (all.at(-1)?.role === t.role ? [...all.slice(0, -1), { role: t.role, content: [...all.at(-1).content, ...t.content] }] : [...all, t]), []);
  return {
    model, max_tokens: most, ...(system ? { system: marked(words(system)) } : {}),
    messages: joined.map((t, i) => (i === joined.length - 1 && t.role === 'user' ? { ...t, content: marked(t.content) } : t)),
    ...(tools.length > 0 ? { tools: tools.map((t) => ({ name: t.name, description: t.does, input_schema: t.args })) } : {}), ...(stream ? { stream: true } : {}),
  };
};
const REFUSED = { refusal: 'refused', max_tokens: 'length', model_context_window_exceeded: 'length' };
export const fromAnthropic = (json, by) => {
  if (!Array.isArray(json.content)) return null;
  const calls = json.content.filter((b) => b.type === 'tool_use').map((b) => ({ id: b.id, name: b.name, ...argsFrom(b.raw ?? b.input) })); const why = REFUSED[json.stop_reason];
  const text = json.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  // A call that cannot be read is not repeated as it was: the language has no place for it.
  const same = json.content.some((b) => !['text', 'tool_use'].includes(b.type)) && !calls.some((c) => c.problem);
  return { text: text || (why === 'refused' ? json.stop_details?.explanation ?? '' : ''), calls: why === 'refused' ? [] : calls, usage: usedIn('anthropic', json.usage) ?? { in: 0, out: 0, cached: 0, written: 0 }, stop: ended(why, calls), ...(same ? { kept: { by, content: json.content } } : {}) };
};
export const wholeAnthropic = (events) => {
  let m = null; let over = false; let failed; const blocks = []; const pieces = [];
  for (const e of events) {
    if (e === null) continue;
    if (e.type === 'error' || e.error) failed = e.error ?? { message: 'error' };
    else if (e.type === 'message_start') m = { ...e.message };
    else if (e.type === 'content_block_start') { blocks[e.index] = { ...e.content_block }; pieces[e.index] = ''; }
    else if (e.type === 'content_block_delta' && blocks[e.index]) {
      const b = blocks[e.index]; const d = e.delta ?? {};
      if (d.type === 'text_delta') b.text = (b.text ?? '') + d.text; else if (d.type === 'thinking_delta') b.thinking = (b.thinking ?? '') + d.thinking; else if (d.type === 'signature_delta') b.signature = d.signature; else if (d.type === 'input_json_delta') pieces[e.index] += d.partial_json;
    } else if (e.type === 'message_delta' && m) { m = { ...m, ...e.delta, usage: { ...m.usage, ...Object.fromEntries(Object.entries(e.usage ?? {}).filter(([, v]) => v !== null)) } }; over ||= Boolean(e.delta?.stop_reason); } else if (e.type === 'message_stop') over = true;
  }
  if (failed) return { error: failed }; if (!m || !over) return null;
  const content = blocks.filter(Boolean).map((b) => { const i = blocks.indexOf(b); if (b.type !== 'tool_use' || !pieces[i]) return b; const { args } = argsFrom(pieces[i]); return args ? { ...b, input: args } : { ...b, raw: pieces[i] }; });
  return { ...m, content };
};

const LANGUAGE = { openai: { to: toOpenai, from: fromOpenai, join: wholeOpenai }, anthropic: { to: toAnthropic, from: fromAnthropic, join: wholeAnthropic } };

// --- what goes wrong --------------------------------------------------------------------------------
// How long a server asks to be left alone, in milliseconds. Undefined when it does not say.
export const asked = (headers = {}, now = Date.now()) => {
  const ms = Number(headers['retry-after-ms']); if (Number.isFinite(ms) && headers['retry-after-ms'] !== undefined) return Math.max(0, ms);
  const after = headers['retry-after']; if (after === undefined) return undefined;
  const seconds = Number(after); const at = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(after) - now; return Number.isFinite(at) ? Math.max(0, at) : undefined;
};
const TIRED = [408, 409, 425, 429, 500, 502, 503, 504, 520, 521, 522, 523, 524, 529];
const SPENT = /insufficient_quota|insufficient[ _]balance|credit balance|billing|payment required/i;
const LARGE = /context[_ ](?:length|window|size)|prompt is too long|too many tokens|maximum context|exceed_context/i;
// What an answer that is not one means: try again, or whose turn it is now. Pure.
export const verdictOf = (status, text) => {
  if (status === 402 || (status === 429 && SPENT.test(text))) return 'money';
  if (status === 401 || status === 403) return 'key'; if (status === 404) return 'unknown';
  if (status === 413 || ([400, 422].includes(status) && LARGE.test(text))) return 'large';
  return TIRED.includes(status) || status >= 500 ? 'again' : 'no';
};
const sayingOf = (text) => { let j; try { j = JSON.parse(text); } catch { /* words, then */ } const e = (Array.isArray(j) ? j[0] : j)?.error ?? j?.message; return String((isMap(e) ? e.message : e) ?? text).replace(/\s+/g, ' ').trim().slice(0, 300); };
// Statuses that come inside an answer, or in the middle of a stream.
const NAMED = { overloaded_error: 529, rate_limit_error: 429, api_error: 500, authentication_error: 401, permission_error: 403, billing_error: 402, not_found_error: 404, request_too_large: 413, invalid_request_error: 400 };
export const inside = (error) => ({ status: Number.isInteger(error.code) && error.code >= 400 ? error.code : NAMED[error.type] ?? 500, text: JSON.stringify({ error }) });

// A server of this machine that goes away is started again by Peer, which then asks once more by itself.
const TRIES = 6; const TRIES_HERE = 3;
const nap = (ms, signal) => new Promise((done) => { const t = setTimeout(done, ms); signal?.addEventListener('abort', () => { clearTimeout(t); done(); }, { once: true }); });
const once = async (agent, to, body, { speaks, signal, silence, forget, by }) => {
  let r; try { r = await send(to, pathOf(speaks), { speaks, body, signal, silence, forget }); } catch (e) { if (e instanceof BadSettings) throw e; return { lost: e, ...(signal.aborted && { used: () => guessed(body, 0) }) }; }
  const { from, join } = LANGUAGE[speaks]; let used;
  try {
    if (r.statusCode !== 200) return { status: r.statusCode, headers: r.headers, key: r.key, text: await whole(r, 1024 * 1024) };
    const c = counter(speaks, body); used = () => c.used(); let json;
    if (/event-stream/.test(r.headers['content-type'] ?? '')) {
      const events = []; let size = 0; const hear = reader((e) => { events.push(e); c.event(e); });
      for await (const b of r) { size += b.length; if (size > 2 * MOST) { r.destroy(); throw Object.assign(new Error('an answer that does not end'), { code: 'TOO_LARGE' }); } hear(b); }
      hear(Buffer.from('\n')); json = join(events); if (json === null) return { lost: new Error('the answer was cut before its end'), used };
    } else { used = undefined; json = JSON.parse(await whole(r)); c.event(json); used = () => c.used(); }
    if (isMap(json?.error) && !json.choices && !json.content) return { ...inside(json.error), headers: r.headers, key: r.key };
    const said = isMap(json) ? from(json, by) : null; return said ? { said, used } : { odd: true, empty: isMap(json), used };
  } catch (e) { if (e instanceof SyntaxError) return { odd: true }; if (e.code === 'TOO_LARGE') return { large: e.message, used }; return { lost: e, used }; }
};
// `minutes` holds every try, and the waits between them. `most`, in tokens, is the longest answer.
// `role` says for whom it is counted: src/models/spend.mjs.
export const converse = async (agent, { system, messages, tools, minutes = 10, most, role = 'mind', signal: wanted } = {}) => {
  const speaks = agent.speaks ?? 'openai'; if (!LANGUAGE[speaks]) throw new BadSettings(`Peer itself speaks openai or anthropic, and "${agent.entry ?? agent.model}" ${speaks}`);
  // Without a provider: a server of yours, asked as it always was. With one, the answer comes as it is written: what stands between
  // here and there cuts a line that stays silent.
  const to = agent.provider ?? { at: `${agent.url}/v1` }; const far = Boolean(agent.provider); const who = far ? `the provider "${to.name}"` : 'the model'; const by = writerOf(agent);
  const body = JSON.stringify(LANGUAGE[speaks].to({ model: agent.model, system, messages, tools, most, mostAs: to.most, stream: far, by }));
  const until = Date.now() + minutes * 60_000; const signal = wanted ? AbortSignal.any([wanted, AbortSignal.timeout(minutes * 60_000)]) : AbortSignal.timeout(minutes * 60_000);
  let forget = false; let why = '';
  for (let n = 1; ; n += 1) {
    const over = far ? overSpent(agent) : null; if (over) throw over;
    const r = await once(agent, to, body, { speaks, signal, silence: far ? 10 * 60_000 : undefined, forget, by });
    // A half answer is paid like a whole one.
    if (far && r.used) spend({ agent, role, used: r.used() }); if (r.said) return r.said;
    // A server of this machine that says nothing has always been one that has nothing to say.
    if (!far && r.empty) return { text: '', calls: [], usage: { in: 0, out: 0, cached: 0, written: 0 }, stop: 'end' };
    if (wanted?.aborted) stop('the question to the model was left'); if (Date.now() >= until) return hostFailure(`${who} did not answer within ${minutes} minutes${why && ` (${why})`}`);
    if (r.large) stop(`${who} gave ${r.large}`);
    const text = r.text === undefined ? '' : without(sayingOf(r.text), r.key); why = r.status ? `it answered ${r.status}: ${text}` : r.odd ? 'its answer cannot be read' : without(r.lost?.message ?? 'the connection was lost', null);
    const then = r.status ? verdictOf(r.status, `${r.text}`) : 'again';
    if (then === 'key' && to.key?.command && !forget) { forget = true; continue; } forget = false;
    if (far && then === 'money') throw new BadSettings(`${who} has no credit left for this key: ${text}`);
    if (far && then === 'key') throw new BadSettings(`${who} refuses the key (${r.status}): ${text}. "peer keys add ${to.name}" replaces it`);
    if (far && then === 'unknown') throw new BadSettings(`${who} does not know the model "${agent.model}", or has nothing at this address: ${text}`);
    // Whoever holds the conversation may shorten it and ask again.
    if (then === 'large') throw Object.assign(new Stop(`${who} answered ${r.status}: ${text}`), { tooLong: true });
    // A server of this machine is not tired: what it refuses once, it refuses again, unless it is still loading its model.
    if (then !== 'again' || (!far && r.status && ![429, 503].includes(r.status))) stop(`${who} answered ${r.status}: ${text}`);
    const wait = asked(r.headers) ?? Math.min(60_000, (r.status === 429 ? 5000 : 1000) * 2 ** (n - 1)) * (0.75 + Math.random() / 2);
    if (n >= (far ? TRIES : TRIES_HERE)) return hostFailure(`${who} does not answer after ${n} tries: ${why}`);
    if (Date.now() + wait >= until) return hostFailure(`${who} asks to wait ${Math.ceil(wait / 1000)} seconds, more than this question may: ${why}`);
    await nap(wait, wanted);
  }
};
