// What a person types about the models of a provider, and what Peer then does with them.
import { anthropicStream, imitate, openaiStream, refused, streamed } from './imitation.mjs';
import { ACCEPT, agents, examiner, file, go, home, host, put, RIGHT, world } from './scene.mjs';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import { test } from 'node:test';

const { BadSettings, HostFailure, MACHINE_FILE, machine, policyFor, Spent } = await import('../src/config.mjs');
const { ask, conversationOf, converseWith, minds, textAgent } = await import('../src/ask.mjs');
const { typed } = await import('../src/interfaces/cli/keys.mjs');
const { awayNow, doctorLines, usesEngine } = await import('../src/models/away.mjs');
const { KEYS_FILE, keepKey } = await import('../src/models/keys.mjs');
const { forgetReach } = await import('../src/models/reach.mjs');
const readJournal = (number) => readFileSync(join(host.taskFolder(number), 'journal.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
const KEY = 'test-key-0123456789abcdef';
const settings = (text) => writeFileSync(MACHINE_FILE, text);
// The command itself. `input` is what is sent to it.
const peer = (args, { input = '', env = {} } = {}) => new Promise((done) => { const c = spawn(process.execPath, [join(host.APP, 'src/cli.mjs'), ...args], { cwd: home, env: { ...process.env, PEER_HOME: home, ...env } }); let text = ''; [c.stdout, c.stderr].forEach((s) => s.on('data', (b) => { text += b; })); c.on('close', (code) => done({ code, text })); c.stdin.end(input); });
const list = (...ids) => (q, r) => { if (q.method !== 'GET') return refused(400, {})(q, r); r.writeHead(200, { 'content-type': 'application/json' }); return r.end(JSON.stringify({ data: ids.map((id) => ({ id, context_length: 400000 })) })); };

test('a key is sent to the command or typed unseen, never an argument, and no command repeats it', async () => {
  settings('projects: {}\n'); const all = [await peer(['keys', 'add', 'mistral', KEY])]; assert.equal(all[0].code, 1); assert.match(all[0].text, /never given as an argument/); assert.equal(existsSync(KEYS_FILE), false);
  all.push(await peer(['keys', 'add', 'mistral'], { input: `${KEY}\n` })); assert.match(all.at(-1).text, /kept in .*keys\.json, which you alone can read\. Next: peer models add <name> --provider mistral <model>/); assert.equal(statSync(KEYS_FILE).mode & 0o777, 0o600); assert.equal(JSON.parse(readFileSync(KEYS_FILE, 'utf8')).mistral, KEY);
  all.push(await peer(['keys'])); assert.match(all.at(-1).text, /✓ mistral +kept in .*, used by no model/); all.push(await peer(['keys', 'add', 'mistral'], { input: 'two words here' })); assert.match(all.at(-1).text, /not a key: expected one line, without a space/); all.push(await peer(['keys', 'add', 'nobody'], { input: KEY })); assert.match(all.at(-1).text, /"nobody" is not a provider/);
  all.push(await peer(['keys', 'remove', 'mistral'])); assert.match(all.at(-1).text, /forgotten here. At the provider it still works/); all.push(await peer(['keys'])); assert.match(all.at(-1).text, /no key/); all.push(await peer(['keys', 'show'])); assert.match(all.at(-1).text, /usage: peer keys/); all.forEach(({ text }) => assert.doesNotMatch(text, /test-key/));
});
test('what is typed is not shown, and can be corrected or left', async () => {
  const play = (...pieces) => { const input = new PassThrough(); const modes = []; input.setRawMode = (on) => modes.push(on); let shown = ''; const output = { write: (t) => { shown += t; } }; const answer = typed('The key: ', { input, output }).then((text) => ({ text }), (e) => ({ left: e.left })); pieces.forEach((p) => input.write(p)); return answer.then((a) => ({ ...a, modes, shown })); };
  assert.deepEqual(await play('abcx', '\x7f', 'd', '\r'), { text: 'abcd', modes: [true, false], shown: 'The key: \n' }); assert.equal((await play(`\x1b[200~${KEY}\x1b[201~`, '\n')).text, KEY); assert.equal((await play('abc', '\x03')).left, true);
});
test('a model of a provider is written once its name is known there, and nothing uses it yet', async () => {
  const there = await imitate(list('vendor/large-model', 'vendor/small-model')); settings(`providers: { work: { url: "${there.url}/v1", key: { env: TEST_WORK_KEY } } }\nprojects: { demo: { repo: me/demo } }\n`); const env = { TEST_WORK_KEY: KEY };
  assert.match((await peer(['models', 'add', 'large', '--provider', 'work'], { env })).text, /which one\?.*vendor\/large-model, vendor\/small-model/); assert.match((await peer(['models', 'add', 'large', '--provider', 'work', 'vendor/larger-model'], { env })).text, /has no "vendor\/larger-model": vendor\/large-model/); assert.match((await peer(['models', 'add', 'large', '--provider', 'nobody', 'a'], { env })).text, /"nobody" is not a provider/); assert.deepEqual(Object.keys(machine().models).includes('large'), false);
  const made = await peer(['models', 'add', 'large', '--provider', 'work', 'vendor/large-model'], { env }); assert.equal(made.code, 0, made.text); assert.match(made.text, /Nothing uses it yet/); const { kind, provider, model, context } = machine().models.large; assert.deepEqual([kind, provider, model, context], ['text', 'work', 'vendor/large-model', 400000]); assert.ok(there.seen.every((q) => q.method === 'GET' && q.headers.authorization === `Bearer ${KEY}`));
  assert.match((await peer(['models', 'add', 'large', '--provider', 'work', 'vendor/large-model'], { env })).text, /already in the catalogue/); const before = there.seen.length; const blind = await peer(['models', 'add', 'other', '--provider', 'work', 'vendor/any']); assert.equal(blind.code, 0, blind.text); assert.match(blind.text, /nobody has checked/); assert.match(blind.text, /TEST_WORK_KEY is not set/); assert.equal(there.seen.length, before);
});
test('"peer models test" asks a model of a provider five questions, and says what they cost', async () => {
  const right = (q, r) => { if (q.method === 'GET') return list('vendor/large-model')(q, r); const [, path, from, lines] = /on the file (.+), from line (\d+), for (\d+)/.exec(q.body.messages.at(-1).content); return streamed(openaiStream({ calls: [{ id: 'a', name: 'read_file', args: { path, from: Number(from), lines: Number(lines) } }] }))(q, r); };
  const there = await imitate(right); settings(`providers: { work: { url: "${there.url}/v1" } }\nmodels: { large: { kind: text, model: vendor/large-model, provider: work, price: { in: 100, out: 100 } } }\nprojects: { demo: { repo: me/demo } }\n`);
  const r = await peer(['models', 'test', 'large']); assert.equal(r.code, 0, r.text); assert.match(r.text, /5\/5 tool calls right · five questions in [\d.]+ s · for 0\.06 USD/); assert.equal(there.seen.filter((q) => q.method === 'POST').length, 5); assert.match((await peer(['models'])).text, /at the provider "work", 100 and 100 USD for a million tokens/);
  there.say((q, r2) => (q.method === 'GET' ? list('a')(q, r2) : streamed(openaiStream({ text: 'I cannot' }))(q, r2))); const bad = await peer(['models', 'test', 'large']); assert.equal(bad.code, 1); assert.match(bad.text, /0 of 5 tool calls right/);
});

// --- whether it answers -----------------------------------------------------------------------------
test('a provider is asked for its list, not for a word, and its answer is remembered', async () => {
  const there = await imitate(list('vendor/large-model')); const text = `providers: { work: { url: "${there.url}/v1" } }\nmodels: { large: { kind: text, model: vendor/large-model, provider: work } }\nuse: { text: large }\nprojects: { demo: { repo: me/demo } }\n`; settings(text); keepKey('work', KEY); const agent = () => textAgent(policyFor('demo'), 'large'); const ready = () => host.engineReady({ agent: agent() }); forgetReach('work');
  assert.deepEqual([await ready(), await ready(), await host.serve(agent())], [true, true, true]); assert.deepEqual(there.seen.map((q) => [q.method, q.path, q.body]), [['GET', '/v1/models', '']]);
  const again = async (say) => { forgetReach('work'); there.say(say); return ready(); }; assert.equal(await again(refused(404, {})), true, 'a provider without a list is there'); assert.equal(await again(refused(503, {})), false); await assert.rejects(again(refused(401, { error: { message: 'no' } })), (e) => e instanceof BadSettings && /refuses the key \(401\): "peer keys add work"/.test(e.message)); await assert.rejects(ready(), BadSettings, 'remembered');
  assert.doesNotMatch(readFileSync(join(home, 'providers.json'), 'utf8'), /test-key/); settings(text.replace('/v1" }', '/v2" }')); there.say(list('a')); assert.equal(await ready(), true, 'another address is another question'); rmSync(KEYS_FILE); settings(text.replace('provider: work', 'provider: mistral')); await assert.rejects(ready(), /no key for the provider "mistral"/);
});

// --- what Peer itself asks --------------------------------------------------------------------------
test('the studio and the documents speak to a provider in its language, pictures included', async () => {
  const messages = [{ role: 'system', content: 'You see.' }, { role: 'user', content: [{ type: 'text', text: 'Which colour?' }, { type: 'image_url', image_url: { url: 'data:image/png;base64,AAAA' } }] }, { role: 'assistant', content: 'Red.' }, { role: 'user', content: 'Sure?' }];
  assert.deepEqual(conversationOf(messages), { system: 'You see.', messages: [{ role: 'user', text: 'Which colour?', pictures: [{ mime: 'image/png', data: 'AAAA' }] }, { role: 'model', text: 'Red.' }, { role: 'user', text: 'Sure?' }] });
  const there = await imitate((q, r) => (q.method === 'GET' ? list('a')(q, r) : streamed(anthropicStream({ text: 'Yes.' }))(q, r))); settings(`providers: { work: { url: "${there.url}/v1", speaks: anthropic } }\nmodels: { large: { kind: text, model: vendor/large-model, provider: work, vision: true } }\nprojects: { demo: { repo: me/demo } }\n`); keepKey('work', KEY);
  assert.equal(await ask(policyFor('demo'), 'large', messages), 'Yes.'); const { path, headers, body } = there.seen.at(-1); assert.deepEqual([path, headers['x-api-key'], body.system[0].text], ['/v1/messages', KEY, 'You see.']); assert.deepEqual(body.messages[0].content.map((b) => b.type), ['image', 'text']); assert.deepEqual(body.messages[0].content[0].source, { type: 'base64', media_type: 'image/png', data: 'AAAA' });
  there.say((q, r) => (q.method === 'GET' ? list('a')(q, r) : streamed(anthropicStream({ text: '', finish: 'refusal' }))(q, r))); await assert.rejects(ask(policyFor('demo'), 'large', messages), /refuses to answer/);
});
test('the model that decides is the one that was named, and the next one only when it does not answer', async () => {
  const [first, second] = [await imitate((q, r) => (q.method === 'GET' ? list('a')(q, r) : streamed(openaiStream({ text: 'first' }))(q, r))), await imitate((q, r) => (q.method === 'GET' ? list('a')(q, r) : streamed(openaiStream({ text: 'second' }))(q, r)))];
  settings(`providers: { one: { url: "${first.url}/v1" }, two: { url: "${second.url}/v1" } }\nmodels: { large: { kind: text, model: vendor/large-model, provider: one }, other: { kind: text, model: vendor/other, provider: two } }\nuse: { mind: [large, other] }\nprojects: { demo: { repo: me/demo } }\n`); const all = minds(policyFor('demo')); assert.deepEqual(all.map((a) => a.entry), ['large', 'other']);
  const said = async () => { const r = await converseWith(all, { messages: [{ role: 'user', text: 'a' }], minutes: 1 }); return [r.text, r.by.entry]; }; assert.deepEqual(await said(), ['first', 'large']); assert.equal(second.seen.length, 0);
  first.say(refused(400, { error: { message: 'a question that is wrong' } })); await assert.rejects(said(), (e) => !(e instanceof HostFailure)); assert.equal(second.seen.length, 0, 'another model would not answer a wrong question better');
  first.say((q, r) => (q.method === 'GET' ? list('a')(q, r) : refused(401, { error: { message: 'no' } })(q, r))); assert.deepEqual(await said(), ['second', 'other']);
  // The money of the day is used: Peer waits, and does not go on with another one.
  first.say((q, r) => (q.method === 'GET' ? list('a')(q, r) : streamed(openaiStream({ text: 'first' }))(q, r))); settings(readFileSync(MACHINE_FILE, 'utf8').replace('provider: one }', 'provider: one, price: { in: 10000, out: 10000 } }') + 'limits: { spend: { day: 1 } }\n'); forgetReach('one'); const dear = minds(policyFor('demo')); const last = () => converseWith(dear, { messages: [{ role: 'user', text: 'a' }], minutes: 1 });
  assert.equal((await last()).text, 'first'); await assert.rejects(last(), (e) => e instanceof Spent); settings('projects: { demo: { repo: me/demo } }\nuse: { text: qwen4-35b }\n'); assert.deepEqual(minds(policyFor('demo')).map((a) => a.entry), ['qwen4-35b']);
});

// --- what leaves ------------------------------------------------------------------------------------
test('for each project it is said which model is elsewhere and for what, what is refused, and what is missing', () => {
  rmSync(KEYS_FILE, { force: true }); const text = 'models: { large: { kind: text, model: vendor/large-model, provider: mistral }, near: { kind: text, model: a/b, url: "http://192.168.1.9:1" } }\nagents: { reviewer: { model: large } }\nuse: { mind: [large, default] }\n'; const lines = () => doctorLines().map((l) => (l.ok ? `+ ${l.good}` : `- ${l.bad}`));
  settings(`${text}projects: { shop: { repo: me/shop }, closed: { repo: me/closed, grants: { cloud: false } }, local: { repo: me/local, use: { mind: near }, agents: { reviewer: { model: near } } } }\n`); const now = awayNow(); assert.deepEqual(now.map((p) => [p.name, p.refused, p.away.map((a) => a.agent.entry)]), [['shop', false, ['large']], ['closed', true, ['large']], ['local', false, []]]); assert.ok(now[0].away[0].what.includes('the step review') && now[0].away[0].what.includes('what it decides') && !now[0].away[0].what.includes('the step code'));
  const said = lines(); assert.match(said[0], /^\+ shop: what its work needs leaves for large, at the provider "mistral", for the step review/); assert.match(said[1], /^- closed refuses a model that is elsewhere, and is given large/); assert.equal(said[2], '+ local: no model elsewhere'); assert.match(said[3], /^- no key for the provider "mistral": "peer keys add mistral"/); assert.equal(said.length, 4);
  keepKey('mistral', KEY); settings(`${text}limits: { spend: { day: 5 } }\nprojects: { shop: { repo: me/shop } }\n`); assert.match(lines()[1], /^\+ large has no price \(models\.large\.price\): limits\.spend does not hold it/); settings('projects: { shop: { repo: me/shop } }\n'); assert.deepEqual([lines(), usesEngine()], [['+ no model in use is elsewhere: no code leaves for one'], true]);
  settings(`${text.replace('mind: [large, default]', 'text: large, diagram: large')}projects: { shop: { repo: me/shop } }\n`); assert.equal(usesEngine(), false, 'then its own server may be missing');
});
test('a work whose steps are made by a model of a provider keeps in its journal what each one used', async () => {
  const there = await imitate((q, r) => (q.method === 'GET' ? list('a')(q, r) : streamed(openaiStream({ text: 'yes' }))(q, r)));
  agents({ code: file('src/double.mjs', RIGHT), examiner, fair: ACCEPT, review: ACCEPT }, { extra: `providers: { work: { url: "${there.url}/v1" } }\nmodels: { large: { kind: text, model: vendor/large-model, provider: work, price: { in: 1000, out: 1000 } } }\nuse: { text: large }\n` });
  put(home, 'fake/ask.sh', `curl -sS -o /dev/null -H 'content-type: application/json' -d '{"messages":[{"role":"user","content":"a"}],"stream":true}' "$1/v1/chat/completions" && exec /bin/sh ${home}/fake/agent.sh "$2"\n`); settings(readFileSync(MACHINE_FILE, 'utf8').replace(`/bin/sh ${home}/fake/agent.sh {prompt}`, `/bin/sh ${home}/fake/ask.sh {url} {prompt}`)); keepKey('work', KEY);
  const r = await go(1, world(1), ['merge']); assert.equal(r.stage, 'merge'); const used = readJournal(1).filter((e) => e.type === 'used').map((e) => e.facts); assert.deepEqual(used.map((u) => `${u.step}: ${u.role} ${u.model} ${u.answers} ${u.in} ${u.out} ${u.money.toFixed(2)} ${u.currency}`).sort(), ['code: hand large 1 100 20 0.12 USD', 'hidden: judge large 1 100 20 0.12 USD', 'review: judge large 1 100 20 0.12 USD']);
});
