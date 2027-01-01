// The acceptance test looks at the screen: who saw it, and what changed since the base branch.
import { agents, home, host, issueOf, origin, put, seen, sh } from './scene.mjs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, readdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { after, before, test } from 'node:test';

const { accept } = await import('../src/acceptance.mjs');
const { MACHINE_FILE } = await import('../src/config.mjs');
const { advance } = await import('../src/pipeline.mjs');
const { changeOf } = await import('../src/proven.mjs');
const { blank, mark, readPicture, writePicture } = await import('../src/visual.mjs');
const { screen } = await import('../tools/screen.mjs');
const { ensureWorkTree, git, taskFolder } = host;

const health = createServer((_, r) => r.end('ok'));
let url;
before(async () => { await new Promise((done) => health.listen(0, '127.0.0.1', done)); url = `http://127.0.0.1:${health.address().port}`; });
after(() => health.close());

// A device that shows what the application on it draws: here, src/screen.png of the native tree.
const device = () => {
  const bin = join(home, 'bin'); put(home, 'bin/adb', `#!/bin/sh
[ "$1" = devices ] && { printf 'List\\nfake\\tdevice\\n'; exit 0; }
shift 2
case "$1 $2" in
"shell screencap") exit 0 ;;
"pull /sdcard/peer-screen.png") cp "${join(home, 'projects/demo/native')}/src/screen.png" "$3" ;;
"pull /sdcard/peer-window.xml") echo '<hierarchy><node text="Home" class="a.Button" bounds="[0,0][10,10]" /></hierarchy>' > "$3" ;;
esac
`);
  chmodSync(join(bin, 'adb'), 0o755);
  if (!process.env.PATH.startsWith(bin)) process.env.PATH = `${bin}:${process.env.PATH}`;
  return join(bin, 'adb');
};
const picture = (x, size = [300, 200]) => { const p = blank(...size); for (let j = 40; j < 80; j += 1) for (let i = x; i < x + 40; i += 1) p.data.set([0, 0, 200], (j * p.width + i) * 4); return writePicture(p); };
// The base shows a square at 20; the task shows it where it is told to.
const world = (number, target, base, change) => {
  agents({}, { extra: 'native: auto' });
  const from = origin(number);
  put(from, '.peer/project.yaml', `prepare: { run: "true" }\nacceptance:\n  servers: { here: { url: "${url}" } }\n  server: here\n  targets:\n${target}`);
  base(from); sh(from, 'add', '-A'); sh(from, 'commit', '-qm', 'app');
  sh(host.P.clone, 'pull', '-q'); ensureWorkTree();
  const at = git('rev-parse', 'HEAD');
  git('switch', '-q', '-c', `peer/${number}`); change(host.P.work); git('add', '-A'); git('commit', '-qm', 'task');
  return { base: at, issue: { number } };
};
const phone = (number, change) => {
  const task = world(number, `    phone: { driver: android, when: ["src/**"], package: a.b, adb: "${device()}", visual: [{ name: home, steps: [{ wait: [Home] }] }] }`,
    (d) => { put(d, 'src/a.txt', '1'); writeFileSync(join(d, 'src/screen.png'), picture(20)); }, change);
  return Object.assign((ask, options) => accept(task, ['src/screen.png'], ask, options), { task });
};
const move = (x, size) => (d) => writeFileSync(join(d, 'src/screen.png'), picture(x, size));

// A model that sees reads the number under a picture. This one compares the strip with every number there is.
const numberUnder = (file) => {
  const { width, height, data } = readPicture(readFileSync(file)); const dot = Math.max(5, Math.round(width / 100));
  const strip = data.subarray(width * (height - 11 * dot) * 4);
  for (let n = 1000; n < 10_000; n += 1) if (mark(blank(width, 1), n).data.subarray(width * 4).equals(strip)) return n;
  return null;
};
const verdict = (more = {}) => `VERDICT: ${JSON.stringify({ criteria: [{ criterion: 'the square', state: 'proven', seen: 'a square' }], ...more })}`;
const portOf = (holes) => holes.__SCREEN__.split(' ').at(-1);
const pathsIn = (text) => [...text.matchAll(/Picture: (\S+)/g)].map((m) => m[1]);

test('a screen that did not change is proven like the base, and the model is seen to have looked', async () => {
  const run = phone(201, (d) => put(d, 'src/a.txt', '2'));
  let asked;
  const r = await run(async (more, holes) => {
    asked = more;
    const { text } = await screen(portOf(holes), 'shot');
    const file = text.replace('ok: open ', '').trim();
    assert.match((await screen(portOf(holes), 'read')).text, /Button \(5,5\) "Home"/);
    // The number is nowhere but in the picture.
    const n = numberUnder(file); assert.ok(n); assert.ok(!text.includes(n) && !more.includes(n));
    return verdict({ looked: { 'screen-1.png': String(n) } });
  }, { sees: true });
  assert.doesNotMatch(asked, /differ from the base/);
  assert.equal(r.seen, 'yes', JSON.stringify(r.findings));
  assert.match(r.findings.at(-1).seen, /identical/);
  assert.match(r.findings.at(-2).seen, /1 of 1 pictures opened/);
  assert.ok(existsSync(join(taskFolder(201), 'phone-seen-1.png')), 'a copy stays with the task');
});
test('what moved is framed, handed to the model, and its refusal sends the task back with the region', async () => {
  const run = phone(202, move(35));
  const answer = (intended) => async (more) => { const [file] = pathsIn(more); return verdict({ looked: { 'visual-home.png': numberUnder(file) }, differences: { home: { intended, why: 'the square moved' } } }); };
  const no = await run(answer(false), { sees: true });
  assert.equal(no.failures.length, 1);
  assert.match(no.failures[0].seen, /^2\.00 % of the pixels differ, inside 55×40 at \(20,40\)\. Not asked for: the square moved/);
  assert.ok(existsSync(join(taskFolder(202), 'visual/phone-home-compared.png')));
  const yes = await run(answer(true), { sees: true });
  assert.equal(yes.seen, 'yes', JSON.stringify(yes.findings));
});
test('a model that cannot see never passes for one that looked, and a difference is then left to a human', async () => {
  const run = phone(203, move(35));
  let asked;
  const r = await run(async (more) => { asked = more; return verdict({ looked: { 'visual-home.png': 1234 }, differences: { home: { intended: true, why: 'fine' } } }); }, { sees: false });
  assert.match(asked, /cannot see pictures/); assert.doesNotMatch(asked, /visual-home/);
  assert.equal(r.seen, 'no'); assert.equal(r.failures.length, 0);
  assert.match(JSON.stringify(r.findings), /vision unavailable/);
  assert.match(r.findings.at(-1).seen, /55×40 at \(20,40\)\. Nobody has judged it/);
  const lazy = await run(async () => verdict({ looked: { 'visual-home.png': 'yes, I looked' }, differences: { home: { intended: true, why: 'fine' } } }), { sees: true });
  assert.equal(lazy.seen, 'no'); assert.match(JSON.stringify(lazy.findings), /read back the number of none/);
});
test('another model looks at the screen for one that reads words alone, and the number under it proves it', async () => {
  const { lookedAt } = await import('../src/sight.mjs'); const questions = []; const watcher = createServer((q, r) => { let b = ''; q.on('data', (d) => { b += d; }); q.on('end', () => { const { messages } = JSON.parse(b); if (messages.length > 1) questions.push(messages[1].content); r.setHeader('content-type', 'application/json'); r.setHeader('connection', 'close'); r.end(JSON.stringify({ choices: [{ message: { content: 'the square is on the right' } }] })); }); });
  await new Promise((done) => watcher.listen(0, '127.0.0.1', done));
  try {
    const run = phone(209, move(35)); writeFileSync(MACHINE_FILE, `${readFileSync(MACHINE_FILE, 'utf8')}\nmodels: { watcher: { kind: text, model: w, url: "http://127.0.0.1:${watcher.address().port}", vision: true } }\nuse: { vision: watcher }\n`);
    const r = await run(async (more, holes) => {
      assert.match(more, /then ask what it shows in `\.peer-task\/look\.json`/); assert.match(more, /Ask about each one/); const { text } = await screen(portOf(holes), 'shot');
      const { words } = await lookedAt(JSON.stringify([text.replace('ok: open ', '').trim(), ...pathsIn(more)].map((f) => ({ file: f, question: 'where is the square?' }))), { number: 209, sees: false, turn: 1 }); const [one, other] = [...words.matchAll(/number under it: (\d+)/g)].map((m) => m[1]); assert.match(words, /on the right/);
      return verdict({ looked: { 'screen-1.png': one, 'visual-home.png': other }, differences: { home: { intended: true, why: 'the square is on the right' } } });
    }, { sees: false, through: true });
    assert.equal(questions.length, 2); assert.equal(r.seen, 'yes', JSON.stringify(r.findings)); assert.match(JSON.stringify(r.findings), /2 of 2 pictures opened/);
  } finally { watcher.close(); }
});
test('another size is a difference, and one the model did not open is not judged', async () => {
  const r = await phone(204, move(20, [300, 210]))(async () => verdict(), { sees: true });
  assert.match(r.findings.at(-1).seen, /300×200 became 300×210/);
  assert.equal(r.findings.at(-1).state, 'unverifiable');
});

test('a task that repairs an application which does not start is not held by its base', async () => {
  const task = world(207, `    web: { driver: browser, when: ["src/**"], start: "exit 1", visual: [{ name: home, steps: [{ open: / }] }] }`,
    (d) => { put(d, 'src/a.txt', '1'); writeFileSync(join(d, '.peer/project.yaml'), readFileSync(join(d, '.peer/project.yaml'), 'utf8').replace('run: "true"', `run: "ls src >> ${home}/prepared"`)); }, (d) => put(d, 'src/repaired.txt', '1'));
  // No driver can start here, for the task either: what counts is that it had its turn.
  await assert.rejects(accept(task, ['src/a.txt'], async () => verdict(), { sees: true }), /does not start/);
  assert.match(readFileSync(join(home, 'prepared'), 'utf8'), /repaired\.txt/);
  assert.equal(git('symbolic-ref', '--short', 'HEAD'), 'peer/207');
});

test('the pull request says that nobody looked, and what differs', async () => {
  const { task } = phone(206, move(35));
  agents({ acceptance: `echo '${verdict()}'` }, { extra: 'native: auto' });
  writeFileSync(MACHINE_FILE, readFileSync(MACHINE_FILE, 'utf8').replace('engine: {', 'engine: { vision: false,').replace('base: main }', 'base: main, merge: auto, flow: [{ step: code, agent: builder }, { step: review, agent: reviewer }, { step: acceptance, agent: reviewer }] }'));
  put(home, 'bin/gh', `#!/bin/sh\ncase "$1 $2" in "pr list") echo '[]';; "pr create") echo https://x/pull/1; while [ $# -gt 0 ]; do [ "$1" = --body-file ] && cp "$2" ${home}/pr.md; shift; done;; *) exit 1;; esac\n`); chmodSync(join(home, 'bin/gh'), 0o755);
  await advance({ stage: 'acceptance', branch: 'peer/206', base: task.base, red: 'proven', proofs: [], accepted: { review: true }, reviewed: { review: changeOf(task.base) }, judged: git('rev-parse', 'HEAD') }, issueOf(206), 'peer/206', undefined, ['open']);
  assert.match(seen('.prompt')[0], /You cannot see pictures here/); assert.doesNotMatch(seen('.prompt')[0], /__[A-Z]+__/);
  const body = readFileSync(join(home, 'pr.md'), 'utf8');
  assert.match(body, /- screen: NOT VERIFIED/);
  assert.match(body, /unverifiable: `the phone screen was looked at.*vision unavailable/);
  assert.match(body, /unverifiable: `phone, "home": compared with the base branch \(2\.00 % of the pixels differ, inside 55×40 at \(20,40\)/);
});

// The real thing: Chromium, driven through the project's own Playwright.
const playwright = () => { try { const d = join(execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim(), 'playwright'); return existsSync(d) ? d : null; } catch { return null; } };
const browsers = process.env.PLAYWRIGHT_BROWSERS_PATH ?? '/opt/pw-browsers';
const missing = !playwright() ? 'no global Playwright here' : !existsSync(browsers) ? 'no Chromium for it here' : false;
const PAGE = (padding) => `<!doctype html><title>x</title><style>body{margin:0;font:16px sans-serif}button{padding:${padding}px;margin:20px;background:#06c;color:#fff;border:0}</style><h1>Home</h1><button>Order</button>`;
const SERVE = "import { createServer } from 'node:http'; import { readFileSync } from 'node:fs'; createServer((q, r) => { if (q.url === '/sw.js') { r.setHeader('content-type', 'text/javascript'); return r.end(\"self.addEventListener('install', () => self.skipWaiting()); self.addEventListener('activate', (e) => e.waitUntil(clients.claim())); self.addEventListener('fetch', (e) => { if (e.request.mode === 'navigate') e.respondWith(new Response('STALE', { headers: { 'content-type': 'text/html' } })); });\"); } r.setHeader('content-type', 'text/html'); r.setHeader('cache-control', 'max-age=3600'); r.end(readFileSync('src/page.html')); }).listen(Number(process.argv[2]));";
test('a page whose server ends at once is a defect of the task', { skip: missing, timeout: 60_000 }, async () => {
  const task = world(208, `    web: { driver: browser, when: ["src/**"], start: "echo no such table; exit 4", env: { PLAYWRIGHT_BROWSERS_PATH: "${browsers}" } }`,
    (d) => { put(d, 'src/a.txt', '1'); put(d, '.gitignore', 'node_modules\n'); writeFileSync(join(d, '.peer/project.yaml'), readFileSync(join(d, '.peer/project.yaml'), 'utf8').replace('run: "true"', `run: "mkdir -p node_modules && ln -sfn ${playwright()} node_modules/playwright"`)); }, (d) => put(d, 'src/a.txt', '2'));
  const r = await accept(task, ['src/a.txt'], () => assert.fail('nobody is asked')); assert.match(r.failures[0].seen, /no such table[\s\S]*does not answer/);
});
test('in a real browser, a changed padding is found, framed, and refused; a page left by another version is not shown', { skip: missing, timeout: 180_000 }, async () => {
  const link = `mkdir -p node_modules && ln -sfn ${playwright()} node_modules/playwright`;
  const task = world(205, `    web:\n      driver: browser\n      when: ["src/**"]\n      start: "exec node serve.mjs {port}"\n      viewport: [402, 600]\n      env: { PLAYWRIGHT_BROWSERS_PATH: "${browsers}" }\n      ready: [Order]\n      visual: [{ name: home, steps: [{ open: /, wait: [Order] }] }]`,
    (d) => { put(d, 'src/page.html', PAGE(12)); put(d, 'serve.mjs', SERVE); put(d, '.gitignore', 'node_modules\n'); writeFileSync(join(d, '.peer/project.yaml'), readFileSync(join(d, '.peer/project.yaml'), 'utf8').replace('run: "true"', `run: "${link}"`)); },
    (d) => put(d, 'src/page.html', `${PAGE(16)}<script>if (location.pathname === '/late') navigator.serviceWorker.register('/sw.js')</script>`));
  const ask = (intended) => async (more, holes) => {
    const [file] = pathsIn(more); assert.ok(file, more);
    if (process.env.PEER_KEEP) writeFileSync(join(process.env.PEER_KEEP, 'compared.png'), readFileSync(file));
    const { text } = await screen(portOf(holes), 'shot');
    if (process.env.PEER_KEEP) writeFileSync(join(process.env.PEER_KEEP, 'screen.png'), readFileSync(text.replace('ok: open ', '').trim()));
    // What this version leaves in the profile, on its way out: from now on it answers "STALE".
    for (const step of [['open', '/late'], ['wait', '1'], ['open', '/']]) await screen(portOf(holes), ...step);
    assert.doesNotMatch((await screen(portOf(holes), 'read')).text, /Order/);
    return verdict({ looked: { 'visual-home.png': numberUnder(file), 'screen-1.png': numberUnder(text.replace('ok: open ', '').trim()) }, differences: { home: { intended, why: 'the button grew' } } });
  };
  const r = await accept(task, ['src/page.html'], ask(false), { sees: true });
  assert.equal(r.failures.length, 1, JSON.stringify(r.findings));
  assert.match(r.failures[0].seen, /inside \d+×\d+ at \(20,\d+\)\. Not asked for: the button grew/);
  assert.match(JSON.stringify(r.findings), /2 of 2 pictures opened/);
  assert.equal(git('symbolic-ref', '--short', 'HEAD'), 'peer/205');
  // Again, with a service worker of the first run in the profile: the page is still the task's.
  const base = readdirSync(join(taskFolder(205), 'visual')).filter((f) => f.includes('-base-'));
  const again = await accept(task, ['src/page.html'], ask(true), { sees: true });
  assert.equal(again.seen, 'yes', JSON.stringify(again.findings));
  assert.deepEqual(readdirSync(join(taskFolder(205), 'visual')).filter((f) => f.includes('-base-')), base, 'the base is photographed once a task');
});
