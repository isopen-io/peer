// What a session writes for itself: run, corrected, proven, kept with its documentation, found again by the next one, and never on the
// computer of a person who has not agreed to that very run.
import { ACCEPT, agents, file, home, host, origin, put, RIGHT, seen, sh, VISIBLE } from './scene.mjs';
import { withoutSandbox } from './real-sandbox.mjs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const { checkText, NeedsApproval } = await import('../src/config.mjs'); const { runTask } = await import('../src/pipeline.mjs'); const { accept, note, openRequest } = await import('../src/requests.mjs');
const { readRun } = await import('../src/runs.mjs'); const { means, modules, programs } = await import('../src/toolbox.mjs');
const { byMeaning, byNeed, CARD, nearTo, readCard, readFound, toolsOf } = await import('../src/workshop.mjs');

const card = (name, { does = 'Counts the words of a text file, for a report on how long a text is', try: proof = 'sh try.sh', more = '', body = 'It takes the path of a text file and gives the number of its words on one line.\nIt does not read a PDF.\n\n    sh count.sh letter.txt\n' } = {}) => `---\nname: ${name}\ndescription: ${does}.\nmetadata:\n  use: sh count.sh <file>\n  try: ${proof}\n${more}---\n${body}`;
const at = (name) => `.peer-task/tools/${name}`; const COUNT = 'wc -w < "$1" | tr -d " "'; const TRY = 'printf "one two three" > in.tmp; test "$(sh count.sh in.tmp)" = 3';
const counter = (name = 'word-counter', { count = COUNT, proof = TRY, ...c } = {}) => `${file(`${at(name)}/${CARD}`, card(name, c))}${file(`${at(name)}/count.sh`, count)}${file(`${at(name)}/try.sh`, proof)}`;
const wants = (r) => file('.peer-task/run.json', JSON.stringify(r)); const RUN = { tool: 'word-counter', run: 'sh count.sh "$REPOSITORY/src/double.mjs"', why: 'to know how long the source is' };
const nth = (name, ways) => `mkdir -p ${home}/fake/times; echo x >> ${home}/fake/times/${name}; case $(wc -l < ${home}/fake/times/${name} | tr -d ' ') in\n${ways.map((w, i) => `${i === ways.length - 1 ? '*' : i + 1}) ${w.trimEnd()}\n;;`).join('\n')}\nesac`;
put(home, 'fake/bin/gh', '#!/bin/sh\ncase "$1 $2" in "pr list"|"api "*) echo \'[]\';; "pr create") echo https://x/pull/1;; *) exit 1;; esac\n'); chmodSync(join(home, 'fake/bin/gh'), 0o755); process.env.PATH = `${home}/fake/bin:${process.env.PATH}`;
let count = 0; const ask = () => { const { number: n } = openRequest('demo', `double ${count += 1}`); note('demo', n, { type: 'proposed', revision: 1, read: 2, title: 'double', body: '## Context\nsrc/double.mjs returns 0. Count the words of each text file first.\n\n## Done when\n- [ ] double(x) is twice x' }); accept('demo', n, 1); return n; };
const play = (code, more = {}) => agents({ test: file('test/double.test.mjs', VISIBLE), code: nth(`code${count}`, code), review: ACCEPT, examiner: file('.peer-task/hidden.json', '[]'), ...more });
const coded = () => seen('.prompt').filter((p) => p.includes('THE CODE.')); const events = (n, type) => readFileSync(join(host.taskFolder(n), 'journal.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l)).filter((e) => e.type === type).map((e) => e.facts);

test('a tool says what it does, how it is used and how it proves itself, in the open form of a skill', () => {
  const { card: c } = readCard(card('word-counter', { more: '  python: lxml, capstone==5.0.1\n  programs: go@1.24\n  beyond: "text-reader: it gives the text and never a number; other: no"\n' }), 'word-counter');
  assert.deepEqual([c.try, c.python, c.node, c.programs], ['sh try.sh', ['lxml', 'capstone==5.0.1'], [], ['go@1.24']]); assert.deepEqual(c.beyond, { 'text-reader': 'it gives the text and never a number', other: 'no' });
  for (const [text, why] of [['', /begins with its card/], ['---\na: [\n---\nx', /cannot be read/], [card('other'), /`name`/], [card('word-counter', { does: 'Counts' }), /`description`/], [card('word-counter', { body: 'Use it.' }), /after the card/], [card('word-counter', { body: 'line\n'.repeat(400) }), /300 lines/], [card('word-counter', { more: '  python: "--index-url=x"\n' }), /metadata\.python/]]) assert.match(readCard(text, 'word-counter').problem, why);
  const tool = (name, does) => ({ name, card: { does }, files: { [CARD]: Buffer.from(does) } }); const all = [tool('har-reader', 'Reads a HAR capture and lists the routes of its API'), tool('word-counter', 'Counts the words of a text file')];
  assert.deepEqual(nearTo(tool('har-routes', 'Lists the API routes that a HAR capture holds'), all).map((t) => t.name), ['har-reader']); assert.deepEqual(nearTo(tool('png-size', 'Says the width and the height of a PNG picture'), all), []); assert.equal(byNeed(all, 'count words in the letters')[0].name, 'word-counter');
});
test('what may be asked to run', () => {
  assert.deepEqual(readRun(JSON.stringify(RUN)).request, { ...RUN, where: 'sandbox', minutes: 10 }); assert.ok(readRun(JSON.stringify({ ...RUN, where: 'computer' }), { computer: true }).request);
  for (const bad of ['no', '[]', '{}', JSON.stringify({ ...RUN, tool: '../x' }), JSON.stringify({ ...RUN, run: 'a\nb' }), JSON.stringify({ ...RUN, why: 'x' }), JSON.stringify({ ...RUN, minutes: 9999 }), JSON.stringify({ ...RUN, where: 'computer' })]) assert.ok(readRun(bad).problem, bad);
});

test('a session writes a tool, corrects it until it is right, and leaves it to the next one, who adds to it', { timeout: 120_000 }, async () => {
  origin('tools'); const one = ask();
  play([`${file(`${at('word-counter')}/count.sh`, 'exit 3')}${wants(RUN)}`, `${counter('word-counter', { count: 'echo no such column >&2; exit 3' })}${wants(RUN)}`, wants(RUN), `${counter()}${wants(RUN)}`, file('src/double.mjs', RIGHT)]);
  await runTask(one); assert.equal(host.readTask(one).stage, 'open', host.readTask(one).stopped?.reason); const said = coded();
  assert.match(said[0], /What is missing, you write[\s\S]*No tool was made for this project yet/); assert.match(said[1], /word-counter has no SKILL\.md/); assert.match(said[2], /ended with 3: it failed[\s\S]*no such column/); assert.match(said[3], /the very program and the very command/); assert.match(said[4], /It ended with 0[\s\S]*<output>\n7\n<\/output>/);
  const [kept] = toolsOf('demo'); assert.deepEqual([kept.name, kept.version, kept.by], ['word-counter', 1, one]); assert.deepEqual(events(one, 'kept')[0].tools, ['word-counter']); assert.deepEqual(events(one, 'ran').map((e) => e.code), [3, 0]); assert.ok(!sh(host.P.work, 'ls-files').includes('tools'), 'nothing of it is delivered');

  // The next one finds it, may not write it again under another name, and may not break what others rely on.
  const two = ask(); const lines = 'if [ "$1" = --lines ]; then wc -l < "$2" | tr -d " "; else wc -w < "$1" | tr -d " "; fi';
  play([`${counter('text-words', { does: 'Counts the words in any text file' })}${wants({ ...RUN, tool: 'text-words' })}`, `rm -rf ${at('text-words')}\n${counter('word-counter', { count: 'wc -l < "$2"', proof: 'true' })}${file('src/double.mjs', RIGHT)}`, counter('word-counter', { count: lines, proof: `${TRY} && test "$(sh count.sh --lines in.tmp)" = 0` })]);
  await runTask(two); assert.equal(host.readTask(two).stage, 'open', host.readTask(two).stopped?.reason); const next = coded();
  assert.match(next[0], /Tools made here by sessions before you[\s\S]*`word-counter`: Counts the words/); assert.match(next[1], /text-words is near what is already there:\n- `word-counter`/); assert.match(next[2], /These tools are not yet fit[\s\S]*the proof of its version 1, which others rely on fails/);
  assert.equal(toolsOf('demo')[0].version, 2); assert.match(toolsOf('demo')[0].files['count.sh'].toString(), /--lines/); assert.equal(toolsOf('demo').length, 1);
  const cli = (...w) => spawnSync(process.execPath, [fileURLToPath(new URL('../src/cli.mjs', import.meta.url)), ...w], { encoding: 'utf8', env: { ...process.env, PEER_HOME: home } });
  assert.match(cli('tools').stdout, /word-counter {2}version 2/); assert.match(cli('tools', 'word-counter').stdout, /It does not read a PDF[\s\S]*count\.sh/); assert.deepEqual(toolsOf('other'), []); cli('tools', 'share', 'word-counter'); assert.equal(toolsOf('other')[0].name, 'word-counter'); cli('tools', 'remove', 'word-counter'); assert.equal(toolsOf('demo')[0].from, null); cli('tools', 'remove', 'word-counter'); assert.deepEqual(toolsOf('demo'), []);
});

test('on the computer of the person: one run, of that very text, when they agree', { timeout: 120_000 }, async () => {
  origin('outside'); const n = ask(); const mark = join(home, 'touched'); const outside = { ...RUN, run: `sh count.sh "${mark}"`, where: 'computer' }; const write = `echo a b > "$1"; mkdir -p out; cp "$1" out/copy.txt; echo token=abcdef123456; echo "in $\{REPOSITORY:-nothing}"`;
  play([`${counter('word-counter', { count: write, proof: 'true' })}${wants(outside)}`, `cp ${at('word-counter')}/out/copy.txt ${home}/came-back; ${wants(outside)}`, file('src/double.mjs', RIGHT)]);
  let asked; await assert.rejects(runTask(n), (e) => { asked = e.script; return e instanceof NeedsApproval && /outside the sandbox/.test(e.message); }); assert.ok(!existsSync(mark)); assert.ok(readFileSync(join(asked.folder, 'count.sh'), 'utf8').includes('cp "$1"'));
  await assert.rejects(runTask(n), NeedsApproval); await assert.rejects(runTask(n, undefined, { script: '000000000000' }), NeedsApproval); assert.ok(!existsSync(mark), 'another word is no agreement');
  const good = readFileSync(join(asked.folder, 'count.sh')); writeFileSync(join(asked.folder, 'count.sh'), 'echo changed'); await assert.rejects(runTask(n, undefined, { script: asked.hash }), NeedsApproval); writeFileSync(join(asked.folder, 'count.sh'), good);
  // It ran once: the same run is asked again.
  await assert.rejects(runTask(n, undefined, { script: asked.hash }), NeedsApproval); assert.equal(readFileSync(mark, 'utf8'), 'a b\n'); assert.equal(readFileSync(join(home, 'came-back'), 'utf8'), 'a b\n'); assert.match(coded()[1], /token=‹hidden›\nin nothing[\s\S]*What it made is in `\.peer-task\/tools\/word-counter\/out\/`: copy\.txt/);
  await runTask(n, undefined, { script: 'no' }); assert.equal(host.readTask(n).stage, 'open', host.readTask(n).stopped?.reason); assert.match(coded()[2], /did not let it run on their computer/); assert.deepEqual(events(n, 'ran').map((e) => [e.where, e.code]), [['computer', 0], ['computer', 'refused']]);
});
test('who may not, and what is never kept', { timeout: 120_000 }, async () => {
  origin('bounds'); const n = ask(); const key = ['AKIA', 'ABCDEFGHIJKLMNOP'].join('');
  play([`${wants({ ...RUN, where: 'computer' })}`, `${counter('word-counter', { count: `KEY=${key}; ${COUNT}` })}mkdir -p ${at('link')}; ln -s /etc ${at('link')}/etc\n${file('src/double.mjs', RIGHT)}`, 'true'], {}); const text = readFileSync(join(home, 'peer.yaml'), 'utf8'); writeFileSync(join(home, 'peer.yaml'), `${text}\ntoolbox: { computer: never }\n`);
  await runTask(n); assert.equal(host.readTask(n).stage, 'open'); assert.match(coded()[1], /this step runs nothing outside the sandbox/); assert.doesNotMatch(coded()[0], /computer of the person/); assert.match(coded()[2], /looks like a secret/); assert.match(coded()[2], /neither a file nor a folder/); assert.deepEqual(toolsOf('demo'), []);
  // A project held to a list of commands gets no way around it.
  const m = ask(); play([file('src/double.mjs', RIGHT)]); writeFileSync(join(home, 'peer.yaml'), readFileSync(join(home, 'peer.yaml'), 'utf8').replace('tool: fake }, reviewer', 'tool: fake, edit: true }, reviewer')); const { mayRun } = await import('../src/runs.mjs'); assert.equal(typeof mayRun, 'function'); await runTask(m);
});

// --- by meaning ---
test('the model finds a tool by what it does, whatever its words and its language; without its answer, words decide', { timeout: 120_000 }, async (t) => {
  assert.deepEqual(readFound('<think>{"tools": [] maybe}</think> ```json\n{"tools": [{"name": "b", "part": "some", "why": "a `part`\\n<x>"}, {"name": "b"}, {"name": "ghost", "part": "all"}]}\n```', ['a', 'b']), [{ name: 'b', part: 'some', why: 'a part x' }]); for (const no of ['', 'none', '{"tools": 3}', '{"tools": [', '{"tools":'.repeat(2000)]) assert.equal(readFound(no, ['a']), null); assert.deepEqual(readFound('{"tools": []}', ['a']), []);
  const asked = []; let answer = () => null; const model = createServer((q, r) => { let b = ''; q.on('data', (d) => { b += d; }); q.on('end', () => { r.setHeader('connection', 'close'); r.setHeader('content-type', 'application/json'); if (!b) return r.end('{"data":[]}'); const text = String(JSON.parse(b).messages.at(-1).content); if (text.includes('<shelf>')) asked.push(text); const said = answer(text); r.end(JSON.stringify({ choices: said === null ? [] : [{ message: { content: said } }] })); }); });
  await new Promise((d) => model.listen(0, '127.0.0.1', d)); t.after(() => model.close()); const url = `http://127.0.0.1:${model.address().port}`;
  const yaml = () => { const f = join(home, 'peer.yaml'); writeFileSync(f, readFileSync(f, 'utf8').replace('builder: { tool: fake }', `builder: { tool: fake, url: "${url}" }`)); };
  origin('meaning'); const one = ask(); play([`${counter()}${file('src/double.mjs', RIGHT)}`]); yaml(); await runTask(one); assert.equal(toolsOf('demo').length, 1); assert.equal(asked.length, 0, 'nothing is asked of an empty shelf');
  // Not one word in common: French, and another trade.
  const two = ask(); const french = (more) => counter('longueur-copie', { does: 'Dit combien de mots compte une copie, pour noter sa longueur', more });
  answer = (q) => (q.includes('<what>\nlongueur-copie') ? '{"tools": [{"name": "word-counter", "part": "all", "why": "the same number"}]}' : '{"tools": [{"name": "word-counter", "part": "some", "why": "it counts words"}]}');
  play([`${french('')}${wants({ ...RUN, tool: 'longueur-copie' })}`, `${french('  beyond: "word-counter: it cannot tell a title from the text of a copy"\n')}${file('src/double.mjs', RIGHT)}`]); yaml(); await runTask(two); assert.equal(host.readTask(two).stage, 'open', host.readTask(two).stopped?.reason);
  assert.match(coded()[0], /by their meaning\. Look at these first:\n- `word-counter`, for a part of it: it counts words/); assert.match(coded()[1], /longueur-copie is near what is already there:\n- `word-counter`/); assert.equal(toolsOf('demo').length, 2); assert.equal(asked.filter((q) => q.includes('<what>\nlongueur-copie')).length, 1, 'the same question is asked once');
  // A model that sees no kinship wins over words that look alike; one that does not answer leaves it to them.
  const shelf = toolsOf('demo'); const agent = { url, model: 'x' }; answer = () => '{"tools": []}'; assert.deepEqual(await byMeaning(agent, 'same', 'word-counter-2: counts words', shelf), []); answer = () => 'I do not know'; assert.equal(await byMeaning(agent, 'serve', 'another need', shelf), null); assert.equal(await byMeaning({ url: 'http://127.0.0.1:9', model: 'x' }, 'serve', 'x', shelf), null);
});

// --- what Peer fetches ---
const fake = (name, text) => { put(home, `fake/bin/${name}`, `#!/bin/sh\n${text}\n`); chmodSync(join(home, 'fake/bin', name), 0o755); };
const ANY = { toolbox: { download: 'auto', packages: 'any', computer: 'ask', python: [] } };
test('a package, a language or a program that nobody foresaw, as it was two weeks ago, and only when the owner lets it', async () => {
  fake('uv', `[ "$1" = --version ] && { echo uv; exit 0; }\necho "$@" >> ${home}/uv.log\nwhile [ $# -gt 0 ]; do [ "$1" = --target ] && mkdir -p "$2/lib"; shift; done`); fake('npm', `echo "$@" > ${home}/npm.log\nwhile [ $# -gt 0 ]; do [ "$1" = --prefix ] && mkdir -p "$2/node_modules/x"; shift; done`);
  const got = await means({ python: ['capstone==5.0.1', 'lxml'], node: ['@scope/x@1.2.3'] }, ANY); assert.equal(got.problem, undefined); assert.match(got.env.PYTHONPATH, /open-python-/); assert.ok(existsSync(join(got.env.NODE_PATH, 'x')));
  const asked = readFileSync(join(home, 'uv.log'), 'utf8'); assert.match(asked, /--only-binary :all: --exclude-newer \d{4}-\d\d-\d\d capstone==5\.0\.1 lxml/); assert.match(readFileSync(join(home, 'npm.log'), 'utf8'), /--ignore-scripts[\s\S]*--before=\d{4}-\d\d-\d\d[\s\S]*@scope\/x@1\.2\.3/);
  await means({ python: ['lxml', 'capstone==5.0.1'] }, ANY); assert.equal(readFileSync(join(home, 'uv.log'), 'utf8'), asked, 'it is there already');
  const closed = { toolbox: { ...ANY.toolbox, packages: 'listed' } }; assert.match((await means({ python: ['lxml'] }, closed)).problem, /no lxml/); assert.match(modules(['x'], closed).problem, /fetches no package/); assert.match((await means({ python: ['lxml'] }, { ...ANY, grants: { web: false } })).problem, /no lxml/); assert.match(modules(['--registry=http://e'], ANY).problem, /no name/); assert.match((await programs(['no-such-program-x'], closed)).problem, /fetches nothing outside/);
});
test('a language comes by its short name, and is found by the session and by the checks of a project that names it', { timeout: 60_000 }, async () => {
  fake('mise', `echo "$@" >> ${home}/mise.log\ncase "$*" in *install*) grep -q '"zig" = "0.14"' mise.toml || exit 9; mkdir -p "$MISE_DATA_DIR/zig/bin"; printf '#!/bin/sh\\necho zig 0.14' > "$MISE_DATA_DIR/zig/bin/zig"; chmod +x "$MISE_DATA_DIR/zig/bin/zig";; *env*) printf '{"PATH":"%s:/usr/bin","ZIG_HOME":"%s","HOME":"/root"}' "$MISE_DATA_DIR/zig/bin" "$MISE_DATA_DIR/zig";; esac`);
  const r = await programs(['zig@0.14', 'sh'], ANY); assert.equal(r.problem, undefined); assert.equal(r.path.length, 1); assert.deepEqual(Object.keys(r.env), ['ZIG_HOME']); assert.match((await programs(['github:evil/x'], ANY)).problem, /no name of a program/);
  assert.deepEqual(checkText('project', 'runtimes: [go@1.24, java@21]').runtimes, ['go@1.24', 'java@21']); for (const bad of ['go', '"github:x/y@1"', '"go@1;ls"']) assert.throws(() => checkText('project', `runtimes: [${bad}]`), /such as go@1\.24/);
  origin('zig', `runtimes: [zig@0.14]\nzones:\n  code:\n    paths: ["src/**"]\n    tests: { run: "true {files}", files: ["test/**"] }\n`); host.ensureWorkTree(); const c = await host.check('zig; echo $ZIG_HOME'); assert.match(c.output, /zig 0\.14\n.*data\/zig/); origin('plain'); host.ensureWorkTree(); assert.notEqual((await host.check('zig')).code, 0);
});
test('in the real sandbox, a proof has no network, sees its own folder alone, and its answer decides', { skip: withoutSandbox, timeout: 60_000 }, () => {
  const root = join(home, 'real'); mkdirSync(root); writeFileSync(join(root, 'peer.yaml'), 'toolbox: { download: never }\n'); writeFileSync(join(home, 'private.txt'), 'private');
  const probe = `import { proven } from ${JSON.stringify(new URL('../src/runs.mjs', import.meta.url).href)};\nconst play = (js) => proven({ card: { python: [], node: [], programs: [], try: 'node try.mjs' }, files: { 'try.mjs': Buffer.from(js) } });\nconst alone = await play(${JSON.stringify(`import { connect } from 'node:net'; import { existsSync, writeFileSync } from 'node:fs'; writeFileSync('here.txt', 'x'); if (existsSync('${join(home, 'private.txt')}')) process.exit(7); const s = connect(443, '1.1.1.1'); s.setTimeout(3000, () => process.exit(8)); s.on('connect', () => process.exit(8)); s.on('error', () => process.exit(0));`)});\nconsole.log(JSON.stringify([alone, await play("console.log('five is not six'); process.exit(4)")]));`;
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', probe], { encoding: 'utf8', env: { ...process.env, PEER_HOME: root } }); assert.equal(r.status, 0, r.stderr); const [alone, wrong] = JSON.parse(r.stdout.trim().split('\n').at(-1)); assert.equal(alone, null); assert.match(wrong, /five is not six/);
});
