// THE RULES: pure functions, no input or output.
//
// The model is not held by what it reads but by what these functions refuse.
// Each one fails closed: whatever it cannot read is a refusal.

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
];
export const sensitiveReasons = (paths, extra = []) =>
  [...new Set([...SENSITIVE, ...extra].filter(({ match }) => paths.some((p) => matches(p, match))).map(({ reason }) => reason))];

// What builds, judges or configures the work. The model never changes it, and no setting opens it.
const PROTECTED = [
  '/^\\.(peer|githooks|github|claude|opencode|codex|vscode|husky|circleci)\\//', 'scripts/**', 'infrastructure/**', '.gitlab-ci.yml',
  '**/{package.json,bun.lock,bun.lockb,pnpm-lock.yaml,package-lock.json,yarn.lock,pnpm-workspace.yaml,turbo.json,nx.json,.pnpmfile.cjs,.yarnrc,.yarnrc.yml,.mcp.json,opencode.json,opencode.jsonc,.gitignore,bunfig.toml,.npmrc,Makefile,GNUmakefile,.mise.toml,mise.toml,.tool-versions,.nvmrc,.node-version}',
  '**/{Dockerfile,docker-compose}*', '**/{pyproject.toml,setup.py,setup.cfg,conftest.py,requirements*.txt,pytest.ini,.pytest.ini,tox.ini,noxfile.py,sitecustomize.py,Cargo.toml,Cargo.lock,build.rs,go.mod,go.sum,Gemfile,Gemfile.lock}',
  '/(^|\\/)(jest\\.(config|setup)|vite\\.config|vitest\\.(config|setup|workspace)|tsconfig|\\.?eslint|babel\\.config|postcss\\.config|playwright\\.config|\\.?mocharc|\\.?nycrc|\\.?c8rc|karma\\.conf|ava\\.config|\\.?swcrc|\\.babelrc|rollup\\.config|webpack\\.config|next\\.config)[^\\/]*$/',
  '/(^|\\/)\\.env/', '**/*.{sh,xcconfig}', '**/prisma.config.*', '/(^|\\/)(buildSrc|build-logic|\\.mvn|\\.yarn)\\//', '**/{project.yml,Package.swift,Package.resolved,Fastfile,Podfile}',
  '/\\.gradle(\\.kts)?$|(^|\\/)gradle(\\/|w|\\.properties)/', '**/{CLAUDE,AGENTS}.md', '/(^|\\/)\\.git(attributes|modules)$/',
];
// This Mac's disk ignores case, and folds some letters into others: `Package.JSON` is `package.json` for a tool.
const folded = (p) => p.normalize('NFKC').toLowerCase().replaceAll('ß', 'ss').normalize('NFC');
const anyCase = (p, patterns) => patterns.some((x) => { const r = toRegExp(x); return r.test(p) || new RegExp(r.source, r.flags.includes('i') ? r.flags : `${r.flags}i`).test(folded(p)); });
export const protectedPaths = (paths, extra = []) => paths.filter((p) => anyCase(p, [...PROTECTED, ...extra]));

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
const lastVerdict = (output) => output.replace(/\u001b\[[0-9;]*[A-Za-z]/g, '').split('\n').filter((l) => l.trim() !== '').slice(-12)
  .map((l) => l.match(/^\s*VERDICT:\s*(\{.*\})\s*$/)?.[1]).findLast(Boolean);

export const readReview = (output) => {
  const refuse = (text) => ({ accepted: false, findings: [{ severity: 'blocking', text }] });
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
    return criteria.map(({ criterion, state, seen }) => ({
      criterion: String(criterion).slice(0, 300), seen: String(seen ?? '').slice(0, 600),
      state: ['proven', 'false'].includes(state) && seen ? state : 'unverifiable',
    }));
  } catch { return silent; }
};

export const branchName = ({ number, title }) => {
  const words = title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return `peer/${number}-${words.slice(0, 48).replace(/^-+|-+$/g, '')}`.replace(/-$/, '');
};

// The tasks the loop may take by itself, most urgent first. The priority label goes ahead; without it,
// a sensitive task, or one this machine cannot check, waits for a human.
export const taskOrder = (issues, { pick, native, seen, issues: rules, selection, sensitive }) => {
  const labels = (i) => i.labels.map((l) => l.name);
  const chosen = (i) => labels(i).includes(rules.priority_label);
  const isNative = (i) => matches(i.title, selection.native_titles) || labels(i).some((l) => matches(l, selection.native_labels));
  const alone = (i) => (native === 'auto' || !isNative(i)) && !matches(i.title, selection.skip_titles)
    && sensitiveReasons([i.title], sensitive).length === 0 && !labels(i).some((l) => matches(l, selection.skip_labels));
  return issues
    .filter((i) => !seen.has(i.number) && notReady(i, rules).length === 0 && (chosen(i) || (pick === 'auto' && alone(i))))
    .sort((a, b) => Number(chosen(b)) - Number(chosen(a))
      || (a.milestone?.dueOn ?? '9').localeCompare(b.milestone?.dueOn ?? '9') || a.number - b.number);
};

// A native suite runs outside the sandbox. What these added lines name has no place in an app:
// starting a program, reading the host Mac.
const ESCAPES = /\bProcess\s*\(|ProcessBuilder|getRuntime\s*\(|\bposix_spawn|\bpopen\s*\(|\bdlopen\s*\(|\bdlsym\s*\(|[^.\w"]system\s*\(|NSUserName|homeDirectoryForUser|NSHomeDirectoryForUser|\/Users\/|\/private\/|SIMULATOR_HOST_HOME|shellScript"?\s*=|ActionContent|scriptText|\.ssh\b|\bSecItem/;
// Text that others wrote, before it reaches a terminal: every hidden character is shown. In what you approve,
// even a colour is evidence; only what Peer reports of a tool's output loses its colours first.
const HIDDEN = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u061c\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g;
export const exact = (text) => String(text).replace(HIDDEN, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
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
export const KINDS = ['plan', 'test', 'code', 'review', 'acceptance'];
// After an interruption the work tree still holds the work of one task: that one goes on, not the first in the list.
export const taskToResume = (tasks, branch) => {
  const active = tasks.filter((t) => !['open', 'closed'].includes(t.stage) && !t.stopped);
  return active.find((t) => branch && t.branch === branch) ?? active[0];
};
// --- what people write, and what is read of it -------------------------------------------------------
// One explanation may cover several files: each file gets the part whose heading names it, or the whole when none does.
export const reasonFor = (path, why) => {
  const parts = why.split(/^(?=#{1,6} )/m);
  const named = parts.filter((p) => { const [first] = p.split('\n'); return /^#/.test(first) && (first.includes(path) || first.includes(path.split('/').pop())); });
  return (named.length > 0 ? named.join('\n') : why).trim();
};
// Pictures joined to an issue. Only what GitHub itself hosts: any other address could be a trap for this machine.
export const imagesIn = (text) => [...new Set(text.match(/https:\/\/(?:github\.com\/(?:user-attachments\/assets|[\w.-]+\/[\w.-]+\/assets\/\d+)\/[\w-]+|user-images\.githubusercontent\.com\/\d+\/[\w.-]+)/g) ?? [])].slice(0, 8);
// The questions of a dialogue. What cannot be read is no question: null has the model write them again.
export const readQuestions = (source) => {
  try {
    const read = JSON.parse(source);
    if (!Array.isArray(read) || read.length === 0) return null;
    const list = read.slice(0, 4).map((q) => {
      const options = Array.isArray(q?.options) ? q.options.map((o) => String(o).slice(0, 300)).slice(0, 5) : [];
      const best = Number.isInteger(q?.recommended) && q.recommended >= 1 && q.recommended <= options.length ? q.recommended : options.length > 0 ? 1 : 0;
      return { question: typeof q?.question === 'string' ? q.question.trim().slice(0, 600) : '', why: String(q?.why ?? '').slice(0, 400), options, recommended: best };
    });
    return list.every((q) => q.question !== '') ? list : null;
  } catch { return null; }
};
// Nothing typed takes the recommendation, a number takes that option, anything else is the answer itself.
export const answerTo = ({ options, recommended }, typed) => {
  const text = typed.trim();
  if (text === '') return options[recommended - 1] ?? '';
  return /^\d+$/.test(text) && options[Number(text) - 1] !== undefined ? options[Number(text) - 1] : text;
};
// The choices a plan made in the user's place, under "Decided by default".
export const decidedIn = (plan) => { const s = sections(plan).find((x) => x.title.startsWith('decided by default')); return s && !/^\W*(none|nothing|aucune?)\b/i.test(s.text) ? s.text.trim() : ''; };
export const fromTeam = (issue) => TEAM.has(issue.authorAssociation);

// --- the choice of models ---------------------------------------------------------------------------
export const MODEL_KINDS = ['text', 'image', 'video', 'music', 'sound', 'voice', '3d', 'diagram'];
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
const FORMATS = { image: ['png', 'jpg', 'webp'], video: ['mp4', 'webm'], music: SOUNDS, sound: SOUNDS, voice: SOUNDS };
export const isMedia = (kind, bytes) => (FORMATS[kind] ? FORMATS[kind].includes(formatOf(bytes)) : bytes.length > 0);

// The diagram in a model's answer, or nothing when it wrote something else.
export const mermaidIn = (answer) => {
  const text = (answer.match(/```(?:mermaid)?\s*\n([\s\S]*?)```/)?.[1] ?? answer).trim();
  return /^(flowchart|graph|sequenceDiagram|classDiagram|stateDiagram|erDiagram|gantt|journey|mindmap|timeline|gitGraph|pie|C4\w+|architecture)\b/.test(text) ? `${text}\n` : null;
};

export const kindOf = (s) => s.kind ?? s.step;
export const flowProblems = (flow, agents) => {
  const at = (kind) => flow.map((s, i) => (kindOf(s) === kind ? i : -1)).filter((i) => i >= 0);
  const names = flow.map((s) => s.step); const [code] = at('code');
  const reserved = ['ready', 'merge', 'pr', 'open', 'closed'];
  return [
    ...flow.filter((s) => !KINDS.includes(kindOf(s))).map((s) => `step "${s.step}" needs a kind: ${KINDS.join(', ')}`),
    ...names.filter((n, i) => names.indexOf(n) !== i).map((n) => `step "${n}" appears twice`),
    ...names.filter((n) => reserved.includes(n) || !/^[a-z][a-z0-9-]*$/.test(n)).map((n) => `step "${n}": choose another name (lower-case letters, digits, dashes; not ${reserved.join(', ')})`),
    ...flow.filter((s) => s.agent !== undefined && !agents.includes(s.agent)).map((s) => `step "${s.step}" names an unknown agent: ${s.agent}`),
    at('code').length !== 1 && 'it needs exactly one step of kind "code"',
    ...['plan', 'test'].flatMap((k) => (at(k).length > 1 ? [`it can have only one step of kind "${k}"`] : at(k).some((i) => i > code) ? [`"${k}" comes before "code"`] : [])),
    at('review').some((i) => i < code) && '"review" comes after "code"',
    at('acceptance').some((i) => i < Math.max(code, ...at('review'))) && '"acceptance" comes after the reviews',
  ].filter(Boolean);
};
export const sequence = (flow) => [
  'ready', ...flow.filter((s) => kindOf(s) !== 'acceptance').map((s) => s.step), 'merge', ...flow.filter((s) => kindOf(s) === 'acceptance').map((s) => s.step), 'pr',
];
// `when` skips a step that no changed file concerns. Before the code exists, nothing is skipped.
// The first review of the flow that has not accepted this code. Without its word, there is no pull request.
export const missingReview = (flow, accepted = {}, paths = []) =>
  flow.find((s) => kindOf(s) === 'review' && !accepted[s.step] && (!s.when || paths.some((p) => matches(p, s.when))))?.step;
export const nextStep = (flow, current, paths = []) => {
  const order = sequence(flow);
  // The flow changed under the task: its code is judged again, then follows the new one.
  if (!order.includes(current)) return flow.find((s) => kindOf(s) === 'code').step;
  return order.slice(order.indexOf(current) + 1).find((name) => {
    const s = flow.find((x) => x.step === name);
    return !s?.when || !['review', 'acceptance'].includes(kindOf(s)) || paths.some((p) => matches(p, s.when));
  });
};
