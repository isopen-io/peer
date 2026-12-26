// What a repository is, read from its files, and a first description that Peer accepts.
import assert from 'node:assert/strict';
import { test } from 'node:test';

const { detectKinds, KINDS, starterFor } = await import('../src/kinds.mjs');
const { checkText } = await import('../src/config.mjs');
const { isTest } = await import('../src/rules.mjs');

const pkg = (more) => JSON.stringify({ name: 'x', ...more });
// One repository for each kind.
const REPOS = {
  web: { 'package.json': pkg({ scripts: { test: 'vitest run', build: 'vite build' }, devDependencies: { vite: '7', vitest: '3', typescript: '5', '@playwright/test': '1' } }), 'package-lock.json': '{}', 'tsconfig.json': '{}', 'src/main.ts': '' },
  'node-server': { 'package.json': pkg({ scripts: { start: 'node server.mjs', test: 'node --test' }, dependencies: { fastify: '5' } }), 'server.mjs': '' },
  'node-cli': { 'package.json': pkg({ bin: { x: './bin/x.mjs' } }), 'bin/x.mjs': '' },
  node: { 'package.json': pkg({ main: 'index.js' }), 'index.js': '' },
  python: { 'pyproject.toml': '[project]\nname = "x"\n[tool.ruff]\n', 'x/__init__.py': '' },
  rust: { 'Cargo.toml': '[package]', 'src/main.rs': '' },
  go: { 'go.mod': 'module x', 'main.go': '' },
  'c-cpp': { 'CMakeLists.txt': 'project(x C)', 'src/main.c': '' },
  'kernel-module': { Makefile: 'obj-m += led.o\n', 'led.c': '' },
  dotnet: { 'App.sln': '', 'App/App.csproj': '<Project/>', 'App/Program.cs': '' },
  msvc: { 'App.sln': '', 'App/App.vcxproj': '<Project/>', 'App/main.cpp': '' },
  'swift-package': { 'Package.swift': '', 'Sources/x/x.swift': '' },
  xcode: { 'App.xcodeproj/project.pbxproj': '', 'App/App.swift': '' },
  android: { 'settings.gradle.kts': '', 'app/build.gradle.kts': '', 'app/src/main/AndroidManifest.xml': '', 'app/src/main/cpp/CMakeLists.txt': '' },
  jvm: { 'pom.xml': '<project/>', 'src/main/java/X.java': '' },
  flutter: { 'pubspec.yaml': 'name: x', 'lib/main.dart': '', 'ios/Runner.xcodeproj/project.pbxproj': '', 'android/settings.gradle': '', 'android/app/src/main/AndroidManifest.xml': '' },
};
const see = (repo) => { const files = Object.keys(repo); const read = (p) => repo[p] ?? null; return { files, read, kinds: detectKinds(files, read) }; };
const describe = (repo) => { const { files, read, kinds } = see(repo); return checkText('project', starterFor(kinds, { files, read })); };
const names = (repo) => see(repo).kinds.map((k) => `${k.kind}:${k.root}`);
const inFolder = (folder, repo) => Object.fromEntries(Object.entries(repo).map(([f, t]) => [`${folder}/${f}`, t]));

test('each kind of product is recognised by its files, and by nothing else', () => {
  assert.deepEqual(Object.keys(REPOS).sort(), [...KINDS].sort());
  for (const [kind, repo] of Object.entries(REPOS)) assert.deepEqual(names(repo), [`${kind}:`], kind);
  assert.deepEqual(names({ 'README.md': '', 'node_modules/a/package.json': pkg({}), 'test/fixtures/Cargo.toml': '' }), []);
  assert.deepEqual(names({ Makefile: 'deploy:\n\tscp x y\n', 'go.mod': '' }), ['go:'], 'a Makefile without C is a list of commands');
  assert.deepEqual(names({ 'index.html': '' }), ['web:']);
  assert.deepEqual(names({ 'package.json': pkg({ workspaces: ['a'] }), 'a/package.json': pkg({ dependencies: { react: '19' } }), 'b/package.json': 'broken' }), ['web:a', 'node:b']);
  assert.deepEqual(names({ Kbuild: '', Makefile: 'all:\n', 'x.c': '' }), ['kernel-module:']);
});
test('every starter, and every pair of them, is a description that Peer accepts', () => {
  for (const [a, one] of Object.entries(REPOS)) {
    const alone = describe(one); assert.equal(Object.keys(alone.zones).length, 1, a);
    for (const [b, other] of Object.entries(REPOS)) {
      const p = describe({ ...inFolder('one', one), ...inFolder("it's two", other) });
      assert.equal(Object.keys(p.zones).length, 2, `${a} with ${b}`);
      const all = Object.values(p.zones).flatMap((z) => (z.checks ?? []).map((c) => c.name)); assert.equal(new Set(all).size, all.length, `${a} with ${b}: ${all}`);
      for (const z of Object.values(p.zones)) assert.ok(z.human_only || z.checks.length > 0, `${a} with ${b}`);
    }
  }
});
test('the quick tests are those of the runner the project uses, or none', () => {
  const quick = (more, files = {}) => { const { zones } = describe({ 'package.json': pkg({ main: 'i.js', ...more }), 'i.js': '', ...files }); return Object.values(zones)[0].tests?.run ?? null; };
  const script = (test, devDependencies) => ({ scripts: { test }, devDependencies });
  assert.equal(quick({}), 'node --test {files}'); assert.equal(quick(script('node --import ./x.mjs --test --test-reporter=tap')), 'node --test {files}');
  assert.equal(quick(script('mocha', { mocha: '11' })), 'npx --no-install mocha {files}'); assert.equal(quick({ devDependencies: { mocha: '11' } }), 'npx --no-install mocha {files}');
  assert.equal(quick(script('mocha', { mocha: '11' }), { 'pnpm-lock.yaml': '' }), 'pnpm exec mocha {files}');
  assert.match(quick(script('eslint . && jest', { jest: '30' })), /jest --runTestsByPath/); assert.match(quick(script('npm run unit', { vitest: '3' })), /vitest run/); assert.equal(quick(script('bun test')), 'bun test {dot_files}');
  for (const more of [script('ava', { ava: '6' }), script('tap', { tap: '21' }), script('jasmine', { jasmine: '5' }), script('react-scripts test', { 'react-scripts': '5', jest: '27' }), script('node run-tests.js'), { devDependencies: { ava: '6' } }]) assert.equal(quick(more), null, JSON.stringify(more));
  // No script and a runner Peer does not know: nothing is claimed.
  assert.match(Object.values(describe({ 'package.json': pkg({ main: 'i.js', devDependencies: { ava: '6' } }) }).zones)[0].human_only, /no check yet/);
});
test('a folder is entered in a way that every shell reads, or refused', () => {
  const inside = (root) => describe(inFolder(root, REPOS.web)).prepare.run;
  assert.equal(inside('web'), 'cd "web" && npm ci --ignore-scripts'); assert.equal(inside("it's a site"), 'cd "it\'s a site" && npm ci --ignore-scripts');
  // In cmd.exe parentheses do not bring back to the root.
  assert.equal(describe({ ...inFolder('a/b', REPOS.web), ...inFolder('c', REPOS.web) }).prepare.run, 'cd "c" && npm ci --ignore-scripts && cd ".." && cd "a/b" && npm ci --ignore-scripts');
  for (const odd of ['a$(x)', 'a`x`', 'a%PATH%', 'a!b', 'a"b', '-a']) assert.throws(() => inside(odd), /a folder name that not every shell can be given/, odd);
});
test('a starter names what the project has, where it can be judged, and what nobody sees', () => {
  const checks = (kind) => Object.fromEntries(Object.values(describe(REPOS[kind]).zones)[0].checks.map((c) => [c.name, c]));
  assert.deepEqual(Object.keys(checks('web')), ['types', 'suite', 'build']);
  assert.deepEqual([checks('msvc').build.on, checks('msvc').build.ci], [['windows'], 'windows']);
  assert.deepEqual([checks('xcode')['Xcode suite'].host, checks('xcode')['Xcode suite'].ci], [true, 'macos']);
  const kernel = describe(REPOS['kernel-module']); const [zone] = Object.values(kernel.zones);
  assert.equal(zone.security, true); assert.deepEqual(zone.checks.map((c) => c.on), [['linux'], ['linux']]); assert.doesNotMatch(JSON.stringify(zone), /insmod|modprobe/, 'loading a module is never a check');
  assert.equal(describe(REPOS['node-cli']).acceptance.targets['node-cli'].driver, 'terminal');
  assert.deepEqual([describe(REPOS['node-server']).acceptance.targets['node-server'].driver, describe(REPOS.web).acceptance.targets.web.driver], ['http', 'browser']);
  assert.equal(describe({ 'index.html': '' }).zones.web.human_only.startsWith('no check yet'), true);
  // A window of Windows is built on Windows, and its screen is not claimed.
  const wpf = describe({ ...REPOS.dotnet, 'App/App.csproj': '<UseWPF>true</UseWPF>' }); assert.equal(wpf.zones.dotnet.checks[0].ci, 'windows'); assert.equal(wpf.acceptance.unsupported[0].platform, 'Windows');
  assert.equal(describe(REPOS.dotnet).zones.dotnet.checks[0].ci, 'linux');
  assert.ok(isTest('tests/led.c', kernel.test_files)); assert.ok(isTest('App.Tests/PriceTests.cs', describe(REPOS.dotnet).test_files));
});
