import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';

const home = mkdtempSync(join(tmpdir(), 'peer-models-'));
process.env.PEER_HOME = home;
const { checkText, MACHINE_FILE, policyFor } = await import('../src/config.mjs');
const { agentNamed, serve, served, usePart, useProject, wanted, withoutModel } = await import('../src/host.mjs');
const { commandFor, make, planMake } = await import('../src/make.mjs');
const { latestEngine, programOf } = await import('../src/services.mjs');
const { formatOf, isMedia, mermaidIn, partOf, plainPicture } = await import('../src/rules.mjs');

const PNG = "printf '\\211PNG\\r\\n\\032\\nrest'";
const SERVER = join(home, 'server.mjs');
writeFileSync(SERVER, `import { createServer } from 'node:http';
const [model, port] = process.argv.slice(2);
createServer((q, r) => { let b = ''; q.on('data', (d) => { b += d; }); q.on('end', () => { const asked = JSON.parse(b).model;
  r.writeHead(asked === model ? 200 : 404, { 'content-type': 'application/json' });
  r.end(JSON.stringify({ choices: [{ message: { content: '\`\`\`mermaid\\nflowchart LR\\n  A --> B\\n\`\`\`' } }] })); }); }).listen(Number(port), '127.0.0.1');`);
const port = await new Promise((done) => { const s = createServer().listen(0, '127.0.0.1', () => { const { port: p } = s.address(); s.close(() => done(p)); }); });
writeFileSync(MACHINE_FILE, `
engine: { model: small, port: ${port}, serve: "node ${SERVER} {model} {port}" }
models:
  broken: { kind: text, model: org/broken, serve: "sleep 60" }
  big: { kind: text, model: org/big, context: 9000, memory: 3G }
  far: { kind: text, model: org/far, url: "http://lan:1/" }
  paint: { kind: image, file: png, license: MIT, run: "${PNG.replaceAll('\\', '\\\\')} > {out}" }
  liar: { kind: image, file: png, run: "echo oops > {out}" }
  absent: { kind: music, file: wav, run: "no-such-program {prompt}", install: "brew install it" }
agents: { distant: { model: org/raw, url: "http://lan:2" } }
use: { image: paint }
projects:
  site: { repo: me/site }
  shop:
    repo: me/shop
    use: { text: big, music: absent }
    agents: { reviewer: { model: default } }
    parts:
      - { part: web, labels: [web], use: { text: far, image: liar } }
      - { part: player, titles: ["/player/i"], agents: { reviewer: { model: big } } }
`);

test('the choice closest to the work wins', () => {
  const model = (project, part, agent, step) => { useProject(project); usePart(part); const a = agentNamed(agent, step); return [a.model, a.url]; };
  const here = `http://127.0.0.1:${port}`;
  assert.deepEqual(model('site', undefined, 'builder'), ['small', here]);
  assert.deepEqual(model('site', undefined, 'distant'), ['org/raw', 'http://lan:2']);
  assert.deepEqual(model('shop', undefined, 'builder'), ['org/big', here]);
  assert.deepEqual(model('shop', undefined, 'reviewer'), ['small', here]);
  assert.deepEqual(model('shop', undefined, 'distant'), ['org/big', here]);
  assert.deepEqual(model('shop', 'web', 'reviewer'), ['org/far', 'http://lan:1']);
  assert.deepEqual(model('shop', 'player', 'reviewer'), ['org/big', here]);
  assert.deepEqual(model('shop', 'web', 'reviewer', 'default'), ['small', here]);
  assert.equal(agentNamed('builder', 'big').context, 9000);
  assert.deepEqual([policyFor('shop', 'web').use.image, policyFor('shop').use.image, policyFor('shop', 'web').use.music], ['liar', 'paint', 'absent']);
  assert.throws(() => usePart('nope'), /part: web or player/);
});
test('an issue belongs to the first part that matches its label or its title', () => {
  const { parts } = policyFor('shop');
  assert.equal(partOf({ title: 'Player: fix sound', labels: [{ name: 'web' }] }, parts), 'web');
  assert.equal(partOf({ title: 'Player: fix sound', labels: [] }, parts), 'player');
  assert.equal(partOf({ title: 'Other', labels: [{ name: 'ios' }] }, parts), undefined);
});
test('a model that does not exist, or makes something else, is refused with its key', () => {
  const refused = (text, reason) => assert.throws(() => checkText('machine', text), reason, text);
  refused('use: { text: qwen5 }', /use\.text: "qwen5" is not a text model \(known: default, qwen4-35b, nemochonk-nano\)/);
  refused('use: { video: flux2-klein }', /use\.video: "flux2-klein" is not a video model/);
  refused('agents: { builder: { model: qwen5 } }', /agents\.builder\.model: "qwen5"/);
  refused('agents: { builder: { model: qwen4-35b, url: "http://x" } }', /give its url in models\.qwen4-35b/);
  refused('flow: [{ step: code, agent: builder, model: ltx-2.5 }]', /step "code": "ltx-2.5" is not a text model/);
  refused('models: { mine: { kind: image } }', /models\.mine\.run: missing/);
  refused('models: { default: { kind: text, model: x } }', /models\.default: choose another name/);
  refused('projects: { p: { repo: a/b, parts: [{ part: x, use: { text: nope } }] } }', /projects\.p\.parts\[0\]\.use\.text/);
  refused('projects: { p: { repo: a/b, parts: [{ part: x, agents: { bilder: {} } }] } }', /agents\.bilder: unknown agent/);
  refused('projects: { p: { repo: a/b, parts: [{ part: x }, { part: x }] } }', /appears twice/);
  checkText('machine', 'agents: { builder: { model: org/own-identifier } }');
  for (const key of ['models: {}', 'use: {}', 'parts: []']) assert.throws(() => checkText('project', key), /unknown setting/, key);
});
test('NemoChonk Nano is there to be chosen, never chosen by itself', () => {
  const { models, use, engine } = checkText('machine', '');
  const m = models['nemochonk-nano'];
  assert.equal(use.text, 'default');
  assert.ok(!Object.values(use).includes('nemochonk-nano') && engine.model !== m.model);
  // Its own server, not Splash; a context below the length where llama.cpp fails on a Mac; no pictures.
  assert.match(m.serve, /^llama-server .*\{model\}.*\{port\}.*\{context\}/);
  assert.ok(m.context < 65536);
  assert.equal(m.vision, false);
  checkText('machine', 'use: { text: nemochonk-nano }');
  checkText('machine', 'projects: { p: { repo: a/b, use: { text: nemochonk-nano } } }');
});
test('words given to a generator never become a command or another setting', () => {
  const { models } = checkText('machine', '');
  const words = "a\"b'; rm -rf / #\nseed = 1";
  const { shell, config } = commandFor(models['ace-step'], { prompt: words, seed: '7', lyrics: '/l.txt' }, '/f');
  assert.equal(shell, "cd ~/ACE-Step-1.5 && uv run python cli.py --config '/f/generator.conf'");
  assert.ok(config.text.startsWith(`caption = ${JSON.stringify(words)}\nlyrics = "/l.txt"\n`));
  assert.ok(commandFor(models['flux2-klein'], { prompt: words, seed: '7' }, '/f').shell.includes("--prompt 'a\"b'\\''; rm -rf / #\nseed = 1' --output '/f/result.png'"));
});
test('a file is recognised by what it holds', () => {
  const b = (s) => Buffer.from(s, 'latin1');
  assert.equal(formatOf(b('\x89PNG\r\n')), 'png'); assert.equal(formatOf(b('RIFF0000WAVEfmt ')), 'wav');
  assert.equal(formatOf(b('0000ftypisom')), 'mp4'); assert.equal(formatOf(b('fLaC')), 'flac'); assert.equal(formatOf(b('<html>')), null);
  assert.ok(isMedia('voice', b('ID3'))); assert.ok(!isMedia('video', b('ID3'))); assert.ok(!isMedia('image', b('')));
  assert.equal(mermaidIn('Here:\n```mermaid\nflowchart LR\n  A --> B\n```\nDone'), 'flowchart LR\n  A --> B\n');
  assert.equal(mermaidIn('I cannot do that.'), null);
});

const until = async (yes) => { for (let i = 0; i < 100 && !yes(); i += 1) await new Promise((r) => setTimeout(r, 200)); assert.ok(yes()); };
const service = spawn(process.execPath, [new URL('../src/cli.mjs', import.meta.url).pathname, 'engine'], { env: process.env, stdio: 'ignore' });
after(() => service.kill('SIGTERM'));
test('the engine follows the work: another model, none while a generator works, then the first again', { timeout: 90_000 }, async () => {
  await until(served);
  useProject('shop');
  assert.ok(await serve(agentNamed('builder')));
  assert.equal(served().engine.model, 'org/big');
  assert.equal(served().engine.memory, '3G');
  await withoutModel(async () => assert.equal(served().engine, null));
  assert.equal(wanted(), 'big');
  assert.ok(await serve(agentNamed('reviewer')));
  assert.equal(served().engine.model, 'small');
  assert.equal(await serve(agentNamed('builder', 'broken'), { minutes: 0.1 }), false);
  assert.equal(wanted(), 'default');
});
test('the model server is out of date when its program has another version', async () => {
  await until(() => served()?.engine?.model === 'small');
  assert.equal(served().code, latestEngine());
  assert.equal(programOf(served().engine), realpathSync(join(dirname(process.execPath), 'node')));
  assert.notEqual(served().code, latestEngine({ serve: 'sh other' }));
  assert.equal(programOf({ serve: 'no-such-program {model}' }), ''); assert.equal(programOf(null), '');
});
test('peer make keeps a checked file and says where it comes from', { timeout: 90_000 }, async () => {
  const out = join(home, 'a.png');
  useProject('shop');
  await make('image', 'a lighthouse', { out, seed: '7' });
  assert.equal(formatOf(readFileSync(out)), 'png');
  const { name, prompt, seed, project, license } = JSON.parse(readFileSync(`${out}.json`, 'utf8'));
  assert.deepEqual({ name, prompt, seed, project, license }, { name: 'paint', prompt: 'a lighthouse', seed: '7', project: 'shop', license: 'MIT' });
  await assert.rejects(make('image', 'again', { out }), /already exists/);
  usePart('web');
  await assert.rejects(make('image', 'x', { out: join(home, 'b.png') }), /does not hold image/);
  assert.ok(!existsSync(join(home, 'b.png')));
  await assert.rejects(make('music', 'x', { out: join(home, 'c.wav') }), /code 127[\s\S]*brew install it/);
  await assert.rejects(make('3d', 'x'), /no 3d model yet/);
  usePart(undefined);
  await make('diagram', 'A then B', { out: join(home, 'd.mmd') });
  assert.equal(readFileSync(join(home, 'd.mmd'), 'utf8'), 'flowchart LR\n  A --> B\n');
});

test('a 3D object starts from a picture, and its file is read before it is kept', async () => {
  useProject('site');
  const glb = (json, { more = 0 } = {}) => { const j = Buffer.from(json.padEnd(Math.ceil(json.length / 4) * 4)); const h = Buffer.alloc(20); h.write('glTF'); [2, 20 + j.length + more, j.length].forEach((n, i) => h.writeUInt32LE(n, 4 + i * 4)); h.write('JSON', 16); return Buffer.concat([h, j]); };
  const said = join(home, 'said-3d'); const object = join(home, 'object'); const out = (n) => join(home, `${n}.glb`);
  const settings = readFileSync(MACHINE_FILE, 'utf8');
  writeFileSync(MACHINE_FILE, settings.replace('models:\n', `models:\n  solid: { kind: 3d, file: glb, run: "echo {image} {seed} > ${said}; cp ${object} {out}" }\n  worded: { kind: 3d, file: glb, run: "echo {prompt} > ${said}; cp ${object} {out}" }\n`));
  const photo = join(home, "a lamp's.png"); writeFileSync(photo, plainPicture([9, 9, 9], 8)); const go = (n, more) => make('3d', '', { name: 'solid', out: out(n), seed: '5', image: photo, ...more });
  try {
    writeFileSync(object, glb('{"meshes":[{}]}'));
    await go('lamp'); assert.equal(readFileSync(said, 'utf8'), `${photo} 5\n`); assert.deepEqual(readFileSync(out('lamp')), readFileSync(object));
    const kept = JSON.parse(readFileSync(`${out('lamp')}.json`, 'utf8'));
    assert.deepEqual([kept.kind, kept.image.file, kept.image.format, kept.image.sha256.length, kept.prompt], ['3d', "a lamp's.png", 'png', 64, undefined]); assert.ok(!JSON.stringify(kept.image).includes(home), 'no path of this computer');
    await assert.rejects(go('b', { image: undefined }), /describe what you want/); await assert.rejects(make('3d', 'a lamp', { name: 'solid', out: out('b') }), /solid starts from a picture: --image/);
    await assert.rejects(go('b', { image: join(home, 'none.png') }), /no picture at/); await assert.rejects(go('b', { image: said }), /not a png, jpg or webp/);
    await assert.rejects(go('b', { name: 'worded' }), /worded has no place for a picture/); await assert.rejects(make('image', 'x', { image: photo, out: join(home, 'z.png') }), /paint has no place for a picture/);
    await make('3d', 'a lamp', { name: 'worded', out: out('w') }); assert.equal(readFileSync(said, 'utf8'), 'a lamp\n');
    for (const [bytes, why] of [['oops', /not a glb/], [glb('{"meshes":[{}]}', { more: 9 }), /it says \d+ bytes and has/], [glb('{"meshes":[]}'), /no mesh/], [glb('{"mes'), /not JSON/], [glb('null'), /no mesh|not JSON/]]) { writeFileSync(object, bytes); await assert.rejects(go('b'), why); }
    assert.ok(!existsSync(out('b')));
  } finally { writeFileSync(MACHINE_FILE, settings); }
  // What Peer knows by itself: an entry to choose by hand, never a default.
  const { models, use } = policyFor('site'); assert.equal(models.trellis2.file, 'glb'); assert.equal(use['3d'], undefined);
  assert.match(commandFor(models.trellis2, { seed: '1', image: "/x/it's.png" }, '/f').shell, /--image '\/x\/it'\\''s\.png' --seed '?1'? --output '?\/f\/result\.glb/);
});
test('the model server that starts again is waited for, instead of passing for dead', { timeout: 60_000 }, async () => {
  const { want } = await import('../src/host.mjs'); want('default');
  service.kill('SIGTERM'); await until(() => !served());
  let next; const later = setTimeout(() => { next = spawn(process.execPath, [new URL('../src/cli.mjs', import.meta.url).pathname, 'engine'], { env: process.env, stdio: 'ignore' }); }, 1500);
  try { assert.ok(await serve(agentNamed('reviewer'))); } finally { clearTimeout(later); next?.kill('SIGTERM'); }
});
test('what can be refused without the model is refused before waiting for it', () => {
  usePart(undefined);
  assert.throws(() => planMake('diagram', 'x', { out: join(home, 'd.svg') }), /writes \.mmd files/);
  assert.throws(() => planMake('image', 'x', { out: join(home, 'a.png') }), /already exists/);
  assert.throws(() => planMake('opera', 'x'), /^Error: kind:/);
});
test('a server that finds its port still held tries again by itself', { timeout: 60_000 }, async () => {
  const { want } = await import('../src/host.mjs'); want('default'); await until(() => !served());
  // The engine of the test before no longer answers, but may hold the port for a moment more.
  const before = createServer(); const held = () => new Promise((r) => { const no = () => r(false); before.once('error', no); before.listen(port, '127.0.0.1', () => { before.off('error', no); r(true); }); });
  let mine = false; for (let i = 0; i < 100 && !(mine = await held()); i += 1) await new Promise((r) => setTimeout(r, 100)); assert.ok(mine);
  const next = spawn(process.execPath, [new URL('../src/cli.mjs', import.meta.url).pathname, 'engine'], { env: process.env, stdio: 'ignore' });
  try {
    await until(served); await new Promise((r) => setTimeout(r, 1500)); await new Promise((r) => before.close(r));
    assert.ok(await serve(agentNamed('reviewer'))); assert.equal(next.exitCode, null);
  } finally { next.kill('SIGTERM'); }
});
