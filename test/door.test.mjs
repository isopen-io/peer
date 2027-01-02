// The door of an agent to the model of a provider, and what its answers cost.
import { anthropicStream, imitate, openaiStream, refused, streamed } from './imitation.mjs';
import { home } from './scene.mjs';
import assert from 'node:assert/strict';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { join } from 'node:path';
import { after, test } from 'node:test';

const { MACHINE_FILE, machine, policyFor, Spent, Stop } = await import('../src/config.mjs');
const { resolveAgent } = await import('../src/agents.mjs');
const { keepKey } = await import('../src/models/keys.mjs');
const { keyless, narrowed, openDoor } = await import('../src/models/door.mjs');
const { chosenOf, costOf, dayFull, dayOf, overSpent, spend, spendLines, spentDays, spentOn, spentToday, workIs } = await import('../src/models/spend.mjs');
const { converse } = await import('../src/models/talk.mjs');
const { hindrances } = await import('../src/hindrance.mjs');

const KEY = 'test-key-0123456789abcdef'; const SPEND = join(home, 'spend.json');
// One model, whose provider is an imitation. → what resolveAgent gives for it
const modelOf = (there, { speaks = 'openai', more = '', price = '{ in: 3, out: 15, cached: 0.3 }' } = {}) => {
  writeFileSync(MACHINE_FILE, `providers: { work: { speaks: ${speaks}, url: "${there.url}/v1" } }\nmodels: { large: { kind: text, model: vendor/large-model, provider: work, context: 400000${price ? `, price: ${price}` : ''} } }\n${speaks === 'responses' ? 'agents: { builder: { tool: codex, model: large } }' : 'use: { text: large }'}\nprojects: { demo: { repo: me/demo } }\n${more}`);
  keepKey('work', KEY); return resolveAgent('builder', policyFor('demo'));
};
const doors = []; const opened = async (agent, options) => { const d = await openDoor(agent, options); doors.push(d); return d; }; after(() => Promise.all(doors.map((d) => d.close())));
const post = (door, path, body, headers = {}) => fetch(`${door.url}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) });
// As it is written: `fetch` would tidy the path first.
const raw = (door, path) => new Promise((done, fail) => { const { port, pathname } = new URL(door.url); const q = request({ port, host: '127.0.0.1', method: 'POST', path: `${pathname}${path}` }, (r) => { r.resume(); done(r.statusCode); }); q.on('error', fail); q.end(JSON.stringify(QUESTION)); });
const QUESTION = { model: 'vendor/another-one', messages: [{ role: 'user', content: 'hello' }], stream: true };

test('the door adds the key, asks for the chosen model whatever is asked, and gives the stream as it comes', async () => {
  const there = await imitate(streamed(openaiStream({ text: 'hello you' }))); const door = await opened(modelOf(there));
  assert.match(door.url, /^http:\/\/127\.0\.0\.1:\d+\/[\w-]{43}$/);
  const r = await post(door, '/v1/chat/completions', { ...QUESTION, models: ['vendor/another-one'], provider: { order: ['x'] }, service_tier: 'priority' }, { authorization: 'Bearer from-the-box', 'x-from-the-box': 'yes', cookie: 'a=b' });
  assert.deepEqual([r.status, r.headers.get('content-type')], [200, 'text/event-stream; charset=utf-8']); assert.equal(await r.text(), openaiStream({ text: 'hello you' }));
  const [asked] = there.seen; assert.deepEqual([asked.path, asked.body.model, asked.headers.authorization, asked.headers['x-from-the-box'], asked.headers.cookie], ['/v1/chat/completions', 'vendor/large-model', `Bearer ${KEY}`, undefined, undefined]);
  assert.deepEqual(Object.keys(asked.body).sort(), ['messages', 'model', 'stream', 'stream_options']); assert.deepEqual(door.left().sort(), ['models', 'provider', 'service_tier']);
  assert.deepEqual(door.used().map(({ in: i, out, cached, role, model }) => [i, out, cached, role, model]), [[100, 20, 40, 'hand', 'large']]); assert.ok(Math.abs(door.used()[0].money - (60 * 3 + 40 * 0.3 + 20 * 15) / 1e6) < 1e-12); assert.equal(door.over(), false);
});
test('nothing else is behind it: another word, another path, another method, a list that it answers itself', async () => {
  const there = await imitate(streamed(openaiStream({ text: 'no' }))); const door = await opened(modelOf(there)); const base = door.url.slice(0, door.url.lastIndexOf('/'));
  for (const path of ['/v1/chat/completions', `/${'x'.repeat(43)}/v1/chat/completions`, '/', '/v1/models']) assert.equal((await fetch(`${base}${path}`, { method: 'POST', body: '{}' })).status, 404, path);
  for (const path of ['/v1/responses', '/v1/messages', '/v1/files', '/v1/embeddings', '/v1/chat/completions/../files', '/v1/%2e%2e/v1/chat/completions', '/chat/completions', '/v1/fine_tuning/jobs', '/v1//chat/completions', '/v1/chat/completions/']) assert.equal(await raw(door, path), 404, path);
  assert.equal((await fetch(`${door.url}/v1/chat/completions`)).status, 404); assert.equal((await fetch(`${door.url}/v1/models`, { method: 'DELETE' })).status, 404);
  const list = await (await fetch(`${door.url}/v1/models`)).json(); assert.deepEqual(list.data.map((m) => [m.id, m.context_length]), [['vendor/large-model', 400000]]); assert.equal((await (await fetch(`${door.url}/v1/models/vendor/other`)).json()).id, 'vendor/large-model');
  assert.equal((await post(door, '/v1/chat/completions', 'not json')).status, 400); assert.equal((await post(door, '/v1/chat/completions', '[1]')).status, 400);
  assert.equal(there.seen.length, 0);
});
test('the other two languages go through the same door', async () => {
  const claude = await imitate(streamed(anthropicStream({ text: 'hello' }))); let door = await opened(modelOf(claude, { speaks: 'anthropic' }), { role: 'judge' });
  const r = await post(door, '/v1/messages?beta=true', { model: 'x', max_tokens: 10, system: [{ type: 'text', text: 'a' }], messages: [], stream: true, fallbacks: 'default' }, { 'x-api-key': 'from-the-box', 'anthropic-beta': 'one-2026-01-01,two', 'anthropic-version': '2023-06-01' });
  assert.equal(await r.text(), anthropicStream({ text: 'hello' })); const [asked] = claude.seen; assert.deepEqual([asked.path, asked.headers['x-api-key'], asked.headers['anthropic-beta'], asked.headers['anthropic-version'], asked.body.model, asked.body.fallbacks], ['/v1/messages?beta=true', KEY, 'one-2026-01-01,two', '2023-06-01', 'vendor/large-model', undefined]);
  assert.deepEqual(door.used().map(({ in: i, out, cached, written, role }) => [i, out, cached, written, role]), [[100, 20, 40, 10, 'judge']]); assert.equal((await post(door, '/v1/messages/count_tokens', {})).status, 404);
  const events = [{ type: 'response.output_text.delta', delta: 'hi' }, { type: 'response.completed', response: { usage: { input_tokens: 30, output_tokens: 4, input_tokens_details: { cached_tokens: 10 } } } }].map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('');
  const codex = await imitate(streamed(events)); door = await opened(modelOf(codex, { speaks: 'responses' })); assert.equal(await (await post(door, '/v1/responses', { model: 'x', input: 'hello', background: true, stream: true })).text(), events);
  assert.deepEqual([codex.seen[0].path, codex.seen[0].body.background], ['/v1/responses', undefined]); assert.deepEqual(door.used().map((u) => [u.in, u.out, u.cached]), [[30, 4, 10]]);
});
test('a question holds what an agent needs: no program of the provider, no web that was not given', () => {
  const tools = [{ type: 'function', function: { name: 'read' } }, { name: 'Bash', input_schema: {} }, { type: 'bash_20250124', name: 'bash' }, { type: 'web_search_20250305', name: 'web_search' }, { type: 'code_interpreter' }, { type: 'mcp', server_url: 'https://elsewhere.example.com' }];
  const of = (web) => narrowed({ messages: [], tools, tool_choice: 'auto' }, { speaks: 'anthropic', model: 'm', web }); assert.deepEqual(of(false).body.tools.map((t) => t.type), ['function', undefined, 'bash_20250124']); assert.equal(of(true).body.tools.length, 4); assert.deepEqual(of(false).left, ['the tool web_search_20250305', 'the tool code_interpreter', 'the tool mcp']);
  // How a provider calls the longest answer is known here, not by the agent; of a server of yours, nothing is known.
  const long = (most) => { const { model, messages, ...rest } = narrowed({ messages: [], max_completion_tokens: 9, tools: [{ type: 'function', function: { name: 'read', strict: false } }, { type: 'function', function: { name: 'write', strict: true } }] }, { speaks: 'openai', model: 'm', most }).body; return rest; };
  assert.deepEqual(long('max_tokens'), { max_tokens: 9, tools: [{ type: 'function', function: { name: 'read' } }, { type: 'function', function: { name: 'write', strict: true } }] }); assert.equal(long(undefined).max_completion_tokens, 9); assert.equal(long('max_completion_tokens').max_completion_tokens, 9);
  const none = narrowed({ input: 'a', client_metadata: {}, tools: [{ type: 'mcp' }], tool_choice: 'required' }, { speaks: 'responses', model: 'm' }); assert.deepEqual([Object.keys(none.body).sort(), none.left], [['input', 'model'], ['the tool mcp']]);
});
test('a server that repeats what it is sent does not say the key, even in two pieces', async () => {
  const clean = keyless('abcdef'); const out = ['xabc', 'def y ab', 'x abcd'].map((s) => String(clean(Buffer.from(s)))); assert.deepEqual([...out, String(clean(Buffer.alloc(0), true))], ['x', '‹hidden› y ', 'abx ', 'abcd']);
  const echo = (q, r) => { r.writeHead(200, { 'content-type': 'text/event-stream', 'x-key': KEY }); r.write(`data: {"said":"${q.headers.authorization.slice(0, 20)}`); setTimeout(() => r.end(`${q.headers.authorization.slice(20)}"}\n\n`), 30); };
  const there = await imitate(echo); const door = await opened(modelOf(there)); const r = await post(door, '/v1/chat/completions', QUESTION); assert.equal(await r.text(), 'data: {"said":"Bearer ‹hidden›"}\n\n'); assert.equal(r.headers.get('x-key'), null);
});
test('an error keeps the words that an agent needs, without the key nor the address; one that a person settles ends the call', async () => {
  const there = await imitate(); const at = `${there.url}/v1`; const agent = modelOf(there); let door = await opened(agent);
  there.say(refused(400, { error: { message: `this model reads 400000 tokens at most, see ${at}/help and https://docs.example.com/x. Key ${KEY}`, type: 'invalid_request_error', code: 'context_length_exceeded' } }));
  let r = await post(door, '/v1/chat/completions', QUESTION); let said = await r.text(); assert.equal(r.status, 400); assert.match(said, /400000 tokens at most/); assert.match(said, /context_length_exceeded/); assert.doesNotMatch(said, new RegExp(`${KEY}|${there.port}|example\\.com`)); assert.equal(door.trouble(), null);
  there.say(refused(429, { error: { message: 'slow down' } }, { 'retry-after': '7', 'x-where': at })); r = await post(door, '/v1/chat/completions', QUESTION); assert.deepEqual([r.status, r.headers.get('retry-after'), r.headers.get('x-where')], [429, '7', null]); assert.match(door.lost(), /429/);
  there.say(streamed(openaiStream({ text: 'back' }))); await (await post(door, '/v1/chat/completions', QUESTION)).text(); assert.equal(door.lost(), null);
  there.say(refused(401, { error: { message: `wrong key ${KEY}` } })); r = await post(door, '/v1/chat/completions', QUESTION); said = await r.text(); assert.equal(r.status, 403); assert.match(said, /door is closed/); assert.doesNotMatch(said, /wrong key/);
  assert.match(door.trouble().message, /the provider "work" refuses the key \(401\).*"peer keys add work" replaces it/); assert.doesNotMatch(door.trouble().message, new RegExp(KEY)); assert.equal(door.over(), true);
  const before = there.seen.length; assert.equal((await post(door, '/v1/chat/completions', QUESTION)).status, 403); assert.equal(there.seen.length, before, 'nothing more goes through');
  for (const [status, words, error] of [[402, 'no credit', /no credit left/], [404, 'no such model', /does not know the model "vendor\/large-model"/]]) { there.say(refused(status, { error: { message: words } })); door = await opened(agent); assert.equal((await post(door, '/v1/chat/completions', QUESTION)).status, 403); assert.match(door.trouble().message, error); }
  there.server.closeAllConnections(); await new Promise((done) => there.server.close(done)); door = await opened(agent); r = await post(door, '/v1/chat/completions', QUESTION); said = await r.text(); assert.equal(r.status, 502); assert.match(said, /does not answer/); assert.doesNotMatch(said, new RegExp(String(there.port))); assert.match(door.lost(), /ECONNREFUSED/);
});
test('the door closes with the call: what was under way is ended, and counted', async () => {
  let cut = false; const there = await imitate((q, r) => { r.writeHead(200, { 'content-type': 'text/event-stream' }); r.write(openaiStream({ text: 'a long answer that never ends' }).split('\n\n').slice(0, 4).join('\n\n')); r.on('close', () => { cut = true; }); }); const door = await opened(modelOf(there));
  const r = await post(door, '/v1/chat/completions', QUESTION); const reading = r.text().then(() => 'whole', () => 'cut'); await new Promise((go) => setTimeout(go, 100)); await door.close();
  assert.equal(await reading, 'cut'); assert.equal(cut, true); assert.deepEqual(door.used().map((u) => [u.guessed, u.in > 0]), [[true, true]]); await assert.rejects(post(door, '/v1/chat/completions', QUESTION));
  // An agent that leaves before the first word has asked all the same: it is no way round a limit.
  const slow = await opened(modelOf(await imitate(() => {}))); const left = new AbortController(); const asked = fetch(`${slow.url}/v1/chat/completions`, { method: 'POST', body: JSON.stringify(QUESTION), signal: left.signal }).catch(() => 'left'); await new Promise((go) => setTimeout(go, 100)); left.abort(); assert.equal(await asked, 'left'); await new Promise((go) => setTimeout(go, 100));
  assert.deepEqual([slow.used().map((u) => [u.guessed, u.in > 0, u.out]), slow.lost()], [[[true, true, 0]], null]);
});

// --- what it costs ----------------------------------------------------------------------------------
test('the price of what was read again, of what was kept, and of what was written', () => {
  const used = { in: 1_000_000, out: 100_000, cached: 400_000, written: 100_000 }; assert.equal(costOf(used), 0); const near = (x, y) => assert.ok(Math.abs(x - y) < 1e-9, `${x} ${y}`);
  near(costOf(used, { in: 3, out: 15 }), 0.5 * 3 + 0.4 * 3 + 0.1 * 3.75 + 1.5); near(costOf(used, { in: 3, out: 15, cached: 0.3, written: 6 }), 0.5 * 3 + 0.4 * 0.3 + 0.1 * 6 + 1.5);
});
test('tokens and money are kept by day, by work, by role and by model', async () => {
  rmSync(SPEND, { force: true }); const there = await imitate(streamed(openaiStream({ text: 'yes' }))); const agent = modelOf(there, { price: '{ in: 10000, out: 10000 }' }); workIs(() => ({ key: 'demo 7', since: 5 }));
  await converse(agent, { messages: [{ role: 'user', text: 'a' }] }); await converse(agent, { messages: [{ role: 'user', text: 'a' }], role: 'judge' }); const door = await opened(agent); await (await post(door, '/v1/chat/completions', QUESTION)).text(); workIs(() => null); await converse(agent, { messages: [{ role: 'user', text: 'a' }] });
  const today = spentToday(); assert.deepEqual([today.calls, today.in, today.out, today.cached, Number(today.money.toFixed(6))], [4, 400, 80, 160, 4.8]); assert.deepEqual(Object.entries(today.roles).map(([r, u]) => [r, u.calls]), [['mind', 2], ['judge', 1], ['hand', 1]]); assert.equal(today.models.large.calls, 4);
  const work = spentOn('demo 7'); assert.deepEqual([work.calls, Number(work.money.toFixed(6)), Number(work.counted.toFixed(6))], [3, 3.6, 3.6]); assert.match(spendLines()[0], new RegExp(`^${dayOf()}  400 tokens read \\(160 again\\), 80 written, in 4 answer\\(s\\): 4\\.80 USD  ·  mind 2\\.40 USD, judge 1\\.20 USD, hand 1\\.20 USD$`));
  const all = JSON.parse(readFileSync(SPEND, 'utf8')); all.days['2020-01-01'] = { calls: 1, money: 1 }; all.works.old = { last: 1, money: 1 }; writeFileSync(SPEND, JSON.stringify(all)); spend({ agent, role: 'hand', used: { in: 1, out: 1, cached: 0, written: 0 } }); assert.deepEqual([spentDays().length, spentOn('old')], [1, null], 'what is old is forgotten');
});
test('over the limit of the day Peer waits for the next one; over the limit of a work, that work stops, and a person gives it more', async () => {
  rmSync(SPEND, { force: true }); const there = await imitate(streamed(openaiStream({ text: 'yes' }))); const price = '{ in: 10000, out: 10000 }'; let agent = modelOf(there, { price, more: 'limits: { spend: { day: 2, work: 1 } }\n' }); const ask = () => converse(agent, { messages: [{ role: 'user', text: 'a' }] });
  let since = 1; workIs(() => ({ key: 'demo 8', since })); await ask();
  await assert.rejects(ask(), (e) => e instanceof Stop && !(e instanceof Spent) && e.person === true && /1\.20 USD spent on this work, and limits\.spend\.work is 1: raise it, or "peer retry"/.test(e.message)); assert.equal(there.seen.length, 1);
  const door = await opened(agent); assert.equal((await post(door, '/v1/chat/completions', QUESTION)).status, 403); assert.match(door.trouble().message, /spent on this work/); assert.equal(there.seen.length, 1, 'nothing was asked');
  since = 2; await ask(); workIs(() => null); assert.equal(Number(spentToday().money.toFixed(6)), 2.4);
  await assert.rejects(ask(), (e) => e instanceof Spent && /2\.40 USD spent today, and limits\.spend\.day is 2: Peer goes on tomorrow/.test(e.message));
  const blocks = () => hindrances(machine().limits, { power: () => ({ battery: null, hot: false }), free: () => 1e15 }).filter((h) => h.cause === 'spend'); assert.match(blocks()[0].text, /2\.40 USD spent today/); assert.equal(blocks()[0].blocks, true);
  // The model of this machine costs nothing: when nothing else is used, the day has no end.
  writeFileSync(MACHINE_FILE, readFileSync(MACHINE_FILE, 'utf8').replace('use: { text: large }', 'use: {}')); assert.deepEqual([chosenOf(machine()).includes('large'), dayFull(), blocks()], [false, null, []]); assert.equal(overSpent(resolveAgent('builder', policyFor('demo'))), null);
  // Without a price nothing is money, and no limit holds it.
  agent = modelOf(there, { price: '', more: 'limits: { spend: { day: 2, work: 1 } }\n' }); await ask(); assert.equal(dayFull(), null);
  // The answer that passes the limit is the last one of its door.
  rmSync(SPEND, { force: true }); agent = modelOf(there, { price, more: 'limits: { spend: { day: 1 } }\n' }); const last = await opened(agent); assert.equal((await post(last, '/v1/chat/completions', QUESTION)).status, 200); await new Promise((go) => setTimeout(go, 50)); assert.equal(last.over(), true); assert.ok(last.trouble() instanceof Spent);
});
