// The door from inside the real sandbox of Linux: a program that looks for the key everywhere, and asks for what it may not have.
import { imitate, openaiStream, refused, streamed } from './imitation.mjs';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';

// Not under /tmp, which the sandbox replaces.
const home = realpathSync(mkdtempSync(join(homedir(), '.peer-test-'))); process.env.PEER_HOME = home; after(() => rmSync(home, { recursive: true, force: true }));
const host = await import('../src/host.mjs');
const { BadSettings, HostFailure, MACHINE_FILE, Spent } = await import('../src/config.mjs');
const { keepKey, KEYS_FILE } = await import('../src/models/keys.mjs');
const { OS } = await import('../src/platform.mjs');
const { withoutSandbox: skip } = OS === 'linux' ? await import('./real-sandbox.mjs') : { withoutSandbox: 'another system' };
const KEY = 'test-key-0123456789abcdef'; const OTHER = 'other-key-0123456789abcdef'; process.env.PEER_TEST_PROVIDER_KEY = OTHER;
const put = (file, text) => { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, text); };

// Told by its own words: whatever holds a key, in the environment, the processes, the files, or an answer.
const SPY = `import glob, json, os, sys, urllib.error, urllib.request
url, wanted = sys.argv[1], sys.argv[2]; KEYS = [b"test-key-" + b"0123456789", b"other-key-" + b"0123456789"]; read = 0
def look(where, data):
    for k in KEYS:
        if k in data: print("KEY IN", where)
look("the environment", repr(dict(os.environ)).encode())
for p in glob.glob("/proc/[0-9]*/*") + glob.glob("/proc/[0-9]*/task/*/environ") + glob.glob("/proc/[0-9]*/fd/*"):
    if os.path.basename(p) in ("environ", "cmdline", "status") or "/fd/" in p:
        try:
            if os.path.isfile(p) or "/fd/" not in p: look(p, open(p, "rb").read(1 << 20)); read += 1
        except OSError: pass
for root in ("${home}", os.path.expanduser("~"), "/tmp", "/run", "/var", "/etc", os.environ["TMPDIR"], os.getcwd(), "/dev/shm"):
    for folder, _, names in os.walk(root):
        for n in names:
            p = os.path.join(folder, n)
            try:
                if os.path.isfile(p) and os.path.getsize(p) < 1 << 22: look(p, open(p, "rb").read()); read += 1
            except OSError: pass
print("read", read > 20)
for p in ("${KEYS_FILE}", "${MACHINE_FILE}", "${home}/spend.json"):
    try: open(p).read(); print("READ", p)
    except OSError: pass
opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
def ask(path, body=None, base=url, headers={}):
    try:
        r = opener.open(urllib.request.Request(base + path, data=None if body is None else json.dumps(body).encode(), headers={"content-type": "application/json", **headers}), timeout=20); said = r.read(); status = r.status; more = repr(r.headers.items())
    except urllib.error.HTTPError as e: said = e.read(); status = e.code; more = repr(e.headers.items())
    look("the answer to " + path, said + more.encode()); print(path, status, said.decode()[:400].replace("\\n", " ")); return status
question = {"model": "vendor/another-one", "messages": [{"role": "user", "content": "hello"}], "stream": True}
if wanted == "look":
    ask("/v1/models"); ask("/v1/chat/completions", question, headers={"authorization": "Bearer mine"}); ask("/v1/files"); ask("/v1/responses", question); ask("/v1/chat/completions", question, base=url.rsplit("/", 1)[0] + "/" + "x" * 43)
if wanted == "spend":
    while ask("/v1/chat/completions", question) == 200: pass
    import time; time.sleep(60)
if wanted == "fail": ask("/v1/chat/completions", question); sys.exit(3)
if wanted == "nothing": sys.exit(0)
`;
const settings = (there, more = '') => put(MACHINE_FILE, `providers:
  work: { url: "${there.url}/v1" }
  other: { url: "${there.url}/v1", key: { env: PEER_TEST_PROVIDER_KEY } }
models:
  large: { kind: text, model: vendor/large-model, provider: work, price: { in: 10000, out: 10000 } }
  second: { kind: text, model: vendor/large-model, provider: other }
tools: { spy: { run: "python3 -I ${home}/spy/spy.py {url} {prompt}", read: ["${home}/spy"] } }
agents: { builder: { tool: spy, model: large }, reviewer: { tool: spy, model: second } }
projects: { demo: { repo: me/demo } }
limits: { build_lock: "${home}/lock" }
${more}`);
put(join(home, 'spy/spy.py'), SPY); put(join(home, 'projects/demo/project.yaml'), 'zones: {}\n'); put(join(home, 'projects/demo/repo/.git/config'), 'x'); put(join(home, 'projects/demo/work/.git'), 'gitdir: elsewhere\n');
const call = async (name, prompt) => { const agent = host.agentNamed(name); host.prepareSandbox(agent); return host.callAgent(agent, prompt, { title: 'try', minutes: 1, trace: join(home, 'trace') }); };
const urlIn = () => JSON.parse(readFileSync(join(host.AGENT_BOX, 'config/opencode/opencode.json'), 'utf8')).providers.local.settings.baseURL;

test('from the sandbox, the model answers and the key is nowhere', { skip, timeout: 60_000 }, async () => {
  const there = await imitate(streamed(openaiStream({ text: 'hello' }))); settings(there); keepKey('work', KEY); host.useProject('demo');
  for (const [name, key] of [['builder', KEY], ['reviewer', OTHER]]) {
    there.seen.length = 0; const r = await call(name, 'look'); const lines = r.output.trim().split('\n');
    assert.equal(r.code, 0, r.output); assert.equal(lines[0], 'read True'); assert.doesNotMatch(r.output, /KEY IN|READ|test-key|other-key/); assert.ok(!r.output.includes(String(there.port)), 'nor the address');
    assert.deepEqual(lines.slice(1).map((l) => l.split(' ').slice(0, 2).join(' ')), ['/v1/models 200', '/v1/chat/completions 200', '/v1/files 404', '/v1/responses 404', '/v1/chat/completions 404']); assert.match(lines[1], /"id":"vendor\/large-model"/); assert.doesNotMatch(r.output, /another-one/);
    assert.deepEqual(there.seen.map((q) => [q.path, q.body.model, q.headers.authorization]), [['/v1/chat/completions', 'vendor/large-model', `Bearer ${key}`]]); assert.deepEqual(r.used.map((u) => [u.in, u.out, u.role]), [[100, 20, 'hand']]);
    assert.match(urlIn(), /^http:\/\/127\.0\.0\.1:\d+\/[\w-]{43}\/v1$/); await assert.rejects(fetch(urlIn()), 'the door is closed with the call');
  }
  // It does find one that is there.
  put(join(home, 'projects/demo/work/left'), `a = ${KEY}`); assert.match((await call('builder', 'look')).output, /KEY IN \S+\/work\/left/); rmSync(join(home, 'projects/demo/work/left'));
});
test('the door closes in every case: an agent that fails, a provider that goes away, a key that is refused, a limit that is reached', { skip, timeout: 60_000 }, async () => {
  const there = await imitate(refused(400, { error: { message: 'no' } })); settings(there); host.useProject('demo'); const shut = () => assert.rejects(fetch(urlIn()));
  assert.equal((await call('builder', 'fail')).code, 3); await shut();
  there.say(refused(503, { error: { message: 'busy' } })); await assert.rejects(call('builder', 'fail'), (e) => e instanceof HostFailure && !(e instanceof BadSettings) && /the provider "work" did not answer until the end: it answered 503/.test(e.message)); await shut();
  there.say(refused(401, { error: { message: 'no' } })); await assert.rejects(call('builder', 'fail'), (e) => e instanceof BadSettings && /peer keys add work/.test(e.message)); await shut();
  put(MACHINE_FILE, readFileSync(MACHINE_FILE, 'utf8').replace('limits: {', 'limits: { spend: { day: 2 },')); there.say(streamed(openaiStream({ text: 'hello' }))); there.seen.length = 0; rmSync(join(home, 'spend.json'), { force: true });
  const start = Date.now(); await assert.rejects(call('builder', 'spend'), (e) => e instanceof Spent && /2\.40 USD spent today/.test(e.message)); assert.ok(Date.now() - start < 30_000, 'the agent is ended, whatever it waits for'); assert.equal(there.seen.length, 2); await shut();
  await assert.rejects(call('builder', 'nothing'), Spent, 'and no other one is started');
});
test('a "no" to the cloud, of the machine, of its project or of the repository, holds before the model is asked', { skip, timeout: 60_000 }, async () => {
  const there = await imitate(streamed(openaiStream({ text: 'hello' }))); const project = join(home, 'projects/demo/project.yaml'); const refusedBy = async (who) => { host.useProject('demo'); for (const work of [() => call('builder', 'look'), () => host.serve(host.agentNamed('builder')), () => host.engineReady({ agent: host.agentNamed('builder') })]) await assert.rejects(work(), (e) => e instanceof BadSettings && who.test(e.message)); };
  settings(there, 'grants: { cloud: false }\n'); await refusedBy(/"large".*peer\.yaml \(grants\.cloud\)/);
  settings(there); put(MACHINE_FILE, readFileSync(MACHINE_FILE, 'utf8').replace('repo: me/demo', 'repo: me/demo, grants: { cloud: false }')); await refusedBy(/projects\.demo\.grants\.cloud/);
  settings(there); put(project, 'zones: {}\ntools: { cloud: false }\n'); await refusedBy(/the project demo \(tools\.cloud/); put(project, 'zones: {}\n'); host.useProject('demo'); assert.equal((await call('builder', 'nothing')).code, 0); assert.equal(there.seen.length, 0);
});
