// The acceptance test of a program without a page: a terminal and a service, opened where the task's code runs.
import { agents, host, issueOf, origin, put, sh } from './scene.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const { accept } = await import('../src/acceptance.mjs');
const { OS } = await import('../src/platform.mjs');
const { screen } = await import('../tools/screen.mjs');
const { ensureWorkTree, git, PORTS } = host;
// Away from the real ones: another Peer may be at work on this machine.
const first = 19_200 + Math.floor(Math.random() * 100) * 6; Object.assign(PORTS, { terminal: first, http: first + 3 });

const world = (number, targets, files = {}) => {
  agents({}); const from = origin(number);
  put(from, '.peer/project.yaml', `prepare: { run: "true" }\nacceptance:\n  targets:\n${targets}`); sh(from, 'add', '-A'); sh(from, 'commit', '-qm', 'app'); sh(host.P.clone, 'pull', '-q'); ensureWorkTree();
  const base = git('rev-parse', 'HEAD'); git('switch', '-q', '-c', `peer/${number}`); for (const [f, text] of Object.entries(files)) put(host.P.work, f, text); git('add', '-A'); git('commit', '-qm', 'task');
  return { base, issue: issueOf(number) };
};
const verdict = (state = 'proven') => `VERDICT: ${JSON.stringify({ criteria: [{ criterion: 'c', state, seen: 's' }] })}`;
const portOf = (holes) => holes.__SCREEN__.split(' ').at(-1);

test('a command line is judged by what it writes, with no server and no picture', { skip: OS === 'windows' }, async () => {
  const task = world(301, '    cli: { driver: terminal, when: ["src/**"] }\n', { 'src/say.sh': 'echo "hello $1"\n' });
  const r = await accept(task, ['src/say.sh'], async (more, holes) => {
    assert.match(more, /This is a terminal/); assert.equal(holes.__PLATFORM__, 'cli');
    assert.match((await screen(portOf(holes), 'run', 'sh src/say.sh Ada')).text, /^exit code 0[^\n]*\nhello Ada/); return verdict();
  });
  assert.equal(r.seen, 'yes', JSON.stringify(r)); assert.equal(r.findings.length, 1, 'nobody is blamed for not looking at a picture');
});
test('a service starts with the code of the task, and is asked by path', { skip: OS === 'windows' }, async () => {
  const task = world(302, '    api: { driver: http, start: "node src/s.mjs {port}", when: ["src/**"], base: /v1 }\n', { 'src/s.mjs': "import { createServer } from 'node:http';\ncreateServer((q, r) => r.end(`you asked ${q.url}`)).listen(Number(process.argv[2]), '127.0.0.1');\n" });
  const r = await accept(task, ['src/s.mjs'], async (more, holes) => { assert.match(more, /This is a service/); assert.match((await screen(portOf(holes), 'open', '/health')).text, /status 200[\s\S]*you asked \/v1\/health/); return verdict('false'); });
  assert.equal(r.failures.length, 1);
});
test('a verdict given without asking anything proves nothing', { skip: OS === 'windows' }, async () => {
  const answered = async (number, target, plays, files = { 'src/a.txt': 'a' }) => {
    const task = world(number, target, files); const r = await accept(task, Object.keys(files), async (_, holes) => { for (const p of plays) await screen(portOf(holes), ...p); return verdict(); });
    return [r.seen, r.failures.length, r.findings.map((f) => f.state).join()];
  };
  const cli = '    cli: { driver: terminal, when: ["src/**"] }\n'; const api = '    api: { driver: http, start: "node src/s.mjs {port}", when: ["src/**"] }\n';
  const service = { 'src/s.mjs': "import { createServer } from 'node:http';\ncreateServer((q, r) => r.end('x')).listen(Number(process.argv[2]), '127.0.0.1');\n" };
  // Refused, or with nothing to read: not an answer of the program.
  assert.deepEqual(await answered(305, cli, [['read'], ['run', ''], ['open', '/'], ['wait', '0']]), ['no', 0, 'proven,unverifiable']);
  assert.deepEqual(await answered(306, api, [['read'], ['open', 'http://x.test/'], ['run', 'ls']], service), ['no', 0, 'proven,unverifiable']);
  assert.deepEqual(await answered(307, api, [['request', 'POST', '/a', '{}']], service), ['yes', 0, 'proven']);
});
test('a service of the task that ends at its start is a defect of the task, with the end of its log', { skip: OS === 'windows' }, async () => {
  const task = world(308, '    api: { driver: http, start: "node src/s.mjs {port}", when: ["src/**"] }\n', { 'src/s.mjs': "throw new Error('no such table');\n" });
  const r = await accept(task, ['src/s.mjs'], () => assert.fail('nobody is asked'));
  assert.equal(r.seen, 'no'); assert.equal(r.failures.length, 1); assert.match(r.failures[0].criterion, /starts on api/); assert.match(r.failures[0].seen, /no such table[\s\S]*the service ended with code 1/);
});
test('a screen placed elsewhere is not verified, and one that nobody can open stops', async () => {
  const task = world(303, '    app: { driver: terminal, on: [macos], ci: mac, when: ["src/**"] }\n', { 'src/a.txt': 'a' });
  if (OS !== 'macos') { const r = await accept(task, ['src/a.txt'], () => assert.fail('nobody is asked')); assert.equal(r.seen, 'no'); assert.deepEqual([r.findings[0].state, r.findings[0].place], ['unverifiable', { ci: 'mac' }]); assert.match(r.findings[0].seen, /not seen on this machine: placed on the CI job "mac"/); }
  const lost = world(304, '    app: { driver: terminal, needs: [no-such-program], when: ["src/**"] }\n', { 'src/a.txt': 'b' }); await assert.rejects(accept(lost, ['src/a.txt'], () => assert.fail()), /target "app" has no place to be judged: no-such-program is missing/);
});
