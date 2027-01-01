// THE PRACTICES OF THE TRADE: the phases of a digital project, what each one delivers, and what a repository shows of it.
// Pure functions, no input or output: `files` are the tracked files, `read` gives the text of one, or null.
//
// Only what is seen is said: a file that exists is evidence that somebody wrote it, not that it is good. What is not seen may
// exist elsewhere: the project then says where, or that it does not need it (`practices` in project.yaml).

export const PHASES = ['frame', 'design', 'build', 'verify', 'release', 'operate'];
// The first one holds for any subject: how good work goes, from its frame to what it teaches.
// That of observing a program is only for a work that needs it (practiceOf, in src/standing.mjs).
export const DISCIPLINES = ['process', 'software', 'interface', 'service', 'document', 'study', 'media'];

const UI = ['web', 'xcode', 'android', 'flutter']; const LOCKS = ['web', 'node-server', 'node-cli', 'node', 'rust', 'go', 'flutter', 'python'];
const any = (kinds, list) => kinds.some((k) => list.includes(k));
const first = (test) => ({ files }) => files.find((f) => test.test(f)) ?? null;
// A document is a page, at the root or where documents live: not a source file that has the same name.
const page = (name) => first(new RegExp(String.raw`^((docs?|documentation|\.github)\/(.*\/)?|)(${name})([^/]*\.(mdx?|rst|adoc|txt|html|docx|pdf|xlsx)|\/.+)$`, 'i'));
const readme = ({ files }) => files.find((f) => /^readme(\.\w+)?$/i.test(f)) ?? null;
const words = (text) => (text ?? '').replace(/```[\s\S]*?```/g, ' ').split(/\s+/).filter((w) => /\p{L}{2}/u.test(w)).length;
const flows = ({ files }) => files.filter((f) => /^(\.github\/workflows\/[^/]+\.ya?ml|\.gitlab-ci\.yml|Jenkinsfile|azure-pipelines\.yml|\.circleci\/config\.yml|bitbucket-pipelines\.yml|\.forgejo\/workflows\/[^/]+\.ya?ml)$/.test(f));
const flowSaying = (test) => (repo) => flows(repo).find((f) => test.test(repo.read(f) ?? '')) ?? null;
const either = (...ways) => (repo) => { for (const w of ways) { const f = w(repo); if (f) return f; } return null; };
const saying = (list, test) => ({ files, read }) => files.filter((f) => list.test(f)).slice(0, 40).find((f) => test.test(read(f) ?? '')) ?? null;

// What holds programs, whatever their kind. A repository of texts, studies or pictures owes no test and no lock file.
const CODE = /\.(m?[jt]sx?|cjs|py|rb|go|rs|c|cc|cpp|h|hpp|m|mm|java|kt|swift|dart|php|cs|fs|scala|ex|exs|lua|pl|r|jl|sh|ps1|sql|vue|svelte)$/i;
const coded = ({ kinds, files }) => kinds.length > 0 || files.some((f) => CODE.test(f));
// `when`: the products that need it. `ask`: how to ask Peer for it, in a person's words.
export const DELIVERABLES = [
  { phase: 'frame', name: 'product', what: 'who it is for and what they get', find: either(page('product|vision|brief|prd|pitch|cahier'), (r) => { const f = readme(r); return f && words(r.read(f)) >= 40 ? f : null; }),
    ask: 'Write docs/product.md: who this is for, the result they get and how it is measured, what the first version does and does not do, the constraints and the largest risk. One page.' },
  { phase: 'frame', name: 'scope', what: 'what is done first, and what is not done', find: either(page('roadmap|backlog|scope|requirements|specs?|specifications?'), page('product')),
    ask: 'Write docs/roadmap.md: the next steps in order, each with the result a person will see, what proves it, and what is left out on purpose.' },
  { phase: 'design', name: 'architecture', what: 'the parts, how they talk, and why', when: coded, find: either(page('architecture|adrs?|decisions?|c4'), first(/\.(puml|plantuml|mmd|dsl)$/i)),
    ask: 'Write docs/architecture.md: the parts and what each one does, how they talk, where the data lives, the choices that cost much to change with their reasons, and a Mermaid diagram.' },
  { phase: 'design', name: 'screens', what: 'the screens and their states, before their code', when: ({ kinds }) => any(kinds, UI), find: first(/^(docs\/)?(design|designs|mockups?|wireframes?|ux)\/|\.(fig|sketch|penpot|xd)$|(^|\/)(\.storybook\/|design-tokens?|tokens\.(json|css))|\.stories\.\w+$/i),
    ask: 'Draw in design/ the main screen as a page (.html), with its empty, loading and error states, in the colours and components this product already has.' },
  { phase: 'design', name: 'contract', what: 'what the API accepts and answers', when: ({ kinds }) => any(kinds, ['node-server']), find: first(/(^|\/)(openapi|swagger|asyncapi)[^/]*\.(ya?ml|json)$|schema\.graphql$|\.proto$/i),
    ask: 'Write the contract of the API as openapi.yaml from the routes that exist, and have a test check that each route answers what it says.' },
  { phase: 'build', name: 'set-up', what: 'how to install and run it', when: coded, find: saying(/^(readme|contributing|docs\/.*(install|setup|getting|develop))[^/]*$/i, /```[\s\S]*?\b(install|build|run|start|dev|make|cargo|go|npm|pip|gradle|curl)\b[\s\S]*?```/i),
    ask: 'Say in the README how to install, run and test this project on a new machine, with commands that were played.' },
  { phase: 'build', name: 'versions', what: 'dependencies held at an exact version', when: ({ kinds }) => any(kinds, LOCKS), find: first(/(^|\/)(package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?|Cargo\.lock|go\.sum|poetry\.lock|uv\.lock|Pipfile\.lock|pubspec\.lock|requirements[^/]*\.txt)$/),
    ask: 'Hold the dependencies at exact versions with the lock file of this project\'s package manager, and have the CI install from it.' },
  { phase: 'build', name: 'conventions', what: 'the habits of the code, held by a tool or written', when: coded, find: first(/(^|\/)(\.editorconfig|\.eslintrc[^/]*|eslint\.config\.\w+|biome\.jsonc?|\.prettierrc[^/]*|ruff\.toml|\.?rustfmt\.toml|\.clang-format|\.swiftlint\.yml|\.golangci\.ya?ml|detekt\.yml|contributing[^/]*|agents\.md|claude\.md)$/i),
    ask: 'Write CONTRIBUTING.md with the habits this code already follows, and add the formatter of its language with its default settings to the checks.' },
  { phase: 'verify', name: 'tests', what: 'tests that a program plays', when: coded, find: first(/(^|\/)(tests?|__tests__|spec|specs|e2e|androidTest|\w+Tests)\/.+\.\w+$|\.(test|spec)\.\w+$|_test\.(go|py|cc|cpp|dart|exs?)$|_spec\.rb$|(^|\/)test_[^/]+\.py$/),
    ask: 'Write the first tests of this project: the path that must never break, from one end to the other, then the rules that hold the most cases.' },
  { phase: 'verify', name: 'CI', what: 'the checks played at each change, on a clean machine', when: coded, find: flowSaying(/\b(tests?|check|verify|lint)\b/i),
    ask: 'Play the checks of this project at each pull request with a workflow, on a clean machine.' },
  { phase: 'verify', name: 'on-screen', what: 'the product used on screen, as a person does', when: ({ kinds }) => any(kinds, UI), find: either(first(/(^|\/)(e2e|cypress|maestro|\w+UITests|integration_test)\/|playwright\.config\.\w+$/i), saying(/^\.peer\/project\.yaml$/, /^acceptance:/m)),
    ask: 'Add an end-to-end test that uses the application on screen for its main path, by keyboard too.' },
  { phase: 'verify', name: 'known-flaws', what: 'dependencies watched for known flaws', when: coded, find: either(first(/(^|\/)(\.github\/dependabot\.ya?ml|renovate\.json5?|\.renovaterc[^/]*)$/), flowSaying(/codeql|trivy|osv-scanner|npm audit|cargo (audit|deny)|govulncheck|pip-audit|dependency-review/i)),
    ask: 'Have known flaws in the dependencies found every week, with the tool of the place this repository lives on.' },
  { phase: 'release', name: 'licence', what: 'what others may do with it', find: first(/^(licen[cs]es?|copying|unlicense)([.\-/][^/]*)?$/i), ask: 'Add a LICENSE file. Ask me which licence first, with the three that fit this project and what each one allows.' },
  { phase: 'release', name: 'changes', what: 'what each version changed, for those who use it', find: either(page('changelog|changes|history|release-?notes'), first(/^\.changeset\//), ({ tags = [] }) => (tags.length > 0 ? `the tag ${tags[0]}` : null)),
    ask: 'Write CHANGELOG.md from the history, in the words of those who use the product, and say how a version gets its number.' },
  { phase: 'release', name: 'delivery', what: 'one way to build and deliver a version', find: either(flowSaying(/\b(release|publish|deploy|pages|docker (build|push)|fastlane|goreleaser)\b/i), first(/(^|\/)(Dockerfile|docker-compose\.ya?ml|compose\.ya?ml|fastlane\/|\.goreleaser\.ya?ml|installer?[^/]*\.(sh|ps1)|install\.(sh|ps1))/i)),
    ask: 'Build and deliver a version of this project with one command or one workflow, and write how to go back to the one before.' },
  { phase: 'release', name: 'guide', what: 'how to use it, for the people it is for', find: either(first(/^(docs?|documentation)\/(.*\/)?[^/]+\.(mdx?|rst|adoc|html)$/i), (r) => { const f = readme(r); return f && words(r.read(f)) >= 250 ? f : null; }),
    ask: 'Write the guide of this product for the people it is for: their first five minutes, then each thing they come to do.' },
  { phase: 'operate', name: 'runbook', what: 'what to do when it breaks', when: ({ kinds, files }) => any(kinds, ['node-server']) || files.some((f) => /(^|\/)(compose|docker-compose)\.ya?ml$/.test(f)), find: page('runbooks?|playbooks?|operations?|operating|ops|on-?call|incidents?|deploy(ing|ment)?|backups?'),
    ask: 'Write docs/runbook.md: how to deploy, go back, back up and restore, and the first things to look at when it breaks, with commands that were played.' },
  { phase: 'operate', name: 'monitoring', what: 'signs that it works, and an alert when it does not', when: ({ kinds }) => any(kinds, ['node-server']), find: either(first(/(^|\/)(grafana|prometheus|alerts?|monitoring|otel)[^/]*(\.\w+|\/.+)$/i), saying(/(^|\/)package\.json$/, /"(@sentry\/|@opentelemetry\/|prom-client|dd-trace|newrelic|pino)/), saying(/^(src|server|api|app)\/.+\.(m?[jt]s|py|go)$/, /['"`]\/?(healthz?|readyz?|livez|health-?check)['"`]/)),
    ask: 'Have the service say whether it is alive and ready, count its requests, errors and durations, and log with the context of each request.' },
  { phase: 'operate', name: 'support', what: 'where users say what is wrong, and report a flaw', find: either(first(/^\.github\/ISSUE_TEMPLATE/i), page('security|support')),
    ask: 'Say how to report a problem and, in private, a security flaw: SECURITY.md and a short issue form.' },
];
export const DELIVERABLE_NAMES = DELIVERABLES.map((d) => d.name);

// What belongs to others, what is made for an example or a test, and the words given to a model.
const ASIDE = /(^|\/)(node_modules|vendor|third_party|Pods|dist|build|target|examples?|samples?|fixtures?|testdata|templates|prompts)\//;
const depth = (f) => f.split('/').length;
// What the repository shows, phase by phase. `own`: what the project says itself, `{ elsewhere: { name: place }, unneeded: [name] }`.
export const standingOf = ({ files, read = () => null, kinds = [], tags = [], own = {} }) => {
  const repo = { files: files.filter((f) => !ASIDE.test(f)).sort((a, b) => depth(a) - depth(b) || (a < b ? -1 : 1)), read, kinds, tags };
  const items = DELIVERABLES.filter((d) => !(own.unneeded ?? []).includes(d.name) && (!d.when || d.when(repo))).map(({ phase, name, what, find, ask }) => ({ phase, name, what, ask, seen: (Object.hasOwn(own.elsewhere ?? {}, name) ? own.elsewhere[name] : find(repo)) || null }));
  return PHASES.map((phase) => { const all = items.filter((i) => i.phase === phase); return { phase, items: all, seen: all.filter((i) => i.seen).length, of: all.length }; });
};
export const missingIn = (standing) => standing.flatMap((p) => p.items.filter((i) => !i.seen));
export const standingLines = (standing) => standing.flatMap(({ phase, items, seen, of }) => [`${phase.toUpperCase().padEnd(10)}${of === 0 ? 'nothing is asked of this kind of product' : `${seen} of ${of} seen`}`, ...items.map((i) => `  ${i.seen ? '✓' : '·'} ${i.name.padEnd(13)}${i.seen ?? `not seen: ${i.what}`}`)]);

// Which practices a session needs: the least that covers what it touches.
export const disciplinesFor = ({ kinds = [], documents = false, media = false } = {}) => DISCIPLINES.filter((d) => ({ process: true, software: true, interface: any(kinds, UI), service: any(kinds, ['node-server']), document: documents, study: documents, media })[d]);

// A few lines for each kind of step, one title each, in one file (practices/steps.md).
export const stepIn = (text, kind) => { const lines = String(text).split('\n'); const at = lines.findIndex((l) => l.trim() === `## ${kind}`); if (at < 0) return ''; const end = lines.findIndex((l, i) => i > at && /^## /.test(l)); return lines.slice(at + 1, end < 0 ? undefined : end).join('\n').trim(); };

// --- the next steps that a session proposes ---------------------------------------------------------------
export const NEXT = 5;
const WORK = ['software', 'film', 'music'];
export const readLead = (text) => {
  let v; try { v = JSON.parse(text ?? 'null'); } catch (e) { return { problem: `\`.peer-task/lead.json\` is not JSON: ${e.message}` }; }
  if (v === null || typeof v !== 'object' || Array.isArray(v)) return { problem: 'Write `.peer-task/lead.json`: {"state":"…","next":[…]}' };
  const bad = []; const said = (x, least, most) => typeof x === 'string' && x.trim().length >= least && x.trim().length <= most; const next = Array.isArray(v.next) ? v.next : [];
  if (!said(v.state, 20, 1200)) bad.push('`state`: where the project stands, in 20 to 1200 characters');
  if (next.length === 0 || next.length > NEXT) bad.push(`\`next\`: 1 to ${NEXT} steps, the most useful first`);
  next.slice(0, NEXT).forEach((n, i) => {
    const at = `step ${i + 1}`; if (n === null || typeof n !== 'object') { bad.push(`${at}: expected an object`); return; }
    if (!said(n.title, 8, 100)) bad.push(`${at}: \`title\`, the result as a person sees it, in 8 to 100 characters`);
    if (!said(n.text, 40, 3000)) bad.push(`${at}: \`text\`, the whole request, in 40 to 3000 characters: the next session reads nothing else`);
    if (!said(n.why, 10, 400)) bad.push(`${at}: \`why\` now, in 10 to 400 characters`);
    if (!PHASES.includes(n.phase)) bad.push(`${at}: \`phase\` is one of ${PHASES.join(', ')}`);
    if (n.kind !== undefined && !WORK.includes(n.kind)) bad.push(`${at}: \`kind\` is one of ${WORK.join(', ')}; documents, designs and pictures go with software`);
  });
  if (new Set(next.map((n) => String(n?.title).trim().toLowerCase())).size < next.length) bad.push('two steps have the same title');
  if (bad.length > 0) return { problem: bad.join('\n') };
  return { state: v.state.trim(), next: next.map(({ title, text: t, why, phase, kind = 'software' }) => ({ title: title.trim(), text: t.trim(), why: why.trim(), phase, kind })) };
};
