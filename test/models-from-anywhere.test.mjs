// A model may be anywhere: who answers for it, in which language, with which key, and one exchange with it.
import { anthropicStream, imitate, openaiStream, refused, streamed } from './imitation.mjs';
import { home } from './scene.mjs';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const { checkText, MACHINE_FILE, machine, policyFor } = await import('../src/config.mjs');
const { opencodeConfig, resolveAgent } = await import('../src/agents.mjs');
const { isElsewhere, isPrivate, languageOf, misfit, PROVIDERS, providerNamed, spokenTo } = await import('../src/models/providers.mjs');
const { forgetKey, keepKey, keyLines, keyMissing, keyOf, keyState, KEYS_FILE, without, withoutKeys } = await import('../src/models/keys.mjs');
const { argsFrom, asked, converse, fromAnthropic, fromOpenai, toAnthropic, toOpenai, verdictOf } = await import('../src/models/talk.mjs');
const { counter, reader, usedIn } = await import('../src/models/wire.mjs');

const KEY = 'test-key-0123456789abcdef'; const settings = (text) => writeFileSync(MACHINE_FILE, text);
const problem = (text) => { try { checkText('machine', text); return ''; } catch (e) { return e.message; } };

// --- the providers ----------------------------------------------------------------------------------
test('each provider says what it speaks, at a public address in https, and its own language comes first', () => {
  for (const name of ['anthropic', 'openai', 'google', 'mistral', 'openrouter', 'deepseek', 'groq', 'together', 'xai']) assert.ok(PROVIDERS[name], name);
  Object.values(PROVIDERS).flatMap((p) => Object.values(p.at)).forEach((at) => { assert.match(at, /^https:\/\/[^?#]+[^/]$/); assert.equal(isPrivate(at), false); });
  const of = (tool, name) => languageOf(tool, providerNamed(name));
  assert.deepEqual([of('opencode', 'anthropic'), of('claude', 'anthropic'), of('codex', 'openai'), of('opencode', 'openai'), of('mine', 'openai'), of(undefined, 'anthropic'), of('opencode', 'minimax'), of('codex', 'mistral')], ['anthropic', 'anthropic', 'responses', 'openai', 'openai', 'anthropic', 'anthropic', undefined]);
  assert.match(misfit('codex', providerNamed('mistral')), /codex speaks responses, and the provider "mistral" openai: give it the tool opencode or one of your own/); assert.equal(misfit('opencode', providerNamed('mistral')), null);
  const header = (name, speaks, own) => spokenTo(providerNamed(name, own), speaks).header;
  assert.deepEqual([header('anthropic', 'anthropic'), header('minimax', 'anthropic'), header('openai', 'openai'), header('work', 'anthropic', { work: { speaks: 'anthropic', url: 'https://models.example.com' } }), header('work', 'openai', { work: { url: 'https://x.example.com', header: 'api-key' } })], ['x-api-key', 'authorization', 'authorization', 'x-api-key', 'api-key']);
});
test('an address is of this network or not, and a key makes a neighbour a stranger', () => {
  for (const u of ['http://127.0.0.1:1', 'http://localhost:1', 'http://10.1.2.3', 'http://172.31.0.1', 'http://192.168.1.2:80/v1', 'http://100.100.0.1', 'http://[::1]:8', 'http://[fd00::1]', 'http://[fe80::1]', 'http://[::ffff:192.168.0.1]', 'http://studio', 'http://studio.local:8010', 'https://mac.example.ts.net']) assert.equal(isPrivate(u), true, u);
  for (const u of ['https://api.mistral.ai/v1', 'http://172.32.0.1', 'http://100.128.0.1', 'http://8.8.8.8', 'https://localhost.example.com', 'https://10.example.com', 'http://[2001:db8::1]', 'http://[::ffff:8.8.8.8]', 'not an address']) assert.equal(isPrivate(u), false, u);
  assert.equal(isElsewhere({ url: 'http://192.168.1.2:8010' }), false); assert.equal(isElsewhere({ url: 'http://192.168.1.2:8010' }, true), true); assert.equal(isElsewhere({ url: 'x', provider: { at: 'https://models.example.com/v1' } }), true);
});
test('a mistake about a provider names its line, and never repeats what may be a key', () => {
  const secret = 'sk-very-secret-0123456789';
  for (const wrong of [`providers: { mistral: { key: ${secret} } }`, `providers: { mistral: { key: { env: ${secret} } } }`, `providers: { mistral: { key: { value: ${secret} } } }`, `providers: { mistral: ${secret} }`, `providers: { work: { url: "https://me:${secret}@models.example.com/v1" } }`]) { const why = problem(wrong); assert.match(why, /providers\.(mistral|work)/); assert.doesNotMatch(why, /very-secret/, wrong); }
  assert.match(problem('providers: { work: {} }'), /providers\.work\.url: missing \(built in: anthropic/); assert.match(problem('providers: { work: { url: "http://models.example.com/v1" } }'), /use https/); assert.equal(problem('providers: { work: { url: "http://192.168.1.4:4000/v1" } }'), '');
  assert.match(problem('providers: { work: { url: "https://models.example.com/v1/chat/completions" } }'), /what comes before/); assert.match(problem('providers: { work: { speaks: french, url: "https://x.example.com" } }'), /speaks: expected openai, responses, anthropic/); assert.match(problem('providers: { mistral: { speaks: anthropic } }'), /no known address for anthropic/);
  assert.match(problem('models: { large: { kind: text, model: a/b, provider: nobody } }'), /models\.large\.provider: "nobody" is not known/); assert.match(problem('models: { large: { kind: text, model: a/b, provider: mistral, url: "http://x" } }'), /models\.large\.url: not with a provider/); assert.match(problem('models: { large: { kind: text, model: a/b, provider: mistral, price: { in: 1 } } }'), /price\.out: missing/);
  assert.match(problem('use: { mind: [] }'), /use\.mind: name at least one model/); assert.match(problem('use: { mind: [default, nobody] }'), /use\.mind: "nobody" is not a text model/); assert.equal(problem('use: { mind: [default, qwen4-35b] }'), ''); assert.match(problem('currency: "1"'), /currency/);
});
test('a tool and a model that do not speak the same language are refused when the settings are read, for each project', () => {
  const large = 'models: { large: { kind: text, model: vendor/large-model, provider: mistral }, own: { kind: text, model: vendor/other, provider: anthropic }, odd: { kind: text, model: vendor/odd, provider: codes } }\nproviders: { codes: { speaks: responses, url: "https://codes.example.com" } }\n';
  assert.equal(problem(`${large}use: { text: large }`), ''); assert.match(problem(`${large}agents: { builder: { tool: codex, model: large } }`), /agents\.builder: "large": the tool codex speaks responses, and the provider "mistral" openai: give it the tool opencode or one of your own/);
  assert.match(problem(`${large}agents: { reviewer: { tool: claude } }\nuse: { text: large }`), /agents\.reviewer: "large": the tool claude speaks anthropic/); assert.equal(problem(`${large}agents: { reviewer: { tool: claude, model: own } }\nuse: { text: large }`), '');
  assert.match(problem(`${large}projects: { shop: { repo: me/shop, agents: { builder: { tool: codex } }, use: { text: large } } }`), /projects\.shop\.agents\.builder: "large"/); assert.match(problem(`${large}agents: { reviewer: { tool: claude } }\nflow: [{ step: test, agent: builder }, { step: code, agent: builder }, { step: review, agent: reviewer, model: large }]`), /flow: step "review": "large"/);
  assert.match(problem(`${large}use: { mind: [default, odd] }`), /use\.mind: "odd": Peer itself speaks openai or anthropic, and the provider "codes" responses/); assert.match(problem(`${large}use: { vision: large }`), /sees no picture/);
});
test('an agent is given the language and the address of its model, and nothing changes without a provider', () => {
  settings('providers: { work: { url: "https://models.example.com" } }\nmodels: { large: { kind: text, model: vendor/large-model, provider: work, context: 400000, price: { in: 3, out: 15 } }, own: { kind: text, model: vendor/other, provider: anthropic, vision: true } }\nuse: { text: large }\nagents: { reviewer: { model: own } }\nprojects: { demo: { repo: me/demo } }\n');
  const all = policyFor('demo'); const builder = resolveAgent('builder', all); assert.deepEqual([builder.entry, builder.model, builder.speaks, builder.url, builder.context, builder.vision, builder.price, builder.provider], ['large', 'vendor/large-model', 'openai', 'https://models.example.com', 400000, false, { in: 3, out: 15 }, { name: 'work', at: 'https://models.example.com/v1', key: { kept: true }, needed: false, header: 'authorization' }]);
  const reviewer = resolveAgent('reviewer', all); assert.deepEqual([reviewer.speaks, reviewer.provider.at, reviewer.provider.needed, reviewer.vision], ['anthropic', 'https://api.anthropic.com/v1', true, true]);
  const template = JSON.parse(readFileSync(new URL('../templates/opencode.json', import.meta.url), 'utf8')); const given = (a) => opencodeConfig(template, { ...a, url: 'http://127.0.0.1:1/word' }).providers.local; assert.match(given(builder).package, /openai-compatible$/); assert.match(given(reviewer).package, /anthropic-compatible$/); assert.equal(given(reviewer).settings.baseURL, 'http://127.0.0.1:1/word/v1');
  settings('projects: { demo: { repo: me/demo } }\n'); assert.deepEqual(Object.keys(resolveAgent('builder', policyFor('demo'))).filter((k) => ['speaks', 'provider', 'price'].includes(k)), []);
});

// --- the keys ---------------------------------------------------------------------------------------
test('a key is kept in a file of its owner alone, read at the moment it serves, and never told', async () => {
  settings('providers: { env: { url: "https://a.example.com", key: { env: TEST_PROVIDER_KEY } }, said: { url: "https://b.example.com", key: { command: "echo said-by-a-command" } }, wrong: { url: "https://c.example.com", key: { command: "echo secret-in-the-output; exit 3" } }, open: { url: "http://192.168.1.9:1" } }\nmodels: { large: { kind: text, model: a/b, provider: mistral } }\n'); const of = (n) => providerNamed(n, machine().providers);
  await assert.rejects(keyOf(of('mistral')), /no key for the provider "mistral": "peer keys add mistral"/); assert.match(keyMissing(of('mistral')), /peer keys add mistral/); assert.equal(await keyOf(of('open')), null); assert.equal(keyMissing(of('open')), null);
  keepKey('mistral', `${KEY}\n`); assert.equal(await keyOf(of('mistral')), KEY); assert.equal(statSync(KEYS_FILE).mode & 0o777, 0o600); assert.equal(existsSync(join(home, 'keys.json')), true);
  assert.throws(() => keepKey('mistral', 'two words here'), /not a key/); assert.throws(() => keepKey('nobody', KEY), /not a provider/); assert.throws(() => keepKey('large', KEY), /it is a model, and a key is for its provider, mistral/); assert.throws(() => keepKey('env', KEY), /already says where this key is/);
  assert.doesNotMatch(JSON.stringify(keyLines()), new RegExp(KEY)); assert.deepEqual(keyLines().map((l) => [l.name, l.here]), [['env', false], ['mistral', true], ['open', false], ['said', true], ['wrong', true]]);
  await assert.rejects(keyOf(of('env')), /TEST_PROVIDER_KEY is not set where Peer runs/); process.env.TEST_PROVIDER_KEY = KEY; assert.equal(await keyOf(of('env')), KEY); assert.equal(withoutKeys({ A: '1', TEST_PROVIDER_KEY: KEY }).TEST_PROVIDER_KEY, undefined); assert.equal(withoutKeys({ A: '1' }).A, '1'); delete process.env.TEST_PROVIDER_KEY;
  assert.equal(await keyOf(of('said')), 'said-by-a-command'); await assert.rejects(keyOf(of('wrong')), (e) => /the key of "wrong" failed \(3\)/.test(e.message) && !/secret-in-the-output/.test(e.message));
  chmodSync(KEYS_FILE, 0o644); assert.throws(() => keyState(of('mistral')), /others can read/); chmodSync(KEYS_FILE, 0o600);
  assert.equal(without(`bad key ${KEY} here`, KEY), 'bad key ‹hidden› here'); forgetKey('mistral'); assert.throws(() => forgetKey('mistral'), /no key is kept for "mistral"/); await assert.rejects(keyOf(of('mistral')), /peer keys add/);
});

// --- the two languages ------------------------------------------------------------------------------
const TOOLS = [{ name: 'read', does: 'Reads a file', args: { type: 'object', properties: { path: { type: 'string' } } } }];
const SAID = [{ role: 'user', text: 'look', pictures: [{ mime: 'image/png', data: 'AAAA' }] }, { role: 'model', text: 'I read.', calls: [{ id: 'a', name: 'read', args: { path: 'x' } }, { id: 'b', name: 'read', args: null, problem: 'not JSON' }] }, { role: 'result', id: 'a', text: 'here' }, { role: 'result', id: 'b', text: 'write it again', bad: true }];
test('one conversation, in the two languages', () => {
  const o = toOpenai({ model: 'm', system: 'rules', messages: SAID, tools: TOOLS, most: 9, mostAs: 'max_completion_tokens' });
  assert.deepEqual(o.messages, [{ role: 'system', content: 'rules' }, { role: 'user', content: [{ type: 'text', text: 'look' }, { type: 'image_url', image_url: { url: 'data:image/png;base64,AAAA' } }] },
    { role: 'assistant', content: 'I read.', tool_calls: [{ id: 'a', type: 'function', function: { name: 'read', arguments: '{"path":"x"}' } }, { id: 'b', type: 'function', function: { name: 'read', arguments: '{"unreadable":"not JSON"}' } }] }, { role: 'tool', tool_call_id: 'a', content: 'here' }, { role: 'tool', tool_call_id: 'b', content: 'ERROR: write it again' }]);
  assert.deepEqual([o.max_completion_tokens, o.stream, o.tools[0].function.parameters], [9, undefined, TOOLS[0].args]); assert.deepEqual(toOpenai({ model: 'm', messages: [{ role: 'user', text: 'x' }] }), { model: 'm', messages: [{ role: 'user', content: 'x' }] }, 'a server of yours is asked as before');
  const a = toAnthropic({ model: 'm', system: 'rules', messages: SAID, tools: TOOLS }); const mark = { cache_control: { type: 'ephemeral' } };
  assert.deepEqual([a.max_tokens, a.system, a.tools, 'temperature' in a], [16000, [{ type: 'text', text: 'rules', ...mark }], [{ name: 'read', description: 'Reads a file', input_schema: TOOLS[0].args }], false]);
  assert.deepEqual(a.messages, [{ role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'AAAA' } }, { type: 'text', text: 'look' }] }, { role: 'assistant', content: [{ type: 'text', text: 'I read.' }, { type: 'tool_use', id: 'a', name: 'read', input: { path: 'x' } }, { type: 'tool_use', id: 'b', name: 'read', input: { unreadable: 'not JSON' } }] },
    { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'a', content: [{ type: 'text', text: 'here' }] }, { type: 'tool_result', tool_use_id: 'b', content: [{ type: 'text', text: 'write it again' }], is_error: true, ...mark }] }], 'the results of one turn are one message');
});
test('arguments that are not an object are a problem to show, never a crash', () => {
  assert.deepEqual(argsFrom('{"a":1}'), { args: { a: 1 } }); assert.deepEqual(argsFrom(''), { args: {} }); assert.deepEqual(argsFrom({ a: 1 }), { args: { a: 1 } }); assert.equal(argsFrom('[1]').args, null); assert.match(argsFrom('{"a":').problem, /not valid JSON/);
  const json = (calls, finish) => ({ choices: [{ finish_reason: finish, message: { content: null, tool_calls: calls } }], usage: { prompt_tokens: 3, completion_tokens: 2, total_tokens: 9 } });
  const r = fromOpenai(json([{ function: { name: 'read', arguments: '{"path"' } }, { id: 'x', function: { name: 'read', arguments: '{}' } }, { id: 'x', function: { name: 'read', arguments: '{}' } }], 'tool_calls')); assert.equal(r.stop, 'calls'); assert.equal(new Set(r.calls.map((c) => c.id)).size, 3, 'each call has its own name'); assert.match(r.calls[0].problem, /not valid JSON/);
  assert.equal(r.usage.out, 6, 'thoughts that only the total counts are counted'); assert.equal(fromOpenai(json([], 'length')).stop, 'length'); assert.deepEqual(fromOpenai(json([{ id: 'x', function: { name: 'read', arguments: '{}' } }], 'content_filter')).calls, [], 'a refusal runs nothing'); assert.equal(fromOpenai({ choices: [] }), null); assert.equal(fromAnthropic({}), null);
  assert.equal(fromAnthropic({ content: [], stop_reason: 'model_context_window_exceeded' }).stop, 'length'); assert.deepEqual(usedIn('anthropic', { input_tokens: 5, cache_read_input_tokens: 90, cache_creation_input_tokens: 5, output_tokens: 7 }), { in: 100, out: 7, cached: 90, written: 5 });
});

// --- one exchange -----------------------------------------------------------------------------------
const agentAt = (server, speaks = 'openai', more = {}) => ({ name: 'mind', model: 'vendor/large-model', url: `${server.url}`, context: 1000, speaks, provider: { name: 'work', at: `${server.url}/v1`, key: { kept: true }, needed: false, header: speaks === 'anthropic' ? 'x-api-key' : 'authorization' }, ...more });
const CALLS = [{ id: 'a', name: 'read', args: { path: 'src/été.mjs' } }, { id: 'b', name: 'read', raw: '{"path": ' }];
test('several calls at once come back whole, in each language, with what was used', async () => {
  settings('providers: { work: { url: "http://127.0.0.1:1" } }\n'); keepKey('work', KEY);
  const o = await imitate(streamed(openaiStream({ text: 'Je lis.', calls: CALLS, more: { reasoning_content: 'hm' } })), streamed(openaiStream({ text: 'Done.' }))); const agent = agentAt(o); const messages = [{ role: 'user', text: 'go' }];
  const first = await converse(agent, { system: 'rules', messages, tools: TOOLS }); assert.deepEqual([first.text, first.stop, first.calls[0], first.calls[1].args, first.usage], ['Je lis.', 'calls', { id: 'a', name: 'read', args: { path: 'src/été.mjs' } }, null, { in: 100, out: 20, cached: 40, written: 0 }]); assert.match(first.calls[1].problem, /not valid JSON/);
  assert.deepEqual([o.seen[0].path, o.seen[0].headers.authorization, o.seen[0].body.stream], ['/v1/chat/completions', `Bearer ${KEY}`, true]); messages.push({ role: 'model', ...first }, ...first.calls.map((c) => ({ role: 'result', id: c.id, text: c.problem ?? 'x', bad: Boolean(c.problem) })));
  assert.deepEqual([(await converse(agent, { messages })).stop, o.seen[1].body.messages[1].reasoning_content], ['end', 'hm'], 'its thoughts go back to the one who had them');
  const a = await imitate(streamed(anthropicStream({ thinking: 'hm', text: 'Je lis.', calls: [CALLS[0]] })), streamed(anthropicStream({ text: 'Done.' }))); const other = agentAt(a, 'anthropic'); const talk = [{ role: 'user', text: 'go' }];
  const r = await converse(other, { system: 'rules', messages: talk, tools: TOOLS }); assert.deepEqual([r.text, r.stop, r.calls, r.usage], ['Je lis.', 'calls', [CALLS[0]], { in: 100, out: 20, cached: 40, written: 10 }]); assert.deepEqual([a.seen[0].path, a.seen[0].headers['x-api-key'], a.seen[0].headers['anthropic-version'], a.seen[0].headers.authorization], ['/v1/messages', KEY, '2023-06-01', undefined]);
  talk.push({ role: 'model', ...r }, { role: 'result', id: 'a', text: 'x' }); await converse(other, { messages: talk }); assert.deepEqual(a.seen[1].body.messages[1].content[0], { type: 'thinking', thinking: 'hm', signature: 'signed' });
  await converse({ ...other, model: 'vendor/other' }, { messages: talk }); assert.deepEqual(a.seen[2].body.messages[1].content.map((b) => b.type), ['text', 'tool_use'], 'another model is not given thoughts that are not its own');
});
test('cut by length, refused, and arguments cut in the middle', async () => {
  const s = await imitate(streamed(openaiStream({ text: 'half', finish: 'length' })), streamed(openaiStream({ text: 'no', finish: 'content_filter' }))); const ask = (x, speaks) => converse(agentAt(x, speaks), { messages: [{ role: 'user', text: 'go' }], tools: TOOLS });
  assert.equal((await ask(s)).stop, 'length'); assert.equal((await ask(s)).stop, 'refused');
  const a = await imitate(streamed(anthropicStream({ finish: 'refusal', details: { category: 'x', explanation: 'not this' } })), streamed(anthropicStream({ calls: [CALLS[1]], finish: 'max_tokens' }))); const no = await ask(a, 'anthropic'); assert.deepEqual([no.stop, no.text, no.calls], ['refused', 'not this', []]);
  const cut = await ask(a, 'anthropic'); assert.equal(cut.stop, 'length'); assert.match(cut.calls[0].problem, /not valid JSON/); assert.equal(cut.calls[0].args, null);
});
test('a tired provider is left alone for as long as it asks, and a bounded number of times', async () => {
  const s = await imitate(refused(429, { error: { message: 'slow down' } }, { 'retry-after': '0.2' }), refused(529, { type: 'error', error: { type: 'overloaded_error', message: 'busy' } }, { 'retry-after-ms': '50' }), (q, r) => { r.writeHead(200, { 'content-type': 'text/event-stream' }); r.write('data: {"choices":[{"delta":{"content":"ha"}}]}\n\n'); setTimeout(() => r.destroy(), 20); }, streamed(openaiStream({ text: 'at last' })));
  const start = Date.now(); const r = await converse(agentAt(s), { messages: [{ role: 'user', text: 'go' }] }); assert.equal(r.text, 'at last', 'a half answer is never given'); assert.equal(s.seen.length, 4); assert.ok(Date.now() - start >= 250);
  const long = await imitate(refused(429, { error: { message: 'tomorrow' } }, { 'retry-after': '3600' })); await assert.rejects(converse(agentAt(long), { messages: [{ role: 'user', text: 'go' }], minutes: 1 }), /asks to wait 3600 seconds, more than this question may/); assert.equal(long.seen.length, 1);
  const dead = await imitate(refused(500, 'oops', { 'retry-after-ms': '1' })); await assert.rejects(converse(agentAt(dead), { messages: [{ role: 'user', text: 'go' }] }), /does not answer after 6 tries: it answered 500: oops/); assert.equal(dead.seen.length, 6);
  const mute = await imitate(() => {}); await assert.rejects(converse(agentAt(mute), { messages: [{ role: 'user', text: 'go' }], minutes: 0.005 }), /did not answer within 0.005 minutes/);
  assert.deepEqual([asked({ 'retry-after': '2' }), asked({ 'retry-after': new Date(10_000).toUTCString() }, 4000), asked({}), asked({ 'retry-after-ms': '30' })], [2000, 6000, undefined, 30]);
});
test('what a person must settle is said with what to do, and no key is in the words', async () => {
  const ask = async (...answers) => { const s = await imitate(...answers); return converse(agentAt(s), { messages: [{ role: 'user', text: 'go' }] }).then(() => assert.fail('answered'), (e) => ({ e, n: s.seen.length })); };
  const key = await ask(refused(401, { error: { message: `Incorrect API key provided: ${KEY}` } })); assert.match(key.e.message, /the provider "work" refuses the key \(401\).*"peer keys add work"/); assert.ok(!key.e.message.includes(KEY)); assert.equal(key.e.constructor.name, 'BadSettings'); assert.equal(key.n, 1);
  assert.match((await ask(refused(404, { error: { message: 'no such model' } }))).e.message, /does not know the model "vendor\/large-model"/); assert.match((await ask(refused(429, { error: { code: 'insufficient_quota', message: 'check your billing' } }))).e.message, /no credit left/); assert.match((await ask(refused(402, { error: { message: 'pay' } }))).e.message, /no credit left/);
  const large = await ask(refused(400, { error: { message: 'prompt is too long: 9 tokens > 8 maximum' } })); assert.equal(large.e.tooLong, true); assert.match((await ask(refused(400, { error: { message: 'bad schema' } }))).e.message, /answered 400: bad schema/); assert.match((await ask(refused(302, '', { location: 'http://elsewhere.example.com' }))).e.message, /answered 302/, 'a redirection is never followed with a key');
  const big = await ask((q, r) => { r.writeHead(200, { 'content-type': 'application/json' }); const b = Buffer.alloc(8 * 1024 * 1024, 32); const go = () => { while (!r.destroyed && r.write(b)); if (!r.destroyed) r.once('drain', go); }; go(); }); assert.match(big.e.message, /an answer of more than 64 MB/);
  assert.deepEqual([verdictOf(200 + 300, ''), verdictOf(422, 'x'), verdictOf(403, ''), verdictOf(413, '')], ['again', 'no', 'key', 'large']);
});
test('a server without a provider is asked as it always was', async () => {
  const s = await imitate((q, r) => { r.setHeader('content-type', 'application/json'); r.end(JSON.stringify({ choices: [{ message: { content: 'yes' } }] })); }); const r = await converse({ model: 'm', url: s.url }, { messages: [{ role: 'user', text: 'go' }] });
  assert.deepEqual([r.text, r.stop, s.seen[0].headers.authorization, s.seen[0].body], ['yes', 'end', 'Bearer local', { model: 'm', messages: [{ role: 'user', content: 'go' }] }]); const no = await imitate(refused(500, 'broken')); await assert.rejects(converse({ model: 'm', url: no.url }, { messages: [{ role: 'user', text: 'go' }] }), /the model answered 500: broken/); assert.equal(no.seen.length, 1);
  s.say(refused(200, { choices: [] })); assert.equal((await converse({ model: 'm', url: s.url }, { messages: [{ role: 'user', text: 'go' }] })).text, '', 'nothing said is an answer, as it was'); assert.equal(s.seen.length, 2);
});
test('what was used is heard in a stream cut anywhere, and guessed when nobody says it', () => {
  const body = Buffer.from(openaiStream({ text: 'héllo wörld', calls: [CALLS[0]] })); const c = counter('openai', '{}'); for (const b of body) c.hear(Buffer.from([b])); assert.deepEqual(c.used(), { in: 100, out: 20, cached: 40, written: 0 });
  const a = counter('anthropic', '{}'); a.hear(Buffer.from(anthropicStream({ text: 'hello' }))); assert.deepEqual(a.used(), { in: 100, out: 20, cached: 40, written: 10 });
  const r = counter('responses', '{}'); r.hear(Buffer.from(`data: ${JSON.stringify({ type: 'response.completed', response: { usage: { input_tokens: 9, output_tokens: 3, input_tokens_details: { cached_tokens: 2 } } } })}\n\n`)); assert.deepEqual(r.used(), { in: 9, out: 3, cached: 2, written: 0 });
  const g = counter('openai', JSON.stringify({ x: 'y'.repeat(390), image: `data:image/png;base64,${'A'.repeat(9000)}` })); g.hear(Buffer.from(openaiStream({ text: 'z'.repeat(400), usage: null }))); const used = g.used(); assert.equal(used.guessed, true); assert.equal(used.out, 100); assert.ok(used.in < 120);
  const heard = []; const hear = reader((e) => heard.push(e), 50); hear(Buffer.from(`data: {"a":"${'x'.repeat(100)}`)); hear(Buffer.from('"}\ndata: {"b":1}\n')); assert.deepEqual(heard, [{ b: 1 }]);
});
