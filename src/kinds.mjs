// WHAT KIND OF PRODUCT THIS IS, read from the names of its files, and a first description of how to check it.
// Pure functions, no input or output: `files` are the tracked files, `read` gives the text of one, or null.
//
// A starter names only what was seen: a command that the project does not have would refuse every task. What Peer cannot
// check is said as such ("human_only", "unsupported"), and each check names the CI job that judges it on another system.

import { stringify } from 'yaml';
import { stop } from './config.mjs';
import { quote } from './rules.mjs';

const folderOf = (p) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');
const nameOf = (p) => p.slice(p.lastIndexOf('/') + 1);
const under = (root, p) => (root === '' ? p : `${root}/${p}`);
const inside = (root, p) => root === '' || p.startsWith(`${root}/`);
// Copies of other people's work, and what a tool made.
const FOREIGN = /(^|\/)(node_modules|vendor|third_party|Pods|\.build|DerivedData|target|dist|build|fixtures?|testdata|__fixtures__|templates)\//;

const WEB = ['vite', 'next', 'react', 'preact', 'vue', 'nuxt', 'svelte', '@sveltejs/kit', 'astro', 'solid-js', '@angular/core'];
const SERVER = ['express', 'fastify', 'koa', 'hono', '@nestjs/core', '@hapi/hapi', 'restify', 'polka'];
const depsOf = (p) => ({ ...p.dependencies, ...p.devDependencies });
const json = (text) => { try { const v = JSON.parse(text); return v && typeof v === 'object' ? v : {}; } catch { return {}; } };
const some = (deps, names) => names.find((n) => Object.hasOwn(deps, n));

const nodeKind = (text) => {
  const p = json(text); const deps = depsOf(p);
  const web = some(deps, WEB); if (web) return ['web', `package.json uses ${web}`];
  const server = some(deps, SERVER); if (server) return ['node-server', `package.json uses ${server}`];
  if (p.bin) return ['node-cli', 'package.json has a "bin"'];
  // The root of a workspace that holds nothing itself.
  return p.workspaces && !p.main && !p.exports ? null : ['node', 'package.json'];
};
// Many projects keep their commands in a Makefile: only one with C beside it builds C.
const C_FILE = /\.(c|cc|cpp|cxx)$/;
const makeKind = (text, hasC) => (/^\s*obj-[my]\s*[:+]?=/m.test(text ?? '') || /\bobj-m\b/.test(text ?? '') ? ['kernel-module', 'its Makefile has "obj-m"'] : hasC ? ['c-cpp', 'Makefile, with C beside it'] : null);
// A solution that holds C++ needs Visual Studio's own builder.
const solutionKind = (p, files) => (files.some((f) => /\.vcxproj$/.test(f) && inside(folderOf(p), f)) ? ['msvc', nameOf(p)] : ['dotnet', nameOf(p)]);

// One marker, one kind. The first that matches a folder and a family wins there.
const SIGNS = [
  { family: 'node', name: /^package\.json$/, kind: (p, read) => nodeKind(read(p)) },
  { family: 'python', name: /^(pyproject\.toml|requirements[^/]*\.txt)$/, kind: (p) => ['python', nameOf(p)] },
  { family: 'rust', name: /^Cargo\.toml$/, kind: () => ['rust', 'Cargo.toml'] },
  { family: 'go', name: /^go\.mod$/, kind: () => ['go', 'go.mod'] },
  { family: 'c', name: /^Kbuild$/, kind: () => ['kernel-module', 'Kbuild'] },
  { family: 'c', name: /^(CMakeLists\.txt|meson\.build)$/, kind: (p) => ['c-cpp', nameOf(p)] },
  { family: 'c', name: /^(GNUm|M|m)akefile$/, kind: (p, read, files) => makeKind(read(p), files.some((f) => C_FILE.test(f) && inside(folderOf(p), f))) },
  { family: 'net', name: /\.(sln|slnx)$/, kind: (p, read, files) => solutionKind(p, files) },
  { family: 'net', name: /\.(csproj|fsproj)$/, kind: (p) => ['dotnet', nameOf(p)] },
  { family: 'net', name: /\.vcxproj$/, kind: (p) => ['msvc', nameOf(p)] },
  { family: 'swift', name: /^Package\.swift$/, kind: () => ['swift-package', 'Package.swift'] },
  { family: 'jvm', name: /^(pom\.xml|settings\.gradle(\.kts)?|build\.gradle(\.kts)?)$/, kind: (p) => ['jvm', nameOf(p)] },
  { family: 'flutter', name: /^pubspec\.yaml$/, kind: () => ['flutter', 'pubspec.yaml'] },
];
export const KINDS = ['web', 'node-server', 'node-cli', 'node', 'python', 'rust', 'go', 'c-cpp', 'kernel-module', 'dotnet', 'msvc', 'swift-package', 'xcode', 'android', 'jvm', 'flutter'];

export const detectKinds = (files, read = () => null) => {
  const mine = files.filter((f) => !FOREIGN.test(f)).sort((a, b) => a.split('/').length - b.split('/').length || (a < b ? -1 : 1));
  const found = []; const taken = new Set();
  const add = (family, kind, root, why, more) => { const key = `${family}\0${root}`; if (!taken.has(key)) { taken.add(key); found.push({ kind, root, why, ...more }); } };
  // A solution, a workspace or a CMake tree holds the projects below it: they are not products of their own.
  const held = (family, root) => (['rust', 'c', 'net', 'python', 'jvm'].includes(family) && found.some((f) => f.family === family && f.root !== root && inside(f.root, root)))
    // What an application compiles for itself, or builds with its own Gradle.
    || (['c', 'jvm'].includes(family) && [...found.filter((f) => ['android', 'xcode'].includes(f.family)).map((f) => f.root), ...flutter].some((r) => r === root || inside(r, root)));
  // An Xcode or a Gradle project is a folder of its own. A mobile project made by another tool belongs to that tool.
  const flutter = mine.filter((f) => nameOf(f) === 'pubspec.yaml').map(folderOf);
  const isTheirs = (root) => flutter.some((r) => r !== root && inside(r, root)) || mine.some((f) => /^capacitor\.config\./.test(nameOf(f)) && inside(folderOf(f), root) && folderOf(f) !== root);
  const xcode = [...new Set(mine.map((f) => f.match(/^(.*?)([^/]+\.(xcodeproj|xcworkspace))\//)).filter(Boolean).map((m) => `${m[1]}${m[2]}`))].sort((a, b) => Number(b.endsWith('.xcworkspace')) - Number(a.endsWith('.xcworkspace'))).filter((p) => !/\.xcodeproj\/project\.xcworkspace/.test(p));
  for (const p of xcode) { const root = folderOf(p); if (!isTheirs(root)) add('xcode', 'xcode', root, nameOf(p), { family: 'xcode', project: nameOf(p) }); }
  const gradle = mine.filter((f) => /^settings\.gradle(\.kts)?$/.test(nameOf(f))).map(folderOf);
  for (const root of gradle) if (!isTheirs(root) && mine.some((f) => inside(root, f) && nameOf(f) === 'AndroidManifest.xml')) add('android', 'android', root, 'AndroidManifest.xml, with Gradle', { family: 'android' });
  for (const sign of SIGNS) {
    for (const f of mine.filter((x) => sign.name.test(nameOf(x)))) {
      const root = folderOf(f); if (held(sign.family, root)) continue;
      const kind = sign.kind(f, read, mine); if (kind) add(sign.family, kind[0], root, kind[1], { family: sign.family, marker: f });
    }
  }
  // A page without a package: only where nothing else was seen.
  if (found.length === 0) for (const f of mine.filter((x) => nameOf(x) === 'index.html').slice(0, 1)) add('page', 'web', folderOf(f), 'index.html', { family: 'page', marker: f });
  return found;
};

// --- the starters -----------------------------------------------------------------------------------
// Each gives { prepare?, when?, zone, target?, unsupported?, test_files? } for one folder. `has` says whether a file is
// there, `read` its text.
const CI = { linux: { ci: 'linux' }, macos: { on: ['macos'], ci: 'macos' }, windows: { on: ['windows'], ci: 'windows' } };
const NO_CHECK = 'no check yet: describe one in .peer/project.yaml';
const at = (root) => (root === '' ? {} : { cwd: root });
const check = (root, name, run, more = {}) => ({ name, ...at(root), run, ...more });
// The preparation is played by /bin/sh here and by cmd.exe on a Windows runner: only double quotes serve both, and in cmd.exe
// parentheses do not bring you back to where you were.
const folder = (root) => (/["$`\\%!\p{C}]|(^|\/)-/u.test(root) ? stop(`a folder name that not every shell can be given: ${JSON.stringify(root)}. Describe this project by hand, from templates/project.yaml`) : `"${root}"`);
const enter = ({ root, run }) => (root === '' ? run : `cd ${folder(root)} && ${run}`);
const together = (all) => all.map((p, i) => `${enter(p)}${p.root === '' || i === all.length - 1 ? '' : ` && cd "${p.root.split('/').map(() => '..').join('/')}"`}`).join(' && ');
const globs = (root, ...all) => all.map((g) => under(root, g));

// How each runner of tests is given files. One that is not here is a runner whose files Peer cannot name.
const RUNNERS = [['node', /\bnode\b.*\s--test\b/], ['bun', /\bbun test\b/], ...['react-scripts', 'vitest', 'jest', 'mocha', 'ava', 'jasmine', 'tap', 'tape', 'uvu', 'qunit', 'karma', 'playwright', 'cypress'].map((n) => [n, new RegExp(`(^|[\\s/])${n}(\\s|$)`)])];
const runnerOf = (script, deps) => RUNNERS.find(([, said]) => said.test(script ?? ''))?.[0] ?? RUNNERS.find(([n]) => Object.hasOwn(deps, n))?.[0] ?? (script === null ? 'node' : null);

const nodeStarter = ({ root, kind }, { has, read }) => {
  const p = json(read(under(root, 'package.json'))); const deps = depsOf(p); const scripts = p.scripts ?? {};
  const up = (f) => { for (let r = root; ; r = folderOf(r)) { if (has(under(r, f))) return r; if (r === '') return null; } };
  const lock = [['bun', 'bun.lock'], ['bun', 'bun.lockb'], ['pnpm', 'pnpm-lock.yaml'], ['yarn', 'yarn.lock'], ['npm', 'package-lock.json']].map(([tool, f]) => ({ tool, at: up(f) })).find((l) => l.at !== null) ?? { tool: 'npm', at: null };
  const { tool } = lock; const x = { bun: 'bunx', pnpm: 'pnpm exec', yarn: 'yarn', npm: 'npx --no-install' }[tool];
  const own = { bun: 'bun run', pnpm: 'pnpm run', yarn: 'yarn run', npm: 'npm run' }[tool];
  const needs = tool === 'npm' ? {} : { needs: [tool] };
  const install = { bun: 'bun install --frozen-lockfile --ignore-scripts', pnpm: 'pnpm install --frozen-lockfile --ignore-scripts', yarn: 'yarn install --ignore-scripts', npm: lock.at === null ? 'npm install --ignore-scripts --no-save --no-package-lock' : 'npm ci --ignore-scripts' }[tool];
  const test = typeof scripts.test === 'string' && !/no test specified/.test(scripts.test) ? scripts.test : null;
  const runner = runnerOf(test, deps);
  const quick = { node: 'node --test {files}', bun: 'bun test {dot_files}', vitest: `${x} vitest run {files}`, jest: `${x} jest --runTestsByPath {files}`, mocha: `${x} mocha {files}` }[runner];
  const whole = { node: 'node --test', vitest: `${x} vitest run`, jest: `${x} jest`, mocha: `${x} mocha` }[runner];
  const lint = scripts.lint && 'lint'; const types = ['typecheck', 'type-check', 'types', 'check-types', 'tsc'].find((s) => scripts[s]);
  const checks = [
    types ? check(root, 'types', `${own} ${types}`, needs) : deps.typescript && has(under(root, 'tsconfig.json')) && check(root, 'types', `${x} tsc --noEmit`, needs),
    lint && check(root, 'lint', `${own} lint`, needs),
    test ? check(root, 'suite', `${own} test`, needs) : whole && check(root, 'suite', whole, runner === 'node' ? {} : needs),
    scripts.build && check(root, 'build', `${own} build`, { ...needs, slow: true }),
  ].filter(Boolean);
  const sources = globs(root, '**/*.{js,mjs,cjs,ts,mts,cts,jsx,tsx,vue,svelte,astro,css,scss,html,json}');
  const start = deps.vite && !deps.astro ? `${x} vite --port {port} --strictPort` : deps.next ? `${x} next dev -p {port}` : deps.astro ? `${x} astro dev --port {port}` : null;
  const bin = typeof p.bin === 'string' ? p.bin : Object.values(p.bin ?? {})[0];
  const go = (cmd) => (root === '' ? cmd : `cd ${quote(root)} && ${cmd}`);
  const target = kind === 'web' && start && some(deps, ['@playwright/test', 'playwright', 'playwright-core']) ? { driver: 'browser', when: sources, start: go(`exec ${start}`) }
    : kind === 'node-server' && scripts.start ? { driver: 'http', when: sources, start: go(`${own} start`), env: { PORT: '{port}' } }
      : kind === 'node-cli' && typeof bin === 'string' && /^[\w./-]+$/.test(bin) ? { driver: 'terminal', when: sources, start: `node ${quote(under(root, bin.replace(/^\.\//, '')))} --help` } : null;
  return {
    ...(Object.keys(deps).length > 0 || lock.at !== null ? { prepare: { root: lock.at ?? root, run: install } } : {}),
    zone: { paths: sources, ...(quick ? { tests: { ...at(root), run: quick, ...needs } } : {}), ...(checks.length > 0 ? { checks } : { human_only: NO_CHECK }) }, ...(target ? { target } : kind === 'web' ? { unsupported: { platform: 'browser', when: sources } } : {}),
  };
};
const pythonStarter = ({ root }, { files, has, read }) => {
  const project = read(under(root, 'pyproject.toml')) ?? ''; const uv = has(under(root, 'uv.lock'));
  const lists = files.filter((f) => folderOf(f) === root && /^requirements[^/]*\.txt$/.test(nameOf(f))).map(nameOf);
  const python = uv ? 'uv run python' : '.venv/bin/python';
  const linted = /\[tool\.ruff/.test(project) || has(under(root, 'ruff.toml')) || has(under(root, '.ruff.toml'));
  // The folder hides itself from git, whatever the project ignores.
  const install = uv ? 'uv sync' : `python3 -m venv .venv && echo '*' > .venv/.gitignore && .venv/bin/python -m pip install -q pytest${linted ? ' ruff' : ''}${lists.map((l) => ` -r ${l}`).join('')}${/^\[(project|build-system|tool\.poetry)\]/m.test(project) ? ' -e .' : ''}`;
  const more = { on: ['linux', 'macos'], needs: [uv ? 'uv' : 'python3'], ci: 'linux' };
  const { ci, ...here } = more;
  return {
    prepare: { root, run: install },
    zone: {
      paths: globs(root, '**/*.py'), tests: { ...at(root), run: `${python} -m pytest -q {files}`, ...here },
      checks: [...(linted ? [check(root, 'ruff', `${python} -m ruff check .`, more)] : []), check(root, 'suite', `${python} -m pytest -q`, more)],
    },
  };
};
const rustStarter = ({ root }, { has }) => {
  const more = { needs: ['cargo'], ...CI.linux }; const paths = globs(root, '**/*.rs');
  return {
    zone: { paths, checks: [check(root, 'clippy', 'cargo clippy --all-targets -- -D warnings', more), check(root, 'suite', 'cargo test', more)] },
    ...(has(under(root, 'src/main.rs')) ? { target: { driver: 'terminal', when: paths, start: `${root === '' ? '' : `cd ${quote(root)} && `}cargo run --quiet -- --help`, needs: ['cargo'], ci: 'linux' } } : {}),
  };
};
const goStarter = ({ root }, { has }) => {
  const { ci, ...here } = { needs: ['go'], ...CI.linux }; const more = { ...here, ci }; const paths = globs(root, '**/*.go');
  return {
    zone: {
      // Go plays packages, not files: those of the files it is given.
      paths, tests: { ...at(root), run: 'go test $(for f in {files}; do echo "./$(dirname "$f")"; done | sort -u)', ...here },
      checks: [check(root, 'vet', 'go vet ./...', more), check(root, 'suite', 'go test ./...', more)],
    },
    ...(has(under(root, 'main.go')) ? { target: { driver: 'terminal', when: paths, start: `${root === '' ? '' : `cd ${quote(root)} && `}go run . --help`, needs: ['go'], ci: 'linux' } } : {}),
  };
};
const C_TESTS = ['**/{test,tests}/**/*.{c,cc,cpp,cxx}', '**/{test_*,*_test}.{c,cc,cpp,cxx}'];
const BUILD = '.peer-build';
const cStarter = ({ root, marker }, { read }) => {
  const more = (...needs) => ({ on: ['linux', 'macos'], needs, ...CI.linux });
  const targets = [...(read(marker) ?? '').matchAll(/^(test|check)\s*:(?!=)/gm)].map((m) => m[1]);
  // A folder of its own that hides itself from git: many projects keep files of theirs in `build`.
  const built = `cmake -S . -B ${BUILD} && echo '*' > ${BUILD}/.gitignore && cmake --build ${BUILD}`;
  const checks = {
    'CMakeLists.txt': () => [check(root, 'build', built, more('cmake')), check(root, 'suite', `${built} && ctest --test-dir ${BUILD} --output-on-failure --no-tests=error`, more('cmake', 'ctest'))],
    'meson.build': () => [check(root, 'suite', `{ test -d ${BUILD} || meson setup ${BUILD}; } && echo '*' > ${BUILD}/.gitignore && meson test -C ${BUILD} --print-errorlogs`, more('meson', 'ninja'))],
  }[nameOf(marker)] ?? (() => [check(root, 'build', 'make', more('make')), ...(targets.length > 0 ? [check(root, 'suite', `make ${targets[0]}`, more('make'))] : [])]);
  return { zone: { paths: globs(root, '**/*.{c,h,cc,cpp,cxx,hh,hpp,hxx}'), checks: checks() }, test_files: C_TESTS };
};
const KERNEL = '/lib/modules/$(uname -r)/build';
const kernelStarter = ({ root }) => ({
  zone: {
    paths: globs(root, '**/*.{c,h}'), security: true,
    checks: [
      check(root, 'module builds', `make -C ${KERNEL} M="$PWD" modules`, { on: ['linux'], needs: ['make'], ci: 'linux' }),
      check(root, 'kernel style', `perl ${KERNEL}/scripts/checkpatch.pl --no-tree --terse -f {files}`, { on: ['linux'], needs: ['perl'], ci: 'linux', files: globs(root, '**/*.{c,h}') }),
    ],
  },
  test_files: ['**/*_kunit.c', ...C_TESTS], unsupported: { platform: 'loaded kernel module', when: globs(root, '**/*.{c,h}') },
});
const netStarter = ({ root }, { files, read }) => {
  // A program made of Windows windows is built and seen on Windows.
  const windows = files.some((f) => inside(root, f) && /\.csproj$/.test(f) && /<Use(WPF|WindowsForms)>\s*true|<TargetFrameworks?>[^<]*-windows/i.test(read(f) ?? ''));
  const more = { needs: ['dotnet'], ...(windows ? CI.windows : CI.linux) }; const paths = globs(root, '**/*.{cs,fs,xaml,razor,cshtml}');
  return {
    zone: { paths, checks: [check(root, 'build', 'dotnet build', more), check(root, 'suite', 'dotnet test', more)] },
    ...(windows ? { unsupported: { platform: 'Windows', when: paths } } : {}), test_files: ['**/*Tests.cs', '**/*Test.cs', '**/*.Tests/**/*.cs'],
  };
};
const msvcStarter = ({ root, marker }) => { const paths = globs(root, '**/*.{c,h,cc,cpp,cxx,hpp,rc}'); return { zone: { paths, checks: [check(root, 'build', `msbuild "${nameOf(marker)}" /p:Configuration=Release`, { needs: ['msbuild'], ...CI.windows })] }, unsupported: { platform: 'Windows', when: paths }, test_files: C_TESTS }; };
const swiftStarter = ({ root }) => { const more = { on: ['linux', 'macos'], needs: ['swift'], ci: 'macos' }; return { zone: { paths: globs(root, '**/*.swift'), checks: [check(root, 'build', 'swift build', more), check(root, 'suite', 'swift test', more)] } }; };
const xcodeStarter = ({ root, project }) => {
  const paths = globs(root, '**/*.{swift,m,mm,h}'); const by = project.endsWith('.xcworkspace') ? '-workspace' : '-project'; const scheme = project.replace(/\.\w+$/, '');
  return {
    zone: { paths, checks: [check(root, 'Xcode suite', `xcodebuild test ${by} ${quote(project)} -scheme ${quote(scheme)} -destination "platform=iOS Simulator,name=iPhone 17" CODE_SIGNING_ALLOWED=NO`, { host: true, needs: ['xcodebuild'], ...CI.macos })] },
    unsupported: { platform: 'iOS', when: paths },
  };
};
const androidStarter = ({ root }) => {
  const paths = globs(root, '**/*.{kt,java,xml}'); const more = { host: true, needs: ['java'], ...CI.linux };
  return { zone: { paths, checks: [check(root, 'Android suite', './gradlew testDebugUnitTest', more), check(root, 'Android build', './gradlew assembleDebug', { ...more, slow: true })] }, unsupported: { platform: 'Android', when: paths } };
};
const flutterStarter = ({ root }) => {
  const paths = globs(root, '**/*.dart'); const { ci, ...here } = { needs: ['flutter'], ...CI.linux }; const more = { ...here, ci };
  return { zone: { paths, tests: { ...at(root), run: 'flutter test {files}', ...here }, checks: [check(root, 'analysis', 'flutter analyze', more), check(root, 'suite', 'flutter test', more)] }, unsupported: { platform: 'Flutter', when: paths }, test_files: ['**/*_test.dart'] };
};
const jvmStarter = ({ root, marker }) => {
  const paths = globs(root, '**/*.{java,kt,scala,groovy}'); const more = { needs: [nameOf(marker) === 'pom.xml' ? 'mvn' : 'java'], ...CI.linux };
  return { zone: { paths, checks: [check(root, 'suite', nameOf(marker) === 'pom.xml' ? 'mvn -B -q test' : './gradlew test', more)] } };
};
const pageStarter = ({ root }) => ({ zone: { paths: globs(root, '**/*.{html,css,js,mjs}'), human_only: NO_CHECK } });
const STARTERS = {
  web: nodeStarter, 'node-server': nodeStarter, 'node-cli': nodeStarter, node: nodeStarter, python: pythonStarter, rust: rustStarter, go: goStarter, 'c-cpp': cStarter, 'kernel-module': kernelStarter,
  dotnet: netStarter, msvc: msvcStarter, 'swift-package': swiftStarter, xcode: xcodeStarter, android: androidStarter, jvm: jvmStarter, flutter: flutterStarter,
};

const HEAD = (kinds) => `# How Peer prepares, checks and tries this project: a starter, made from what the repository holds
# (${kinds.map((k) => `${k.kind}${k.root ? ` in ${k.root}` : ''}`).join(', ')}). Read it, correct it, then commit it as .peer/project.yaml.
# Reference: https://github.com/isopen-io/peer/blob/main/docs/settings/project.md
#
# "on" and "needs" say where a check can be played. Where they do not hold, the job named by "ci" judges it: Peer then
# waits for that job on the pull request, and never says that the check passed here.
# What a build leaves in the tree has to be in .gitignore: anything else is taken for the task's own work.

`;
export const starterFor = (kinds, { files = [], read = () => null } = {}) => {
  const known = new Set(files); const tools = { files, read, has: (f) => known.has(f) };
  const zones = {}; const targets = {}; const prepares = []; const unsupported = []; const tests = new Set();
  for (const k of kinds) {
    const base = [k.kind, ...k.root.split('/').filter(Boolean)].join('-').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    let name = base; for (let n = 2; Object.hasOwn(zones, name); n += 1) name = `${base}-${n}`;
    const s = (k.family === 'page' ? pageStarter : STARTERS[k.kind])(k, tools);
    zones[name] = s.zone; if (s.target) targets[name] = s.target;
    if (s.prepare) prepares.push(s.prepare); if (s.unsupported) unsupported.push(s.unsupported);
    (s.test_files ?? []).forEach((t) => tests.add(t));
  }
  const runs = prepares.filter((p, i) => prepares.findIndex((q) => q.root === p.root && q.run === p.run) === i);
  // Two checks of one name would hide one another in what Peer reports.
  const all = Object.entries(zones).flatMap(([zone, z]) => (z.checks ?? []).map((c) => ({ zone, c })));
  all.filter(({ c }) => all.filter((x) => x.c.name === c.name).length > 1).map((x) => [x, `${x.zone} ${x.c.name}`]).forEach(([x, name]) => { x.c.name = name; });
  const acceptance = { ...(Object.keys(targets).length > 0 ? { targets } : {}), ...(unsupported.length > 0 ? { unsupported } : {}) };
  return `${HEAD(kinds)}${stringify({
    ...(runs.length > 0 ? { prepare: { run: together(runs) } } : {}),
    ...(tests.size > 0 ? { test_files: [...tests] } : {}), zones, ...(Object.keys(acceptance).length > 0 ? { acceptance } : {}), ci: { workflow: 'peer-ci.yml' },
  }, { lineWidth: 0, aliasDuplicateObjects: false })}`;
};
