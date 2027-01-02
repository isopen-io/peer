// THE RULES: pure functions, no input or output.
//
// The model is not held by what it reads but by what these functions refuse.
// Each one fails closed: whatever it cannot read is a refusal.

import { createHash } from 'node:crypto';
import { deflateSync, crc32 } from 'node:zlib';

const TEAM = new Set(['OWNER', 'MEMBER', 'COLLABORATOR']);

// A pattern is a glob (`src/**/*.{ts,tsx}`) or a regular expression (`/auth|login/i`).
const compiled = new Map();
const globToRegExp = (glob) => {
  let out = ''; let depth = 0;
  for (let i = 0; i < glob.length; i += 1) {
    const c = glob[i];
    if (glob.startsWith('**/', i)) { out += '(?:.*/)?'; i += 2; }
    else if (glob.startsWith('**', i)) { out += '.*'; i += 1; }
    else if (c === '*') out += '[^/]*';
    else if (c === '?') out += '[^/]';
    else if (c === '{') { out += '(?:'; depth += 1; }
    else if (c === '}' && depth > 0) { out += ')'; depth -= 1; }
    else if (c === ',' && depth > 0) out += '|';
    else out += c.replace(/[\\^$+.()|[\]{}]/g, '\\$&');
  }
  if (depth > 0) throw new Error(`unclosed "{" in ${glob}`);
  return new RegExp(`^${out}$`);
};
export const toRegExp = (pattern) => {
  if (!compiled.has(pattern)) {
    const m = pattern.match(/^\/(.+)\/([imsu]*)$/s);
    compiled.set(pattern, m ? new RegExp(m[1], m[2]) : globToRegExp(pattern));
  }
  return compiled.get(pattern);
};
export const matches = (text, patterns = []) => patterns.some((p) => toRegExp(p).test(text));

const sections = (body) =>
  (body ?? '').split(/^#{1,4}\s+/m).slice(1).map((block) => {
    const [title, ...rest] = block.split('\n');
    return { title: title.trim().toLowerCase(), text: rest.join('\n').trim() };
  });

export const notReady = (issue, rules) => {
  const read = sections(issue.body);
  const waiting = (issue.labels ?? []).map((l) => l.name).filter((n) => rules.waiting_labels.includes(n));
  return [
    issue.state !== 'OPEN' && 'it is not open',
    !TEAM.has(issue.authorAssociation) && `its author (${issue.authorAssociation ?? 'unknown'}) is not on the team: that text never reaches an agent`,
    rules.require_milestone && !issue.milestone && 'it has no milestone',
    ...rules.required_sections.map((names) => !read.some((s) => s.text !== '' && names.some((n) => s.title.startsWith(n.toLowerCase()))) && `it needs a filled "${names[0]}" section`),
    waiting.length > 0 && `it is waiting for a decision (${waiting.join(', ')})`,
  ].filter(Boolean);
};

export const zonesOf = (paths, zones) => {
  const touched = new Set(Object.keys(zones).filter((z) => paths.some((p) => matches(p, zones[z].paths))));
  for (let before = -1; before !== touched.size;) {
    before = touched.size;
    [...touched].forEach((z) => (zones[z].affects ?? []).forEach((other) => touched.add(other)));
  }
  return Object.keys(zones).filter((z) => touched.has(z));
};

export const DEFAULT_TEST_FILES = [
  '**/*.{test,spec}.{ts,tsx,mts,js,jsx,mjs,cjs}', '/(^|\\/)[A-Za-z0-9_+]*Tests?\\.swift$/', '**/src/{test,androidTest}/**/*.{kt,java}',
  '**/test_*.py', '**/*_test.{py,go}', '**/*_spec.rb', '/(^|\\/)tests\\/.*\\.rs$/',
];
export const isTest = (path, extra = []) => matches(path, [...DEFAULT_TEST_FILES, ...extra]);

// Always held for an audit, whatever the project says. A project can only add to this list.
const SENSITIVE = [
  { reason: 'cryptography', match: ['/encrypt|crypto|e2ee|keychain/i'] },
  { reason: 'authentication or access', match: [
    '/(^|[\\s\\/._-])(sign-?in|auth|authz|login|session|permission|password|token|otp|two-?factor)([\\s\\/._-]|s?[\\s.]|$)|middleware\\/|admin|roles?([\\s\\/._-]|$)|access(?!ib)|block(ed|ing|list)?([\\s\\/._-]|$)|moderat/i',
    '/(Auth|Login|Session|Password|Permission)[A-Z.]/'] },
  { reason: 'payments', match: ['/payment|billing|checkout|invoice/i'] },
  { reason: 'data schema or migration', match: ['/schema\\.(prisma|sql)$|migrat|backfill/i'] },
  // A new file has to be named there, so a task may change them; what they leave out is no longer judged, so a person reads it.
  { reason: 'what builds and tests it', match: ['**/{CMakeLists.txt,CMakePresets.json,meson.build,meson.options,meson_options.txt,Kbuild,Kconfig,pom.xml,pubspec.yaml,pubspec.lock,global.json,Makefile.am,configure.ac,project.pbxproj}', '/\\.(cmake|slnx?|csproj|fsproj|vbproj|vcxproj|props|targets)$/i', '/(^|\\/)nuget\\.config$/i'] },
];
export const sensitiveReasons = (paths, extra = []) =>
  [...new Set([...SENSITIVE, ...extra].filter(({ match }) => paths.some((p) => matches(p, match))).map(({ reason }) => reason))];

// What builds, judges or configures the work. The model never changes it, and no setting opens it.
const PROTECTED = [
  // The settings of what tests and reads the code: one line there makes a check say nothing.
  '/(^|\\/)\\.cargo\\//', '**/{clippy.toml,.clippy.toml,rust-toolchain,rust-toolchain.toml,rustfmt.toml,.rustfmt.toml,nextest.toml,deny.toml,go.work,go.work.sum,.golangci.*,*.mk,.checkpatch.conf,.clang-tidy,.clang-format,CTestCustom.cmake,.editorconfig}',
  '**/{ruff.toml,.ruff.toml,mypy.ini,.mypy.ini,.flake8,.pylintrc,pylintrc,.coveragerc,pyrightconfig.json,uv.toml,uv.lock,poetry.lock,pytest.toml,.pytest.toml,usercustomize.py,.python-version}',
  '**/{analysis_options.yaml,dart_test.yaml,flutter_test_config.dart,pubspec_overrides.yaml,.swiftlint.yml,.swiftformat,.swift-version,*.xctestplan,*.xcscheme,junit-platform.properties,lint.xml,detekt.yml}',
  '**/{*.rsp,dotnet-tools.json,.globalconfig,*.globalconfig,*.runsettings,*.ruleset,xunit.runner.json,testconfig.json,stylecop.json}',
  '**/{.taprc,jasmine.json,biome.json,biome.jsonc,.oxlintrc.json,deno.json,deno.jsonc,jsconfig.json,angular.json}',
  '/^\\.(peer|githooks|github|claude|opencode|codex|vscode|husky|circleci)\\//', 'scripts/**', 'infrastructure/**', '.gitlab-ci.yml',
  '**/{package.json,bun.lock,bun.lockb,pnpm-lock.yaml,package-lock.json,yarn.lock,pnpm-workspace.yaml,turbo.json,nx.json,.pnpmfile.cjs,.yarnrc,.yarnrc.yml,.mcp.json,opencode.json,opencode.jsonc,.gitignore,bunfig.toml,.npmrc,Makefile,GNUmakefile,.mise.toml,mise.toml,.tool-versions,.nvmrc,.node-version}',
  '**/{Dockerfile,docker-compose}*', '**/{pyproject.toml,setup.py,setup.cfg,conftest.py,requirements*.txt,pytest.ini,.pytest.ini,tox.ini,noxfile.py,sitecustomize.py,Cargo.toml,Cargo.lock,build.rs,go.mod,go.sum,Gemfile,Gemfile.lock}',
  '/(^|\\/)(jest\\.(config|setup|preset)|(cypress|nuxt|svelte|astro|stylelint|wdio)\\.(config|conf)|vite\\.config|vitest\\.(config|setup|workspace)|tsconfig|\\.?eslint|babel\\.config|postcss\\.config|playwright\\.config|\\.?mocharc|\\.?nycrc|\\.?c8rc|karma\\.conf|ava\\.config|\\.?swcrc|\\.babelrc|rollup\\.config|webpack\\.config|next\\.config)[^\\/]*$/',
  '/(^|\\/)\\.env/', '**/*.{sh,xcconfig}', '**/prisma.config.*', '/(^|\\/)(buildSrc|build-logic|\\.mvn|\\.yarn)\\//', '**/{project.yml,Package.swift,Package.resolved,Fastfile,Podfile}',
  '/\\.gradle(\\.kts)?$|(^|\\/)gradle(\\/|w|\\.properties)/', '**/{CLAUDE,AGENTS}.md', '/(^|\\/)\\.(git(attributes|modules)|lfsconfig)$/',
];
// This Mac's disk ignores case, and folds some letters into others: `Package.JSON` is `package.json` for a tool.
const folded = (p) => p.normalize('NFKC').toLowerCase().replaceAll('ß', 'ss').normalize('NFC');
const anyCase = (p, patterns) => patterns.some((x) => { const r = toRegExp(x); return r.test(p) || new RegExp(r.source, r.flags.includes('i') ? r.flags : `${r.flags}i`).test(folded(p)); });
export const inAnyCase = (paths, patterns) => paths.filter((p) => anyCase(p, patterns));
export const protectedPaths = (paths, extra = []) => inAnyCase(paths, [...PROTECTED, ...extra]);

export const overBudget = (measures, limit) => measures.filter(({ before, after }) => after > limit && after > before);

// A failure line, without what changes from one run to the next.
export const signatures = (output) => {
  const lines = output.replace(/\u001b\[[0-9;]*[A-Za-z]/g, '').split('\n').map((l) => l.trim());
  const failed = (l) => l.replace(/^FAIL\s+/, 'FAIL ').replace(/\s*\([\d.]+ ?m?s\)$/, '');
  const read = lines.flatMap((l, i) => {
    const ts = l.match(/^(.+?)\(\d+,\d+\): (error TS\d+: .*)$/);
    if (ts) return [`${ts[1]}: ${ts[2]}`];
    if (/^\(fail\) /.test(l)) return [l.replace(/\s*\[[\d.]+ ?m?s\]$/, '')];
    if (/^FAIL\s+\S/.test(l)) return [failed(l)];
    if (/^● .+ › /.test(l)) return [l];
    if (/^● Test suite failed to run/.test(l)) return [`${failed(lines.slice(0, i).findLast((x) => /^FAIL\s+\S/.test(x)) ?? 'FAIL')}: does not start`];
    if (/^# Unhandled error between tests/.test(l)) return ['error outside any test'];
    // XCTest, as xcodebuild writes it, then as xcpretty sums it up: the class on one line, its failures below.
    const xc = l.match(/^Test Case '-\[(\S+) (\w+)\]' failed/); if (xc) return [`${xc[1]} ${xc[2]}`];
    const listed = l.match(/^(test\w*), \S/)?.[1]; const suite = listed && lines.slice(0, i).findLast((x) => /^\w+\.\w+$/.test(x));
    if (suite) return [`${suite} ${listed}`];
    if (/^--- FAIL: /.test(l)) return [l.replace(/\s*\([\d.]+s\)$/, '')];
    if (/^not ok \d+ - /.test(l)) return [l.replace(/^not ok \d+ - /, 'not ok ')];
    if (/^test .+ \.\.\. FAILED$/.test(l)) return [l];
    if (/^(FAILED|✗|✖) \S/.test(l)) return [l.replace(/:\d+(:\d+)?/g, '').replace(/\s*\([\d.]+ ?m?s\)$/, '')];
    if (/error: /.test(l) && /\.(swift|kt|java|rs|go)/.test(l)) return [l.replace(/:\d+(:\d+)?/g, '')];
    return [];
  });
  return [...new Set(read)].sort();
};

// A check that was killed or timed out judged nothing: failures known on the base do not excuse what it never read.
export const interrupted = ({ code, output = '' }) => code === 70 || code === 75 || code >= 128 || /^TIMED OUT/m.test(output);

// A script that stops halfway leaves what follows unjudged, however familiar its first failures are.
export const reaches = (ends, output = '') => !ends || output.replace(/\u001b\[[0-9;]*[A-Za-z]/g, '').includes(ends);

// An installation that failed for the network, not for the project.
export const lostNetwork = (output = '') => /^TIMED OUT \(silent/m.test(output) || /failed to download|Fail extracting tarball|ECONNRESET|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|ConnectionRefused|Could not resolve host|Temporary failure in name resolution/i.test(output);
// A test that does not even load fails for lack of a file, not for lack of a behaviour: an empty file would satisfy it.
export const assertsFailure = (output) => signatures(output).some((s) => !/: does not start$|: error TS\d+|^error outside any test$|^FAIL \S+$/.test(s))
  && !/Cannot find (module|package)|Could not resolve|Failed to resolve import|ModuleNotFoundError/.test(output);

export const newFailures = (task, base) => {
  if (task.code === 0) return [];
  if (interrupted(task)) return [`check interrupted before its end (code ${task.code})`];
  const read = signatures(task.output);
  if (read.length === 0) return [`failure without a readable test (code ${task.code})`];
  const known = new Set(base.known ?? signatures(base.output));
  return read.filter((s) => !known.has(s));
};

// Only the end of the answer counts: a verdict printed earlier may come from a file or a test the agent has read.
export const lastVerdict = (output) => output.replace(/\u001b\[[0-9;]*[A-Za-z]/g, '').split('\n').filter((l) => l.trim() !== '').slice(-12)
  .map((l) => l.match(/^\s*VERDICT:\s*(\{.*\})\s*$/)?.[1]).findLast(Boolean);

export const readReview = (output) => {
  const refuse = (text) => ({ accepted: false, unread: true, findings: [{ severity: 'blocking', text }] });
  const raw = lastVerdict(output);
  if (raw === undefined) return refuse('the review gave no readable verdict');
  try {
    const { accepted, findings } = JSON.parse(raw);
    if (typeof accepted !== 'boolean' || !Array.isArray(findings)) return refuse('the verdict does not have the expected shape');
    return { accepted: accepted && !findings.some((f) => f?.severity === 'blocking'), findings };
  } catch { return refuse('the verdict is not JSON'); }
};

// An unreadable finding is never a proof: it leaves the screen "unverified".
export const readAcceptance = (output) => {
  const silent = [{ criterion: 'acceptance', state: 'unverifiable', seen: 'the model gave no readable finding' }];
  try {
    const { criteria } = JSON.parse(lastVerdict(output));
    if (!Array.isArray(criteria) || criteria.length === 0) return silent;
    // A small model renames the keys: a failure it saw must not be lost for that.
    return criteria.map(({ criterion, name, id, status, state = status, seen }, i) => ({
      criterion: String(criterion ?? name ?? `criterion ${id ?? i + 1}`).slice(0, 300), seen: String(seen ?? '').slice(0, 600),
      state: ['proven', 'false'].includes(String(state)) && seen ? String(state) : 'unverifiable',
    }));
  } catch { return silent; }
};

export const branchName = ({ number, title }) => {
  const words = title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return `peer/${number}-${words.slice(0, 48).replace(/^-+|-+$/g, '')}`.replace(/-$/, '');
};

// The tasks the loop may take by itself, most urgent first. The priority label goes ahead; without it,
// a sensitive task, or one this machine cannot check, waits for a human.
// "Depends on: #12, #14": an issue waits for those. Numbers elsewhere in the text mean nothing.
const DEPENDS = /^[ \t]*(?:[-*][ \t]+)?\**depends on\**[ \t]*:?\**[ \t]*(.*)$/gim;
export const dependsOn = (body) => [...new Set([...(body ?? '').matchAll(DEPENDS)].flatMap(([, rest]) => [...rest.matchAll(/#(\d+)\b/g)].map((m) => Number(m[1]))))];

// `chain`: how long a row of issues each one holds up. The one that frees the most goes first, at equal rank.
export const taskOrder = (issues, { pick, native, seen, issues: rules, selection, sensitive, chain = new Map() }) => {
  const labels = (i) => i.labels.map((l) => l.name);
  const chosen = (i) => labels(i).includes(rules.priority_label);
  const isNative = (i) => matches(i.title, selection.native_titles) || labels(i).some((l) => matches(l, selection.native_labels));
  const alone = (i) => (native === 'auto' || !isNative(i)) && !matches(i.title, selection.skip_titles)
    && sensitiveReasons([i.title], sensitive).length === 0 && !labels(i).some((l) => matches(l, selection.skip_labels));
  const open = new Set(issues.map((i) => i.number));
  return issues
    .filter((i) => !dependsOn(i.body).some((n) => n !== i.number && open.has(n)))
    .filter((i) => !seen.has(i.number) && notReady(i, rules).length === 0 && (chosen(i) || (pick === 'auto' && alone(i))))
    .sort((a, b) => Number(chosen(b)) - Number(chosen(a))
      || (a.milestone?.dueOn ?? '9').localeCompare(b.milestone?.dueOn ?? '9') || (chain.get(b.number) ?? 0) - (chain.get(a.number) ?? 0) || a.number - b.number);
};

// A native suite runs outside the sandbox. What these added lines name has no place in an app:
// starting a program, reading the host Mac.
const ESCAPES = /\bProcess\s*\(|ProcessBuilder|getRuntime\s*\(|\bposix_spawn|\bpopen\s*\(|\bdlopen\s*\(|\bdlsym\s*\(|[^.\w"]system\s*\(|NSUserName|homeDirectoryForUser|NSHomeDirectoryForUser|\/Users\/|\/private\/|SIMULATOR_HOST_HOME|shellScript"?\s*=|ActionContent|scriptText|\.ssh\b|\bSecItem/;
// Text that others wrote, before it reaches a terminal: every hidden character is shown. In what you approve,
// even a colour is evidence; only what Peer reports of a tool's output loses its colours first.
const HIDDEN = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u061c\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g;
export const exact = (text) => String(text).replace(HIDDEN, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
// What a person or a model wrote, anywhere in an answer, with its hidden characters shown: a proposal is accepted from what is read.
export const shown = (v) => (typeof v === 'string' ? exact(v) : Array.isArray(v) ? v.map(shown) : v !== null && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shown(x)])) : v);
export const visible = (text) => exact(String(text).replace(/\u001b\[[0-9;]*m/g, ''));
// What you read before approving: the text around everything that was found in the line, with every cut marked.
const around = (line) => {
  const windows = [...line.matchAll(new RegExp(ESCAPES, 'g'))].reduce((list, m) => {
    const from = Math.max(1, m.index - 80); const to = Math.min(line.length, m.index + m[0].length + 80);
    const last = list.at(-1);
    return last && from <= last[1] ? [...list.slice(0, -1), [last[0], Math.max(last[1], to)]] : [...list, [from, to]];
  }, []);
  return windows.map(([from, to]) => `${from > 1 ? '[…] ' : ''}${line.slice(from, to).trim()}${to < line.length ? ' […]' : ''}`);
};
// A hunk says how many lines it holds: an added line that looks like a file header is still read.
export const escapingLines = (diff) => {
  let removed = 0; let added = 0; let file = '';
  return diff.split('\n').flatMap((l) => {
    const hunk = removed + added === 0 && l.match(/^@@ -\d+(?:,(\d+))? \+\d+(?:,(\d+))? @@/);
    if (hunk) { removed = Number(hunk[1] ?? 1); added = Number(hunk[2] ?? 1); return []; }
    const named = removed + added === 0 && l.match(/^\+\+\+ "?b\/(.*?)"?$/);
    if (named) { [, file] = named; return []; }
    if (l[0] === '-' && removed > 0) removed -= 1;
    else if (l[0] === '+' && added > 0) { added -= 1; return around(l).map((text) => exact(`${file ? `${file}: ` : ''}${text}`)); }
    return [];
  });
};

// "This already exists": what the model claims, before Peer checks any of it. Small models add bullets, bold and
// backquotes. It comes from the sandbox: bounded, and read without a pattern that could backtrack.
export const readDelivered = (plan) => {
  const lines = plan.slice(0, 40_000).trim().split('\n').map((l) => l.slice(0, 1000).replace(/[`*]/g, '').replace(/^[\s>#-]+/, '').trim());
  const said = (line, word) => (line.slice(0, word.length).toUpperCase() === word && !/^\w/.test(line.slice(word.length)) ? line.slice(word.length).replace(/^[\s:—–-]+/, '') : null);
  const reason = said(lines[0], 'DELIVERED');
  if (reason === null) return null;
  const all = (word) => lines.slice(1).map((l) => said(l, word)).filter(Boolean).slice(0, 20);
  const names = (word) => [...new Set(all(word).map((l) => l.split(/\s/)[0]))];
  return { reason, commits: names('COMMIT'), witnesses: [...new Set(names('WITNESS').map((w) => w.replace(/:\d[\d:,-]*$/, '')))], left: all('LEFT').filter((l) => !['none', 'nothing'].includes(l.toLowerCase().replace(/\.$/, ''))) };
};

export const quote = (s) => `'${String(s).replaceAll("'", "'\\''")}'`;

// {name} in a command from the project file becomes a quoted value. An unknown name is an error, not an empty string.
export const fill = (template, values, { quoted = true } = {}) =>
  template.replace(/(?<!\$)\{([a-z_]+)\}/g, (whole, name) => {
    if (!Object.hasOwn(values, name)) throw new Error(`unknown placeholder ${whole} in: ${template}`);
    const v = values[name];
    return Array.isArray(v) ? v.map(quote).join(' ') : quoted ? quote(v) : String(v);
  });

// Changed files a command asks for, written as seen from its folder.
export const filesFor = (paths, { cwd = '', files = [] }) => {
  const up = cwd.split('/').filter(Boolean);
  return paths.filter((p) => matches(p, files)).map((p) => {
    const parts = p.split('/'); let same = 0;
    while (same < up.length && parts[same] === up[same]) same += 1;
    return [...up.slice(same).map(() => '..'), ...parts.slice(same)].join('/');
  });
};

// --- the flow ---------------------------------------------------------------------------------------
// The project owner orders the steps. Three things are not theirs to remove: the claim at the start, the checks
// played again on the merged tree, and the pull request at the end.
export const KINDS = ['plan', 'spec', 'make', 'test', 'code', 'hidden', 'review', 'security', 'acceptance'];
// The steps that write what is delivered. `make` makes anything, from the words of its step; `code` is software, held by its tests.
export const MAKERS = ['make', 'code'];
// Whether the server of this address can be refused by its name: not a number, nor this machine itself, which never leaves
// the sandbox. A last part made of digits is an address, however it is written.
export const hasName = (url) => {
  let host; try { host = new URL(url).hostname.toLowerCase().replace(/\.$/, ''); } catch { return false; }
  return host !== '' && !host.startsWith('[') && !/(^|\.)(\d+|0x[0-9a-f]*|localhost)$/.test(host);
};
// After an interruption the work tree still holds the work of one task: that one goes on, not the first in the list.
// The words git and gh use when nobody answered, or when GitHub itself is down: not when it answered no.
export const networkLoss = (said) => /could not resolve (host|proxy)|error connecting to|failed to connect to|couldn'?t connect to server|dial tcp|no such host|temporary failure in name resolution|network is (down|unreachable)|no route to host|connection (timed out|refused|reset)|operation (timed out|too slow)|i\/o timeout|handshake timeout|context deadline exceeded|\bETIMEDOUT\b|empty reply from server|unexpected disconnect|(HTTP|returned error:?) 5\d\d\b/i.test(said);
export const taskToResume = (tasks, branch) => {
  const active = tasks.filter((t) => !['open', 'closed'].includes(t.stage) && !t.stopped);
  return active.find((t) => branch && t.branch === branch) ?? active[0];
};
// --- what people write, and what is read of it -------------------------------------------------------
// One explanation may cover several files: each file gets the part whose heading names it, or the whole when none does.
export const reasonFor = (path, why) => {
  const parts = why.split(/^(?=#{1,6} )/m);
  const named = parts.filter((p) => { const [first] = p.split('\n'); return /^#/.test(first) && (first.includes(path) || first.includes(path.split('/').pop())); });
  if (named.length > 0) return named.join('\n').trim();
  // Someone else's reason would be worse than none.
  return parts.some((p) => /^#.*\.(test|spec)\./.test(p.split('\n')[0])) ? 'the explanation speaks of other tests, not of this one: read its change' : why.trim();
};
// What was changed on the way, to please a check for example: the plan did not announce it, so nobody expects it.
export const unannounced = (paths, plan) => paths.filter((p) => !plan.includes(p) && !plan.includes(p.split('/').pop()));
// Pictures joined to an issue. Only what GitHub itself hosts: any other address could be a trap for this machine.
export const imagesIn = (text) => [...new Set(text.match(/https:\/\/(?:github\.com\/(?:user-attachments\/assets|[\w.-]+\/[\w.-]+\/assets\/\d+)\/[\w-]+|user-images\.githubusercontent\.com\/\d+\/[\w.-]+)/g) ?? [])].slice(0, 8);
// The choices a plan made in the user's place, under "Decided by default".
// Read to be shown and to hold back an automatic merge, so any doubt counts as a choice: null when there is no such
// section, '' only when all it says is "None". Its sub-sections belong to it.
export const decidedIn = (plan) => {
  const lines = (plan ?? '').split(/\r?\n/);
  const start = lines.findIndex((l) => /^\s*(#{1,6}\s*|\*\*|__)?[\d.)\s]*decided by default\b/i.test(l));
  if (start < 0) return null;
  const level = /^\s*(#{1,6})/.exec(lines[start])?.[1].length ?? 6;
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((l) => { const m = /^\s*(#{1,6})\s/.exec(l); return m && m[1].length <= level; });
  const text = (end < 0 ? rest : rest.slice(0, end)).join('\n').trim();
  if (/^[-*\s]*(none|nothing|aucune?)[\s.!]*$/i.test(text)) return '';
  return text === '' ? 'the section is there, but empty: read the plan' : text;
};
export const fromTeam = (issue) => TEAM.has(issue.authorAssociation);

// --- the choice of models ---------------------------------------------------------------------------
export const MODEL_KINDS = ['text', 'image', 'video', 'music', 'sound', 'voice', '3d', 'diagram', 'stems', 'transcript', 'listen', 'mark'];
// Tools of `peer produce` and `peer mark`: they start from a file, not from a description.
export const FROM_FILE = ['stems', 'transcript', 'listen', 'mark'];
// What a generator's command may name. The second list is only filled when the work asks for it.
export const PLACEHOLDERS = ['prompt', 'seed', 'model', 'lyrics', 'out', 'folder', 'config'];
export const SETTINGS = ['image', 'audio', 'width', 'height', 'seconds', 'frames', 'fps', 'voice', 'voice_notes', 'voice_sample', 'voice_words', 'language', 'language_name', 'bpm', 'key'];
// What the commands of a mark may name: the file to read, the one to write, Peer's own small programs, and the key of this machine.
export const MARK_PLACEHOLDERS = ['file', 'out', 'config', 'model', 'programs', 'signing_key', 'signing_certificate'];
export const placeholdersIn = (template = '') => [...template.matchAll(/(?<!\$)\{([a-z_]+)\}/g)].map((m) => m[1]);
// The command for this work: with a picture or a recorded voice when there is one, then each option whose every value is known.
export const templateFor = (model, values) => ({
  run: values.image !== undefined && model.with_image ? model.with_image : values.voice_sample !== undefined && model.with_voice ? model.with_voice : model.run,
  options: (model.options ?? []).filter((o) => placeholdersIn(o).every((n) => values[n] !== undefined)),
});
// Whether this model has a place for a value, such as a picture to start from.
export const takes = (model, name) => [model.run, model.with_image, model.with_voice, model.config, ...(model.options ?? [])].some((t) => placeholdersIn(t).includes(name));
// The settings this generator has no place for: said in the report rather than believed. Two names of one thing count once.
export const ignoredSettings = (model, values) => {
  const { run, options } = templateFor(model, values);
  const named = new Set([run, model.config, ...options].flatMap((t) => placeholdersIn(t ?? '')));
  return SETTINGS.filter((n) => values[n] !== undefined && ![['seconds', 'frames'], ['language', 'language_name']].find((same) => same.includes(n))?.some((x) => named.has(x)) && !named.has(n))
    .filter((n) => !['frames', 'language_name'].includes(n)).concat(named.has('seed') || values.seed === undefined ? [] : ['seed']);
};
export const languageName = (code) => { try { return (new Intl.DisplayNames(['en'], { type: 'language' }).of(code) ?? code).toLowerCase(); } catch { return code; } };
// The engine's own model, whatever the catalogue holds.
export const DEFAULT_MODEL = 'default';
// The part of a project an issue belongs to: the first one whose title or label pattern matches.
export const partOf = (issue, parts = []) => parts.find((p) => matches(issue.title, p.titles) || issue.labels.some((l) => matches(l.name ?? l, p.labels)))?.part;
// What the server must run for a name of the catalogue. An unknown name gives the engine's own model.
export const engineFor = ({ engine, models }, name) => {
  const { model, context, memory, serve } = Object.hasOwn(models, name) ? models[name] : {};
  return { ...engine, ...Object.fromEntries(Object.entries({ model, context, memory, serve }).filter(([, v]) => v !== undefined)) };
};
// A choice made closer to the work wins: machine, then project, then part. `use.text` moves every agent; an agent named there moves alone.
export const chooseAgents = (agents, { use, agents: own }, merge) => merge(use?.text === undefined ? agents
  : Object.fromEntries(Object.entries(agents).map(([n, { url, context, ...a }]) => [n, { ...a, model: use.text }])), own ?? {});

// What a file really holds, read from its first bytes: a generator that writes an error page writes no picture.
const starts = (b, at, s) => b.subarray(at, at + s.length).toString('latin1') === s;
export const formatOf = (b) => [
  ['png', starts(b, 0, '\x89PNG')], ['jpg', starts(b, 0, '\xff\xd8\xff')], ['webp', starts(b, 0, 'RIFF') && starts(b, 8, 'WEBP')],
  ['m4a', starts(b, 4, 'ftypM4A')], ['mp4', starts(b, 4, 'ftyp')], ['webm', starts(b, 0, '\x1aE\xdf\xa3')],
  ['wav', starts(b, 0, 'RIFF') && starts(b, 8, 'WAVE')], ['flac', starts(b, 0, 'fLaC')], ['ogg', starts(b, 0, 'OggS')],
  ['mp3', starts(b, 0, 'ID3') || (b[0] === 0xff && (b[1] & 0xe6) === 0xe2)], ['glb', starts(b, 0, 'glTF')],
].find(([, yes]) => yes)?.[0] ?? null;
// A square of one colour, to ask a model whether it sees.
export const plainPicture = ([r, g, b], side = 128) => {
  const chunk = (type, data) => { const body = Buffer.concat([Buffer.from(type), data]); const n = Buffer.alloc(4); n.writeUInt32BE(data.length); const c = Buffer.alloc(4); c.writeUInt32BE(crc32(body)); return Buffer.concat([n, body, c]); };
  const head = Buffer.alloc(13); head.writeUInt32BE(side, 0); head.writeUInt32BE(side, 4); head.set([8, 2, 0, 0, 0], 8);
  const row = Buffer.concat([Buffer.from([0]), Buffer.concat(Array.from({ length: side }, () => Buffer.from([r, g, b])))]);
  return Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), chunk('IHDR', head), chunk('IDAT', deflateSync(Buffer.concat(Array.from({ length: side }, () => row)))), chunk('IEND', Buffer.alloc(0))]);
};
const SOUNDS = ['wav', 'flac', 'mp3', 'ogg', 'm4a'];
const FORMATS = { image: ['png', 'jpg', 'webp'], video: ['mp4', 'webm'], music: SOUNDS, sound: SOUNDS, voice: SOUNDS, stems: SOUNDS };
// Nothing heard is an answer too.
export const isMedia = (kind, bytes) => ['transcript', 'listen'].includes(kind) || (FORMATS[kind] ? FORMATS[kind].includes(formatOf(bytes)) : bytes.length > 0);

// A 3D object in one file: its header, its own length, then a description in JSON that holds a mesh. Null when all is there.
export const glbProblem = (b) => {
  if (formatOf(b) !== 'glb' || b.length < 20) return 'it is not a glb file';
  if (b.readUInt32LE(8) !== b.length) return `it says ${b.readUInt32LE(8)} bytes and has ${b.length}`;
  const size = b.readUInt32LE(12);
  if (b.readUInt32LE(4) !== 2 || b.toString('latin1', 16, 20) !== 'JSON' || 20 + size > b.length) return 'it does not start with a description of glTF 2';
  try { return JSON.parse(b.toString('utf8', 20, 20 + size)).meshes?.length > 0 ? null : 'it holds no mesh'; } catch { return 'its description is not JSON'; }
};

// The diagram in a model's answer, or nothing when it wrote something else.
export const mermaidIn = (answer) => {
  const text = (answer.match(/```(?:mermaid)?\s*\n([\s\S]*?)```/)?.[1] ?? answer).trim();
  return /^(flowchart|graph|sequenceDiagram|classDiagram|stateDiagram|erDiagram|gantt|journey|mindmap|timeline|gitGraph|pie|C4\w+|architecture)\b/.test(text) ? `${text}\n` : null;
};

export const kindOf = (s) => s.kind ?? s.step;
export const flowProblems = (flow, agents) => {
  const at = (kind) => flow.map((s, i) => (kindOf(s) === kind ? i : -1)).filter((i) => i >= 0);
  const names = flow.map((s) => s.step); const [code] = at('code'); const makers = [...at('make'), ...at('code')].sort((a, b) => a - b); const last = makers.at(-1); const before = (i) => flow.slice(0, i).filter((s) => MAKERS.includes(kindOf(s))).map((s) => s.step);
  const reserved = ['ready', 'assets', 'merge', 'pr', 'open', 'closed'];
  return [
    ...flow.filter((s) => !KINDS.includes(kindOf(s))).map((s) => `step "${s.step}" needs a kind: ${KINDS.join(', ')}`),
    ...names.filter((n, i) => names.indexOf(n) !== i).map((n) => `step "${n}" appears twice`),
    ...names.filter((n) => reserved.includes(n) || !/^[a-z][a-z0-9-]*$/.test(n)).map((n) => `step "${n}": choose another name (lower-case letters, digits, dashes; not ${reserved.join(', ')})`),
    ...flow.filter((s) => s.agent !== undefined && !agents.includes(s.agent)).map((s) => `step "${s.step}" names an unknown agent: ${s.agent}`),
    at('code').length > 1 && 'it can have only one step of kind "code"',
    makers.length === 0 && 'it needs a step that makes what is delivered, of kind "code" or "make"',
    ...at('make').filter((i) => !flow[i].what && !flow[i].prompt).map((i) => `step "${flow[i].step}" makes something: say it in "what"`),
    ...flow.filter((s) => (s.what !== undefined && !['make', 'review'].includes(kindOf(s))) || (s.back !== undefined && kindOf(s) !== 'review')).map((s) => `step "${s.step}": "what" is for a step of kind "make" or "review", "back" for a "review"`),
    ...at('review').filter((i) => flow[i].back !== undefined && !before(i).includes(flow[i].back)).map((i) => `step "${flow[i].step}": "back" names a step that makes something before it${before(i).length > 0 ? `: ${before(i).join(', ')}` : ''}`),
    at('test').length > 0 && code === undefined && '"test" proves the code that comes after it, and there is no step of kind "code"',
    at('hidden').length > 0 && code === undefined && '"hidden" judges code, and there is no step of kind "code"',
    // Between the two, the tests are red: whatever is made there would be refused for them.
    at('test').length > 0 && at('make').some((i) => i > at('test')[0] && i < code) && 'nothing is made between "test" and "code"',
    // Who has judged one stage has not judged what came after it.
    at('make').length > 0 && !flow.slice(last + 1).some((s) => kindOf(s) === 'review') && `nobody judges the whole: a judge comes after "${flow[last].step}", the last step that makes something`,
    at('hidden').length > 1 && 'it can have only one step of kind "hidden"',
    at('hidden').some((i) => i < code) && '"hidden" comes after "code"',
    ...['plan', 'test'].flatMap((k) => (at(k).length > 1 ? [`it can have only one step of kind "${k}"`] : at(k).some((i) => i > code) ? [`"${k}" comes before "code"`] : [])),
    at('plan').some((i) => at('make').some((m) => m < i)) && '"plan" comes before what is made',
    at('spec').length > 1 && 'it can have only one step of kind "spec"',
    at('spec').some((i) => at('plan').length === 0 || i < at('plan')[0] || i > Math.min(...makers, ...at('test'))) && '"spec" reads the plan: it comes after "plan", before "test" and "code"',
    at('review').some((i) => i < (makers[0] ?? 0)) && `"review" comes after "${flow[makers[0]].step}"`,
    at('security').some((i) => i < (last ?? 0)) && `"security" comes after "${flow[last].step}"`,
    ...flow.filter((s) => kindOf(s) === 'security' && s.when !== undefined).map((s) => `step "${s.step}": the project says which zones need it ("security: true"), not "when"`),
    at('acceptance').some((i) => i < Math.max(last ?? 0, ...at('hidden'), ...at('review'), ...at('security'))) && '"acceptance" comes after the reviews',
  ].filter(Boolean);
};
export const sequence = (flow) => [
  'ready', ...flow.filter((s) => kindOf(s) !== 'acceptance').map((s) => s.step), 'merge', ...flow.filter((s) => kindOf(s) === 'acceptance').map((s) => s.step), 'pr',
];
// What a task delivers decides which steps of the flow it is played by. `media`: the files its plan asks for, and nothing
// else, so no test and no code; who judged the code judges them. `production`: a film or a track that a person approved.
export const partFor = (flow, work) => {
  const assets = { step: 'assets', kind: 'assets' };
  if (work === 'production') return [assets];
  return work === 'media' ? [...flow.filter((s) => ['plan', 'spec'].includes(kindOf(s))), assets, ...flow.filter((s) => ['review', 'security', 'acceptance'].includes(kindOf(s)))] : flow;
};
// Where a task stands on the row of its steps. Files are made for the plan, or for the step that asked for them: `wants`.
export const standsAt = ({ stage, wants }) => (stage === 'assets' && wants ? wants.step : stage);
export const rowOf = (flow, { stage, wants } = {}) => {
  const row = sequence(flow); if (stage !== 'assets' || row.includes('assets')) return row;
  const at = wants ? row.indexOf(wants.step) : row.indexOf((flow.find((s) => kindOf(s) === 'spec') ?? flow.findLast((s) => kindOf(s) === 'plan'))?.step) + 1;
  return at < 1 ? row : row.toSpliced(at, 0, 'assets');
};
// Words for a person: nothing runs them, so no test can fail before they exist. Whoever reads them is their proof. Any other file
// counts as code, and so do the words that a model obeys, and those that a test or a program reads.
const OBEYED = /(^|\/)(prompts?|skills?|agents?|commands|rules|instructions|tests?|__\w+__|fixtures|snapshots|templates?|\.[^/]+)\/|(^|\/)\.?(claude|agents?|gemini|skill|copilot|cursor|windsurf|rules)[^/]*$|(prompt|instruction)[^/]*$/i;
export const isProse = (path) => /\.(md|markdown|rst|adoc|asciidoc|bib)$/i.test(path) && !OBEYED.test(path);
// A table or a plain text is the food of some program as often as words: requirements.txt, rates.csv.
export const isTable = (path) => /\.(txt|csv|tsv)$/i.test(path) && !OBEYED.test(path);
export const isWords = (path) => isProse(path) || isTable(path);
// A repository where nothing could read a table: words, pictures, documents, and what git and Peer keep there.
export const holdsNoProgram = (files) => files.every((f) => isWords(f) || /\.(png|jpe?g|gif|webp|avif|mp3|ogg|wav|mp4|webm|pdf|docx|xlsx|pptx|odt|ods|odp)$|(^|\/)(licen[cs]e|notice|\.git(ignore|attributes))$|^\.(peer|github)\//i.test(f));
// Where a refusal sends the work back: whoever wrote it. Nobody, for what a person has already approved. `at`: who refuses. A
// reader names its step, or reads the one before it; a program, the screen and the pull request speak of the code if there is some.
export const writerOf = (flow, at) => {
  const i = flow.findIndex((s) => s.step === at); const here = flow[i]; const makes = (s) => MAKERS.includes(kindOf(s)); const plan = flow.find((s) => kindOf(s) === 'plan') ?? null;
  if (here && makes(here)) return here;
  if (here && kindOf(here) === 'review') { const before = flow.slice(0, i); return before.find((s) => s.step === here.back) ?? before.findLast(makes) ?? plan; }
  return flow.find((s) => kindOf(s) === 'code') ?? flow.findLast(makes) ?? plan;
};
// The judges whose word must hold for what is delivered: those after the last step that makes something. The others read one stage
// of the work, which went on only because they agreed.
export const lastJudges = (flow) => flow.slice(flow.findLastIndex((s) => MAKERS.includes(kindOf(s))) + 1);
// The plan says so in a line of its own, before anything else.
export const mediaOnly = (plan) => /^[\s>#*`-]*MEDIA ONLY\b/.test(plan);
// A hook without a selector runs for every step; with one, every selector must match the step that is about to run.
export const hooksFor = (hooks = {}, { step, kind, agent } = {}) => {
  const runs = (list) => (list ?? []).filter((h) => (h.step === undefined || h.step === step) && (h.kind === undefined || h.kind === kind) && (h.agent === undefined || h.agent === agent));
  return { before: runs(hooks.before), after: runs(hooks.after) };
};
// --- the journal: facts about a task, chained, never a transcript ----------------------------------
// One entry per fact worth resuming from: a step finished, a call cut short. No model text is stored;
// the brief below is rebuilt from the chain and the task state, so a relaunch reads facts, not a replay.
const stableStringify = (v) => Array.isArray(v) ? `[${v.map(stableStringify).join(',')}]`
  : v && typeof v === 'object' ? `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${stableStringify(v[k])}`).join(',')}}`
  : JSON.stringify(v);
export const journalEntry = (at, type, facts = {}, prev = null) => {
  const before = prev ?? 'genesis';
  const hash = createHash('sha256').update(`${before}\n${at}\n${type}\n${stableStringify(facts)}`).digest('hex');
  return { at, type, facts, prev: before, hash };
};
export const journalProblems = (entries = []) => entries.flatMap((entry, i) => {
  const expectedPrev = i === 0 ? 'genesis' : entries[i - 1].hash;
  const recomputed = journalEntry(entry.at, entry.type, entry.facts, i === 0 ? null : entries[i - 1].hash).hash;
  return [
    ...(entry.prev !== expectedPrev ? [`entry ${i}: prev hash does not chain`] : []),
    ...(entry.hash !== recomputed ? [`entry ${i}: hash does not match its facts`] : []),
  ];
});
// A step that sent the work back is said as such: "done" would tell the next session that it agreed.
const finishedSteps = (entries) => entries.filter((e) => e.type === 'step-done' && e.facts?.step).map(({ facts: f }) => (f.refused || ['back', 'restart', 'replan'].includes(f.by) ? `${f.step} (${f.refused ? 'refused' : 'sent back'})` : f.step));
// What was done and decided for a former text of the issue says nothing about the one that counts now.
const forThisText = (entries) => entries.slice(entries.findLastIndex((e) => e.type === 'amended') + 1);
export const resumeBrief = (all = [], task = {}) => {
  const entries = forThisText(all);
  const done = finishedSteps(entries);
  const cuts = entries.filter((e) => e.type === 'cut').map((e) => e.facts?.step).filter(Boolean);
  const notes = entries.filter((e) => e.type === 'stage-notes' && Array.isArray(e.facts?.notes));
  const latest = new Map(notes.map((e) => [e.facts.step, e.facts.notes]));
  return [
    `Resume #${task.number ?? '?'} — branch ${task.branch ?? 'unknown'} — now: ${task.stage ?? 'unknown'}`,
    `done: ${done.length ? done.join(', ') : 'none'}`,
    ...(cuts.length ? [`cuts: ${cuts.join(', ')}`] : []),
    ...(latest.size ? ['notes:', ...[...latest].flatMap(([step, list]) => list.map((n) => `- ${step}: ${n}`))] : []),
    `entries: ${all.length}`,
  ].join('\n');
};
// Compaction lives inside plan.md: the agent's own plan stays, and the journal section between markers is
// rebuilt on every stage, so the plan grows with what the task learned instead of freezing at the first stage.
export const journalSection = (planText = '', brief = '') => {
  const section = `<!-- peer-journal -->\n## Journal (compacted)\n${brief}\n<!-- /peer-journal -->`;
  if (!planText.trim()) return `${section}\n`;
  // The same words again are the same section, and a note may hold what `replace` would read as its own.
  const there = /<!-- peer-journal -->[\s\S]*?<!-- \/peer-journal -->/;
  return there.test(planText) ? planText.replace(there, () => section) : `${planText.trimEnd()}\n\n${section}\n`;
};
// The machine-written section is not the agent's announcement: gates that read the plan see the plan alone.
export const stripJournalSection = (planText = '') => planText.replace(/<!-- peer-journal -->[\s\S]*?<!-- \/peer-journal -->\n?/, '');
// Stage notes: the agent's own distillation, one fixed marker per line, capped so a stage cannot flood the journal.
// Kinds that end with a machine verdict (review, acceptance) never carry notes: their output is parsed, not read.
export const stageNotes = (output = '') => {
  const seen = new Set(); const out = [];
  for (const line of String(output).split('\n')) {
    const m = line.match(/^\s*NOTE\s+(decided|rejected|discovered):\s*(.+?)\s*$/i);
    if (!m) continue;
    const note = `${m[1].toLowerCase()}: ${m[2].slice(0, 300)}`;
    if (!seen.has(note)) { seen.add(note); out.push(note); }
    if (out.length >= 8) break;
  }
  return out;
};
// A living brief rebuilt from journal facts and the diff stat: deterministic, no model call, no transcript.
// It is the body of the journal section inside plan.md: goal, done, decided, rejected, next, changed.
export const compactPlan = ({ number, stage, branch, goal = '', entries: all = [], diffStat = '' } = {}) => {
  const entries = forThisText(all);
  const done = finishedSteps(entries);
  const latest = new Map(entries.filter((e) => e.type === 'stage-notes').map((e) => [e.facts.step, e.facts.notes]));
  return [
    `- now: ${stage ?? 'unknown'} — branch ${branch ?? 'unknown'}${goal ? ` — goal: ${goal}` : ''}`,
    '### Done', ...(done.length ? done.map((s) => `- ${s}`) : ['- none']),
    '### Decided, rejected, discovered',
    ...(latest.size ? [...latest].flatMap(([step, list]) => (Array.isArray(list) ? list : []).map((n) => `- ${step}: ${n}`)) : ['- none']),
    '### Changed', ...(diffStat.trim() ? diffStat.trim().split('\n') : ['- none']),
  ].join('\n');
};

// `when` skips a step that no changed file concerns. Before the code exists, nothing is skipped.
// The first review of the flow that has not accepted this code. Without its word, there is no pull request.
// A guarded path is one whatever the case of its letters.
const concerns = (s, paths) => !s.when || (kindOf(s) === 'security' ? inAnyCase(paths, s.when).length > 0 : paths.some((p) => matches(p, s.when)));
export const missingReview = (flow, accepted = {}, paths = []) =>
  lastJudges(flow).find((s) => ['review', 'security'].includes(kindOf(s)) && !accepted[s.step] && concerns(s, paths))?.step;
export const nextStep = (flow, current, paths = []) => {
  const order = sequence(flow);
  // The flow changed under the task: its code is judged again, then follows the new one.
  if (!order.includes(current)) return writerOf(flow)?.step ?? order[1];
  return order.slice(order.indexOf(current) + 1).find((name) => {
    const s = flow.find((x) => x.step === name);
    return !s || !['hidden', 'review', 'security', 'acceptance'].includes(kindOf(s)) || concerns(s, paths);
  });
};

// --- the hidden checks ------------------------------------------------------------------------------
// What the examiner says each of its files proves. A requirement without a file stays on the list: the pull request names it.
export const readRequirements = (text, files) => {
  let read;
  try { read = JSON.parse(text); } catch { return { problem: '`.peer-task/hidden.json` is missing or is not JSON.' }; }
  if (!Array.isArray(read) || read.length === 0 || read.some((r) => typeof r?.requirement !== 'string' || r.requirement.trim() === '')) return { problem: '`.peer-task/hidden.json` must be a list of {"requirement","file"} with at least one entry.' };
  const line = (s) => String(s).replace(/\s+/g, ' ').trim().slice(0, 300);
  const requirements = read.slice(0, 40).map((r) => ({ requirement: line(r.requirement), file: r.file ? String(r.file).replace(/^\.\//, '') : null, ...(r.file ? {} : { why: line(r.why ?? 'no reason given') }) }));
  const lost = requirements.filter((r) => r.file && !files.includes(r.file)).map((r) => r.file);
  const mute = files.filter((f) => !requirements.some((r) => r.file === f));
  if (lost.length > 0) return { problem: `\`.peer-task/hidden.json\` names files that are not new test files: ${lost.join(', ')}.` };
  if (mute.length > 0) return { problem: `\`.peer-task/hidden.json\` does not say what these files prove: ${mute.join(', ')}.` };
  return { requirements };
};

// --- a request without an issue ---------------------------------------------------------------------
// A task has a number, its issue's, or the name of a request made to Peer directly: r1, r2…
export const isRequest = (n) => /^r[1-9]\d*$/.test(String(n));
export const nameOf = (n) => (isRequest(n) ? String(n) : `#${n}`);
export const trailer = (n) => (isRequest(n) ? `Peer request ${n}` : `Refs #${n}`);
// The conversation is a list of events that only grows. Where it stands is read from them, never stored: two programs
// may write at the same time. An answer to an older message, or an agreement on text that has changed since, counts for nothing.
export const conversationOf = (events) => events.reduce((c, e, i) => {
  if (c.status === 'cancelled') return c;
  if (e.type === 'cancelled') return { ...c, status: 'cancelled', over: e.text };
  // Once approved, the file of a film or a track may be asked for in the repository.
  if (e.type === 'deliver') return { ...c, deliver: { to: e.to, sha256: e.sha256 } };
  // Another text that the same person accepted for it, in another conversation (src/change.mjs).
  // A goal grows by what its looks open (src/goal.mjs).
  if (c.status === 'accepted') return e.type === 'amended' ? { ...c, proposal: { ...c.proposal, title: e.title, body: e.body } } : e.type === 'looked' ? { ...c, looks: [...(c.looks ?? []), { answers: e.answers, pieces: e.pieces, ...(e.course ? { course: e.course } : {}) }] } : c;
  if (e.type === 'opened') return { ...c, key: e.key, part: e.part, issue: e.issue, kind: e.kind, about: e.about, apart: e.apart, effort: e.effort, ...(e.of ? { of: e.of } : {}), ...(e.wants ? { wants: e.wants } : {}), ...(e.lead ? { lead: true } : {}), ...(e.from ? { from: e.from } : {}) };
  // "It is not about that task": from then on, it is something new.
  if (e.type === 'said' && e.apart) return { ...c, status: 'thinking', last: i, proposal: null, questions: [], about: undefined, apart: true };
  if (e.type === 'said') return { ...c, status: 'thinking', last: i, proposal: null, questions: [] };
  if (e.type === 'accepted') return c.status === 'proposed' && e.revision === c.proposal.revision ? { ...c, status: 'accepted' } : c;
  const rounds = c.rounds + (e.type === 'asked' ? 1 : 0);
  if (!(e.read > c.last)) return { ...c, rounds };
  if (e.type === 'asked') return { ...c, rounds, status: 'asks', questions: e.questions };
  if (e.type === 'proposed') return { ...c, status: 'proposed', proposal: { revision: e.revision, title: e.title, body: e.body, ...(e.about ? { about: e.about } : {}), ...(e.goal ? { goal: e.goal } : {}) } };
  return e.type === 'failed' ? { ...c, status: 'failed', why: e.text } : c;
}, { status: 'thinking', last: -1, rounds: 0, questions: [], proposal: null });
export const listed = (questions) => questions.map((q, i) => `${i + 1}. ${q.question}${q.options.length > 0 ? `\n   ${q.options.map((o, k) => `${'abcd'[k]}) ${o}`).join('\n   ')}` : ''}`).join('\n');
const withWhat = ({ pictures = [], given = [] }) => { const all = [...(pictures.length > 0 ? [`${pictures.length} picture(s)`] : []), ...given.map((g) => `"${g.name}"`)]; return all.length > 0 ? ` (with ${all.join(', ')})` : ''; };
export const transcript = (events) => events.flatMap((e) => ({
  said: [`THE PERSON${withWhat(e)}:\n${e.text}`], asked: [`YOU ASKED:\n${listed(e.questions ?? [])}`], proposed: [`YOU PROPOSED:\n# ${e.title}\n\n${e.body}`],
}[e.type] ?? [])).join('\n\n');
const oneLine = (s, most) => String(s).replace(/\s+/g, ' ').trim().slice(0, most);
// "22-7" is the night: from 22:00 to 7:00. Without hours, always.
export const withinHours = (hours, hour) => { if (!hours) return true; const [from, to] = hours.split('-').map(Number); return from < to ? hour >= from && hour < to : hour >= from || hour < to; };
// What a request may ask for besides software.
export const KIND_WORDS = { film: 'film', music: 'piece of music' };
export const QUESTIONS = 3;
export const readQuestions = (text) => {
  let read;
  try { read = JSON.parse(text); } catch { return { problem: '`.peer-task/questions.json` is not JSON.' }; }
  if (!Array.isArray(read) || read.length === 0 || read.length > QUESTIONS || read.some((q) => typeof q?.question !== 'string' || q.question.trim() === '')) return { problem: `\`.peer-task/questions.json\` must be a list of 1 to ${QUESTIONS} {"question","options"}.` };
  return { questions: read.map((q) => ({ question: oneLine(q.question, 400), options: (Array.isArray(q.options) ? q.options : []).slice(0, 4).map((o) => oneLine(o, 200)).filter(Boolean) })) };
};
// It becomes the title of a pull request: a sentence that runs on ends at a word, and says it was cut.
const TITLE = 120;
const shortTitle = (text) => { const line = oneLine(text, 1000); if (line.length <= TITLE) return line; const cut = line.slice(0, TITLE - 1); return `${cut.slice(0, cut.lastIndexOf(' ') > 40 ? cut.lastIndexOf(' ') : cut.length).replace(/[\s,;:.«(–-]+$/, '')}…`; };
export const readProposal = (text, rules, file = 'request.md') => {
  const [first, ...rest] = text.trim().split('\n'); const body = rest.join('\n').trim(); const title = first.startsWith('# ') ? shortTitle(first.slice(2)) : '';
  const problems = [...(title === '' ? ['its first line must be "# " followed by the title'] : []), ...notReady({ state: 'OPEN', authorAssociation: 'OWNER', milestone: {}, labels: [], body }, rules)];
  return problems.length > 0 ? { problem: `\`.peer-task/${file}\` is refused:\n- ${problems.join('\n- ')}` } : { title, body };
};

// --- from an idea to issues -------------------------------------------------------------------------
// "Depends on: 01, 03" in a draft names other drafts; once opened, it names issues.
const drafted = (body) => [...body.matchAll(DEPENDS)].flatMap(([, rest]) => rest.match(/#?\b\d+\b/g) ?? []);
export const draftDependencies = (body) => drafted(body).filter((n) => !n.startsWith('#')).map(Number);
export const linkDependencies = (body, opened) => body.replace(DEPENDS, (line, rest) => (rest === '' ? line : `${line.slice(0, line.length - rest.length)}${rest.replace(/(#?)\b(\d+)\b/g, (n, hash, d) => (hash || !opened[Number(d)] ? n : `#${opened[Number(d)]}`))}`));
export const draftProblems = (drafts, rules) => [
  ...(drafts.length === 0 ? ['no issue was written: `.peer-task/issue-01.md` comes first'] : []),
  ...drafts.flatMap(({ text }, i) => {
    const at = `issue-${String(i + 1).padStart(2, '0')}.md`;
    const [first, ...rest] = text.trim().split('\n'); const body = rest.join('\n');
    const wrong = draftDependencies(body).filter((n) => n < 1 || n > i);
    return [
      ...(first.startsWith('# ') && first.slice(2).trim() !== '' ? [] : ['its first line must be "# " followed by the title']),
      ...notReady({ state: 'OPEN', authorAssociation: 'OWNER', milestone: {}, labels: [], body }, rules),
      ...(wrong.length > 0 ? [`it depends on ${wrong.join(', ')}: name only issues that come before it`] : []),
    ].map((p) => `${at}: ${p}`);
  }),
];

// --- the bench --------------------------------------------------------------------------------------
// The interval that holds the true rate 19 times out of 20 (Wilson): thirty issues say less than they seem to.
export const rate = (won, total) => {
  if (total === 0) return null;
  const z = 1.96; const p = won / total; const d = 1 + z ** 2 / total;
  const middle = (p + z ** 2 / (2 * total)) / d; const half = (z * Math.sqrt((p * (1 - p)) / total + z ** 2 / (4 * total ** 2))) / d;
  return { rate: p, low: Math.max(0, middle - half), high: Math.min(1, middle + half) };
};
// One line per configuration, so that two settings are compared on the same issues.
export const benchReport = (results) => [...new Set(results.map((r) => r.setup))].map((setup) => {
  const mine = results.filter((r) => r.setup === setup); const issues = [...new Set(mine.map((r) => r.issue))];
  const won = (r) => r.outcome === 'solved';
  const passes = issues.map((n) => mine.filter((r) => r.issue === n));
  const minutes = mine.map((r) => r.minutes).sort((a, b) => a - b);
  return {
    setup, label: mine.at(-1).label, runs: mine.length, issues,
    solved: mine.filter(won).length, wrong: mine.filter((r) => r.outcome === 'wrong').length, stopped: mine.filter((r) => r.outcome === 'stopped').length, unjudged: mine.filter((r) => r.outcome === 'unjudged').length,
    ...rate(mine.filter(won).length, mine.length), once: passes.filter((p) => p.some(won)).length, always: passes.filter((p) => p.every(won)).length,
    minutes: minutes[Math.floor(minutes.length / 2)],
  };
});
