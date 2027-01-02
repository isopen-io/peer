// THE DOOR of an agent to the model of a provider. The sandbox holds what nobody has proven yet: no key enters it, nor the address
// of the provider. An agent speaks to this program, on this machine, behind a word that serves for one call.
//
// It lets through the questions of one language to one model, whatever the agent asks for, and adds the key outside. It counts what
// is used from what the provider answers, and closes with the call, or when the money given for it is used.

import { createServer } from 'node:http';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { BadSettings } from '../config.mjs';
import { without } from './keys.mjs';
import { overSpent, spend } from './spend.mjs';
import { inside, verdictOf } from './talk.mjs';
import { counter, pathOf, send, whole } from './wire.mjs';

// More questions at the same minute than any agent asks, and longer ones: whoever is in the box cannot fill this memory.
const AT_ONCE = 8; const LONGEST = 32 * 1024 * 1024;
const isMap = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

// --- what a question may hold -----------------------------------------------------------------------
// What is not here is left out: another model to fall back on, a faster price, a program or a server run by the provider.
const COMMON = ['messages', 'tools', 'tool_choice', 'temperature', 'top_p', 'top_k', 'stream', 'metadata', 'thinking'];
const FIELDS = {
  openai: [...COMMON, 'parallel_tool_calls', 'max_tokens', 'max_completion_tokens', 'min_p', 'frequency_penalty', 'presence_penalty', 'repetition_penalty', 'seed', 'stop', 'stream_options', 'response_format', 'reasoning', 'reasoning_effort', 'reasoning_split', 'include_reasoning', 'verbosity', 'store', 'user', 'prompt_cache_key', 'prompt_cache_retention', 'logit_bias', 'logprobs', 'top_logprobs', 'chat_template_kwargs', 'enable_thinking', 'tool_stream', 'usage'],
  responses: [...COMMON.filter((k) => k !== 'messages'), 'input', 'instructions', 'parallel_tool_calls', 'reasoning', 'text', 'include', 'max_output_tokens', 'stream_options', 'truncation', 'store', 'user', 'prompt_cache_key', 'prompt_cache_retention', 'previous_response_id'],
  anthropic: [...COMMON, 'system', 'max_tokens', 'stop_sequences', 'output_config', 'output_format', 'cache_control', 'context_management'],
};
// Replaced, or a mark of the program that asks: nobody misses them.
const UNSAID = ['model', 'client_metadata'];
// The tools that the agent itself runs, and the web where it was given: the others are programs of the provider, or other models.
const RUN_HERE = /^(function|custom|namespace|local_shell|shell|apply_patch|tool_search|bash_\d+|text_editor_\d+|memory_\d+|tool_search_tool_\w+)$/;
const ON_THE_WEB = /^web_(search|fetch)(_\w+)?$/;
const mayUse = (t, web) => isMap(t) && (t.type === undefined || (typeof t.type === 'string' && (RUN_HERE.test(t.type) || (web && ON_THE_WEB.test(t.type)))));
// An agent does not know who is behind the door: how a provider calls the longest answer (`most`) is said for it, and a field that
// says nothing ("strict: false") but that some refuse is not.
const plainTool = (t) => { if (t.function?.strict !== false) return t; const { strict, ...rest } = t.function; return { ...t, function: rest }; };
const suited = ({ max_tokens: a, max_completion_tokens: b, ...body }, most) => ({ ...body, ...(a ?? b) !== undefined && (most ? { [most]: a ?? b } : { ...(a !== undefined && { max_tokens: a }), ...(b !== undefined && { max_completion_tokens: b }) }), ...(Array.isArray(body.tools) && { tools: body.tools.map(plainTool) }) });
// → { body, left: the names of what was left out }. Pure.
export const narrowed = (asked, { speaks, model, web, most }) => {
  const body = Object.fromEntries(Object.entries(asked).filter(([k]) => FIELDS[speaks].includes(k))); const left = Object.keys(asked).filter((k) => !UNSAID.includes(k) && !Object.hasOwn(body, k));
  if (Array.isArray(body.tools)) { left.push(...body.tools.filter((t) => !mayUse(t, web)).map((t) => `the tool ${String(t?.type ?? t?.name).slice(0, 60)}`)); body.tools = body.tools.filter((t) => mayUse(t, web)); if (body.tools.length === 0 && asked.tools.length > 0) { delete body.tools; delete body.tool_choice; } }
  // A stream says what it used only when it is asked to.
  return { body: { ...(speaks === 'openai' ? suited(body, most) : body), model, ...(speaks === 'openai' && body.stream ? { stream_options: { ...(isMap(body.stream_options) ? body.stream_options : {}), include_usage: true } } : {}) }, left };
};

// --- what it answers --------------------------------------------------------------------------------
// In the form of each language, and without the name of the place.
const problem = (type, message, code) => JSON.stringify({ type: 'error', error: { type, message, ...(code === undefined ? {} : { code }) } });
const listed = ({ model, context }) => ({ id: model, type: 'model', object: 'model', display_name: model, created: 0, created_at: '1970-01-01T00:00:00Z', owned_by: 'peer', context_length: context });
const placeless = (text, { at, name }) => { const { host, hostname } = new URL(at); return [at, host, hostname].reduce((t, x) => t.split(x).join('the provider'), text).replace(/https?:\/\/[^\s"'<>)]+/gi, '(an address)').split(`"${name}"`).join('the provider'); };
// A server that repeats what it was sent would say the key. What may be its beginning waits for the next piece. Pure.
export const keyless = (key) => {
  const k = Buffer.from(key ?? ''); let held = Buffer.alloc(0); if (k.length === 0) return (b) => b;
  return (b, last = false) => {
    let all = Buffer.concat([held, b]); for (let i = all.indexOf(k); i !== -1; i = all.indexOf(k)) all = Buffer.concat([all.subarray(0, i), Buffer.from('‹hidden›'), all.subarray(i + k.length)]);
    let n = last ? 0 : Math.min(k.length - 1, all.length); while (n > 0 && !all.subarray(all.length - n).equals(k.subarray(0, n))) n -= 1;
    held = all.subarray(all.length - n); return all.subarray(0, all.length - n);
  };
};
const passed = (value, shape) => (typeof value === 'string' && shape.test(value) ? value : undefined);

// → { url, close, over, used, trouble, lost, left }
//   url      what the agent is given: what follows is /v1/…       over     whether nothing more will be let through
//   used     what each answer used so far                         trouble  an error that whoever called has to hear
//   lost     why the last question had no answer, or null         left     what was left out of the questions
export const openDoor = async (agent, { role = 'hand' } = {}) => {
  const running = new Set(); const { provider, speaks, model } = agent; const word = randomBytes(32).toString('base64url'); const mine = Buffer.from(`/${word}`);
  const used = []; const left = new Set(); let trouble = null; let lost = null; let open = true; const going = new Set();
  const ends = (e) => { trouble ??= e; };
  const count = (c) => { lost = null; try { used.push(spend({ agent, role, used: c.used() })); } catch (e) { ends(e); } const over = overSpent(agent); if (over) ends(over); };
  const say = (r, status, text, headers = {}) => { if (r.headersSent || r.destroyed) return; r.writeHead(status, { 'content-type': 'application/json', 'content-length': Buffer.byteLength(text), ...headers }); r.end(text); };
  const refuse = (r, status, type, message, headers) => say(r, status, problem(type, message), headers);
  const closed = (r) => refuse(r, 403, 'permission_error', 'this door is closed: Peer has ended this call');
  const serve = async (q, r) => {
    const at = q.url.indexOf('/', 1); const given = Buffer.from(at === -1 ? q.url : q.url.slice(0, at));
    if (given.length !== mine.length || !timingSafeEqual(given, mine)) { q.resume(); return refuse(r, 404, 'not_found_error', 'nothing is here'); }
    const [path, query] = q.url.slice(at).split('?'); const asks = path.replace(/^\/v1(?=\/)/, '');
    if (!open || trouble) { q.resume(); return closed(r); }
    if (q.method === 'GET' && asks === '/models') return say(r, 200, JSON.stringify({ object: 'list', data: [listed(agent)], has_more: false, first_id: model, last_id: model }));
    if (q.method === 'GET' && asks.startsWith('/models/')) return say(r, 200, JSON.stringify(listed(agent)));
    if (q.method !== 'POST' || asks !== pathOf(speaks) || path === asks) { q.resume(); return refuse(r, 404, 'not_found_error', `this door only answers POST /v1${pathOf(speaks)} and GET /v1/models`); }
    if (going.size >= AT_ONCE) { q.resume(); return refuse(r, 429, 'rate_limit_error', 'too many questions at once', { 'retry-after': '5' }); }
    const stopped = new AbortController(); let pay = () => {}; going.add(stopped); r.on('close', () => stopped.abort());
    try {
      let asked; try { asked = JSON.parse(await whole(q, LONGEST)); } catch (e) { return refuse(r, e.code === 'TOO_LARGE' ? 413 : 400, 'invalid_request_error', e.code === 'TOO_LARGE' ? `more than ${LONGEST / 1024 / 1024} MB` : 'the question is not JSON'); }
      if (!isMap(asked)) return refuse(r, 400, 'invalid_request_error', 'the question is not an object');
      const over = overSpent(agent); if (over) { ends(over); return closed(r); }
      const { body, left: out } = narrowed(asked, { speaks, model, web: agent.web, most: provider.most }); out.forEach((k) => left.size < 50 && left.add(k)); const text = JSON.stringify(body);
      const beta = passed(q.headers['anthropic-beta'], /^[\w.,\- ]{1,2000}$/); const version = passed(q.headers['anthropic-version'], /^\d{4}-\d\d-\d\d$/);
      const c = counter(speaks, text); let owed = true; pay = () => { if (owed) { owed = false; count(c); } };
      const a = await send(provider, `${pathOf(speaks)}${speaks === 'anthropic' && query === 'beta=true' ? '?beta=true' : ''}`, { speaks, body: text, signal: stopped.signal, headers: speaks === 'anthropic' ? { ...(beta && { 'anthropic-beta': beta }), ...(version && { 'anthropic-version': version }) } : {} });
      const wait = Object.fromEntries(['retry-after', 'retry-after-ms'].flatMap((k) => { const v = passed(a.headers[k], /^[\w ,:.+-]{1,64}$/); return v ? [[k, v]] : []; }));
      if (a.statusCode !== 200) { owed = false; return wrong(r, a.statusCode, await whole(a, 1024 * 1024), a.key, wait); }
      const clean = keyless(a.key); let done = false;
      if (!/event-stream/.test(a.headers['content-type'] ?? '')) {
        const said = await whole(a); let json; try { json = JSON.parse(said); } catch { pay(); return refuse(r, 502, 'api_error', 'the answer of the provider cannot be read'); }
        if (isMap(json?.error) && !json.choices && !json.content && !json.output) { owed = false; const { status, text: words } = inside(json.error); return wrong(r, status, words, a.key, wait); }
        c.event(json); pay(); return say(r, 200, clean(Buffer.from(said), true));
      }
      try {
        r.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-cache' });
        for await (const b of a) { c.hear(b); if (!r.write(clean(b)) && !r.destroyed) await new Promise((go) => { r.once('drain', go); r.once('close', go); }); }
        c.hear(Buffer.from('\n')); done = true;
      } finally { pay(); if (done) r.end(clean(Buffer.alloc(0), true)); else r.destroy(); }
      // A question that the agent leaves was asked all the same.
    } finally { going.delete(stopped); if (stopped.signal.aborted) pay(); }
  };
  // What the provider says is wrong: its words, which the agent may need, and nothing of where it is.
  const wrong = (r, status, text, key, wait) => {
    let j; try { j = JSON.parse(text); } catch { /* its words are not JSON */ } const e = (Array.isArray(j) ? j[0] : j)?.error ?? j ?? {}; const words = without(String((isMap(e) ? e.message : e) ?? text).slice(0, 2000), key); const then = verdictOf(status, text); const who = `the provider "${provider.name}"`;
    // The agent cannot settle these: a person does, and is told where.
    if (then === 'key') ends(new BadSettings(`${who} refuses the key (${status}): ${words.slice(0, 300)}. "peer keys add ${provider.name}" replaces it`));
    if (then === 'money') ends(new BadSettings(`${who} has no credit left for this key: ${words.slice(0, 300)}`));
    if (then === 'unknown') ends(new BadSettings(`${who} does not know the model "${model}", or has nothing at this address: ${words.slice(0, 300)}`));
    if (['key', 'money', 'unknown'].includes(then)) return closed(r);
    if (then === 'again') lost = `it answered ${status}`;
    return say(r, status >= 400 && status < 600 ? status : 502, problem(passed(e.type, /^[\w-]{1,60}$/) ?? 'api_error', placeless(words, provider), passed(e.code, /^[\w-]{1,60}$/)), wait);
  };
  const fell = (e, r) => { if (e instanceof BadSettings) { ends(e); return closed(r); } if (!r.destroyed) lost = without(e.message, null); return refuse(r, 502, 'api_error', 'the provider does not answer', { 'retry-after': '5' }); };
  const server = createServer({ keepAliveTimeout: 600_000, requestTimeout: 600_000, maxHeaderSize: 64 * 1024 }, (q, r) => { q.on('error', () => {}); r.on('error', () => {}); const one = serve(q, r).catch((e) => fell(e, r)).finally(() => running.delete(one)); running.add(one); });
  server.maxConnections = 64;
  await new Promise((done, fail) => { server.once('error', fail); server.listen(0, '127.0.0.1', done); });
  // What was under way is ended, and counted: then nothing is left of it.
  const close = async () => { open = false; going.forEach((s) => s.abort()); await new Promise((done) => { server.close(done); server.closeAllConnections(); }); await Promise.allSettled(running); };
  return { url: `http://127.0.0.1:${server.address().port}/${word}`, close, over: () => trouble !== null, used: () => used, trouble: () => trouble, lost: () => lost, left: () => [...left] };
};
