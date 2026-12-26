import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

process.env.PEER_HOME = mkdtempSync(join(tmpdir(), 'peer-tiers-'));
const { checkText, machine, MACHINE_DEFAULTS } = await import('../src/config.mjs');
const { capFor, colibriAdvice, doctorLines, fits, freeDiskFor, largestCard, linesFor, sized, tierOf, verdict, writersFor } = await import('../src/tiers.mjs');
const settingsOn = (gb, raw = {}) => { const all = sized(MACHINE_DEFAULTS, raw, gb); return { ...all, ...raw, engine: { ...all.engine, ...raw.engine }, limits: { ...all.limits, ...raw.limits } }; };
const said = (gb, raw, more) => linesFor(settingsOn(gb, raw), { gb, os: 'macos', vram: 0, ...more });

test('four profiles by memory, unless the person says which', () => {
  assert.deepEqual([16, 32, 40, 48, 56, 64, 96, 112, 128, 512].map((gb) => tierOf(gb)), [24, 24, 24, 48, 48, 96, 96, 96, 128, 128]);
  assert.equal(tierOf(128, 48), 48);
});
test('each profile has its cap, and 8 GB stay free', () => {
  assert.deepEqual([[24, 16], [24, 32], [48, 48], [96, 64], [96, 96], [128, 256]].map(([t, gb]) => capFor(t, gb)), [8, 20, 36, 56, 64, null]);
  assert.deepEqual([24, 48, 96, 128].map((t) => writersFor(t)), [1, 1, 2, 3]);
  const room = (closes) => linesFor({ ...MACHINE_DEFAULTS, limits: { ...MACHINE_DEFAULTS.limits, writers: 2 } }, { gb: 128, os: 'linux', vram: 0, closes })[0].good;
  assert.match(room(true), /2 tasks/); assert.match(room(false), /one task/, 'where no port can be closed');
  assert.deepEqual([writersFor(128, 2), writersFor(48, 3)], [2, 1], 'a person lowers the number, and never raises it');
  assert.deepEqual([24, 48].map(freeDiskFor), [25, 40]);
});
test('a default follows the machine, what a person wrote does not, and a 48 GB Mac keeps today\'s', () => {
  assert.deepEqual(sized(MACHINE_DEFAULTS, {}, 48), MACHINE_DEFAULTS);
  assert.deepEqual([16, 32, 96, 256].map((gb) => sized(MACHINE_DEFAULTS, {}, gb).engine.memory), ['8G', '20G', '28G', '28G']);
  assert.equal(checkText('machine', 'engine: { memory: 44G }').engine.memory, '44G');
  assert.equal(checkText('machine', 'tier: 48').limits.free_disk_gb, 40);
  assert.equal(checkText('machine', 'tier: 24').limits.free_disk_gb, 25);
  assert.equal(machine().tier, 'auto');
  assert.throws(() => checkText('machine', 'tier: 50'), /tier: "50" is not one of auto, 24, 48, 96, 128/);
});
test('too large for the profile is a warning, too large for the machine is a refusal', () => {
  assert.deepEqual([fits(32, 48, 48), fits(40, 48, 48), fits(60, 48, 48), fits(0, 24, 16), fits(null, 48, 48)], ['ok', 'warn', 'refuse', 'ok', 'unknown']);
  const all = settingsOn(48, {}); all.models = { ...all.models, giant: { kind: 'text', model: 'x/y', memory: '90G' }, there: { kind: 'text', model: 'x/y', memory: '90G', url: 'http://10.0.0.2:8000' } };
  assert.match(verdict(all, 'giant', 48).why, /asks for about 90 GB, and this machine has 48/); assert.equal(verdict(all, 'there', 48).state, 'ok');
});
test('the check-up says the profile, the model it serves and why another one is heavy', () => {
  const small = said(48).map((l) => l.good).join('\n');
  assert.match(small, /profile 48: 48 GB of memory, 36 at most for a text model, room for one task/);
  assert.match(small, /serves unsloth\/Muse-Glimmer\S+ with 28G/); assert.match(small, /qwen4-35b fits/);
  assert.match(small, /nemochonk-nano asks for about 40 GB, above the 36/);
  assert.ok(said(48).every((l) => l.ok), 'a warning is nothing missing');
  const large = said(96).map((l) => l.good).join('\n');
  assert.match(large, /profile 96: .* 64 at most .* room for one task/, 'one, until you ask for more'); assert.match(large, /nemochonk-nano fits/);
  assert.match(said(96, { limits: { writers: 3 } })[0].good, /room for 2 tasks/);
  assert.ok(said(24).every((l) => l.ok), 'a model nobody uses is no fault');
  assert.equal(said(24, { use: { text: 'nemochonk-nano' } }).some((l) => !l.ok && /asks for about 40 GB, and this machine has 24/.test(l.bad)), true);
});
test('colibri is offered only where it was measured useful, and a refusal has its reason', () => {
  assert.equal(colibriAdvice({ os: 'linux', ram: 62, vram: 24 }).offer, true);
  assert.equal(colibriAdvice({ os: 'macos', ram: 128, vram: 0 }).offer, true);
  assert.match(colibriAdvice({ os: 'macos', ram: 48, vram: 0 }).why, /0\.30 token/);
  assert.match(colibriAdvice({ os: 'linux', ram: 62, vram: 12 }).why, /has 12 and 62/);
  assert.match(colibriAdvice({ os: 'linux', ram: 62, vram: 0 }).why, /no NVIDIA/);
  assert.deepEqual([largestCard('24564\n8188\n'), largestCard('[N/A]\n'), largestCard('')], [24, 0, 0]);
});
test('the check-up of this machine answers whatever it is', async () => { assert.match((await doctorLines())[0].good, /^profile \d+: \d+ GB/); });

test('a server elsewhere is measured, then written, and one too slow is not', async () => {
  const { addModel } = await import('../src/measures.mjs');
  let gap = 60; let models = [{ id: 'big-one' }];
  const server = createServer(async (q, r) => {
    r.setHeader('connection', 'close');
    if (q.url === '/v1/models') { r.end(JSON.stringify({ data: models })); return; }
    for await (const _ of q);
    const line = (x) => r.write(`data: ${JSON.stringify(x)}\n\n`);
    line({ choices: [{ delta: { content: 'a' } }] }); await new Promise((d) => setTimeout(d, gap));
    line({ choices: [{ delta: { content: 'b' } }] }); line({ choices: [], usage: { completion_tokens: gap > 80 ? 1.05 : 11 } }); r.end('data: [DONE]\n\n');
  }).listen(0, '127.0.0.1');
  await new Promise((d) => server.once('listening', d)); const url = `http://127.0.0.1:${server.address().port}`;
  try {
    await assert.rejects(addModel('colibri', 'ftp://x'), /http/); await assert.rejects(addModel('Bad.Name', url), /lower-case/); await assert.rejects(addModel('qwen4-35b', url), /already/);
    gap = 100; await assert.rejects(addModel('slow', url), /tokens? a second/); assert.equal(machine().models.slow, undefined);
    gap = 60; await addModel('colibri', `${url}/v1/`);
    assert.deepEqual(machine().models.colibri, { kind: 'text', model: 'big-one', url });
    models = [{ id: 'a' }, { id: 'b' }]; await assert.rejects(addModel('two', url), /a, b/);
    await addModel('two', url, 'b'); assert.equal(machine().models.two.model, 'b');
  } finally { server.close(); }
  await assert.rejects(addModel('gone', url), /does not answer/);
});
test('a model that this machine cannot hold is never asked of the engine, one that is only heavy is', async () => {
  const { setValue } = await import('../src/config.mjs'); const { serve, wanted } = await import('../src/host.mjs');
  setValue('models.giant', '{ kind: text, model: x/y, memory: 9000G }');
  await assert.rejects(serve({ entry: 'giant', url: 'http://127.0.0.1:8010', model: 'x/y' }), (e) => e.constructor.name === 'BadSettings' && /asks for about 9000 GB/.test(e.message));
  assert.equal(wanted(), 'default');
});
