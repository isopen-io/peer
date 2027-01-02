// THE CONSOLE'S ANSWERS: what each address of the console gives, in one place (roadmap/23-console.md, point 4).
//
// The real server and the invented fleet of `peer dashboard --demo` are both tested against this file: the page is drawn
// on the second and used on the first, and a field that only one of them gives is a page that works in the demo alone.
//
// A shape is a word, or a map of fields, or a function that answers its complaints:
//   'string' 'number' 'boolean' 'any' 'object'      a kind of value
//   'a|b|c'                                          one of these words
//   '[shape]'                                        a list of them
//   'shape?'                                         that, or null
//   a name of SHAPES                                 that shape
// A field that is absent, or one that no shape names, is a complaint: the two sides say the same or the test fails.

const KINDS = {
  string: (v) => typeof v === 'string', number: (v) => typeof v === 'number' && Number.isFinite(v), boolean: (v) => typeof v === 'boolean',
  object: (v) => v !== null && typeof v === 'object' && !Array.isArray(v), any: () => true,
};
const PAPER = 'document|slides|sheet';
const STATES = 'ok|late|unreachable|refused|unknown|clock|none';

export const SHAPES = {
  right: 'read|talk|control|admin|work|machine|terminal',
  // Who asks, as the page shows it.
  who: (v) => (KINDS.object(v) && (v.owner === true || typeof v.person === 'string') ? [] : ['expected { owner: true } or { person }']),
  // Who opened a session, and through which hub, as the instance that holds it knows it; `hub` is null at that instance's own
  // page. All of it null: opened before the console, in a terminal or by the API.
  by: (v) => (KINDS.object(v) && (v.owner === true || typeof v.person === 'string') && (v.hub === null || typeof v.hub === 'string') ? [] : ['expected { owner: true, hub } or { person, hub }, hub being a name or null']),

  me: { instance: { name: 'string', version: 'string', os: 'string' }, as: 'who', from: 'here|tunnel', may: '[right]', write: 'boolean', code: 'boolean', links: 'number' },
  proof: { proof: 'string' },
  signin: { session: 'string', until: 'number' },
  error: { error: 'string' },

  fleet: { at: 'number', instances: '[summary]' },
  // An instance that does not answer keeps its name and its link; the rest is null, empty or zero.
  summary: {
    name: 'string', self: 'boolean', at: 'number?', link: 'health?', os: 'string?', version: 'string?', role: 'string?', write: 'boolean', may: '[right]',
    machine: 'machine?', loop: 'working|idle|paused|off?', paused: 'any', now: '[now]', held: '[held]', waiting: 'number', stopped: 'number',
    sessions: { yours: 'number', thinking: 'number', accepted: 'number' }, projects: '[project]',
  },
  health: { state: STATES, seen: 'number?', ms: 'number?', error: 'string?', may: '[right]' },
  machine: { tier: 'any', memory: 'any', sandbox: 'string?' },
  now: { project: 'string?', name: 'string?', title: 'string', stage: 'string?', stages: '[string]', stageSince: 'any' },
  held: { text: 'string', remedy: 'string', since: 'any' },
  project: { name: 'string', repo: 'string', enabled: 'boolean', parts: '[string]' },

  sessions: { at: 'number', sessions: '[session]', missing: '[string]' },
  session: {
    instance: 'string', project: 'string', repo: 'string', id: 'string', kind: 'string', status: 'thinking|asks|proposed|failed|accepted|cancelled', title: 'string', by: 'by?', at: 'any',
    turn: 'yours|peer|work|over', task: 'task?', issue: 'number?', production: 'production?', ahead: 'number', count: 'number',
  },
  // `further`: it used all its effort gives, and a higher one would go on. `asks`: it stopped to ask, and an answer starts it again.
  task: { stage: 'string?', stages: '[string]', url: 'string?', stopped: 'string?', further: 'boolean', asks: 'boolean' },
  production: { step: 'string', stopped: 'string?' },
  placed: { instance: 'string', project: 'string', why: 'string', session: 'session' },
  repos: { repos: '[repo]' },
  repo: { repo: 'string', instances: '[place]' },
  place: { name: 'string', project: 'string', parts: '[string]', kinds: '[string]' },

  // One task on the graph of its steps: `graph`, `walk` and `trail` are what `graphOf`, `walkOf` and `trailOf` of src/graph.mjs give;
  // `foreseen`, the steps of its flow before the work had some of its own.
  way: {
    project: 'string', number: 'string', name: 'string', title: 'string', stage: 'string', url: 'string?', stopped: '[string]?', graph: { nodes: '[object]', edges: '[object]' }, foreseen: '[string]',
    walk: { steps: 'object', moves: '[move]', seconds: 'number', again: 'number', returns: 'number' }, trail: '[leg]', ways: '[string]', retry: 'boolean', approval: 'boolean', sent: 'boolean',
  },
  move: { from: 'string', to: 'string', by: 'string', times: 'number' },
  leg: { from: 'string', to: 'string?', by: 'string', who: 'mind|flow|person|judge', act: 'ask|stop?', foreseen: 'string?', why: 'string?' },
  // What the mind of a task decided, and what was said to it and by it, in order. `led`: whether a model leads this work;
  // `deciding`: the step after which it decides now; `deaf`: why no word can be told, null when one can; `earlier`: how many moments
  // came before those. `cost`, and `used` of each decision, are null for who only talks.
  mind: {
    project: 'string', number: 'string', name: 'string', by: 'by?', led: 'boolean', stage: 'string', deciding: 'string?', waits: 'wanted?', unread: 'boolean', deaf: 'made|flow|over|unread|new?', earlier: 'number', moments: '[moment]',
    sum: { decisions: 'number', nobody: 'number', refused: 'number', seconds: 'number' }, cost: 'cost?',
  },
  wanted: { words: 'string', options: '[string]' },
  moment: (v) => fits(KINDS.object(v) && Object.hasOwn(v, 'words') ? 'spoken' : 'decided', v),
  // `nobody`: no model decided, `why` says so, and the flow went on. `law`: the one that refused an act (docs/engine/mind.md).
  decided: { at: 'number', after: 'string', nobody: 'boolean', act: 'next|steps|back|give|ask|stop', to: 'string?', why: 'string', steps: '[string]', seen: '[string]', refused: '[barred]', seconds: 'number', used: 'usage?' },
  usage: { model: 'string', in: 'number', out: 'number' },
  barred: { act: 'string', why: 'string', law: 'number?' },
  spoken: { at: 'number', by: 'person|mind|peer', words: 'string', asks: 'boolean', options: '[string]' },
  cost: { in: 'number', out: 'number', money: 'number', currency: 'string', limit: 'number?' },
  // The facts that one work leaves to the next. `outside`: it came from the web or from another agent.
  memory: { project: 'string', repo: 'string', led: 'boolean', facts: '[fact]' },
  fact: { n: 'number', fact: 'string', from: 'string', at: 'number', used: 'number?', outside: 'boolean' },

  // Which model plays each role, project by project, where it is, whether its key is there, and what was spent. `whole`: whether the
  // caller sees all of this instance; if not, neither the keys nor the spending.
  models: { at: 'number', whole: 'boolean', uses: '[uses]', models: '[model]', keys: '[key]', spent: 'spent?' },
  uses: { project: 'string', part: 'string?', leads: 'boolean', refused: 'boolean', trouble: 'string?', roles: '[role]' },
  role: { role: 'mind|make|judge|ask|document|diagram|vision|image|video|music|sound|voice', steps: '[string]', models: '[string]' },
  model: { name: 'string', kind: 'string', model: 'string', place: 'here|network|server|provider', at: 'string?', away: 'boolean', price: 'price?' },
  price: { in: 'number', out: 'number' },
  key: { provider: 'string', here: 'boolean', needed: 'boolean', used: 'boolean', where: 'string', run: 'string?' },
  spent: { currency: 'string', today: 'count', roles: '[spentAs]', day: 'number?', work: 'number?', full: 'boolean', works: '[spentOn]' },
  count: { answers: 'number', in: 'number', out: 'number', money: 'number', guessed: 'boolean' },
  spentAs: { role: 'string', answers: 'number', in: 'number', out: 'number', money: 'number', guessed: 'boolean' },
  spentOn: { project: 'string', number: 'string', name: 'string', title: 'string', last: 'number', answers: 'number', in: 'number', out: 'number', money: 'number', guessed: 'boolean' },

  // The neighbours, and the works that go between them and this instance (src/team/desk.mjs). `state` of one: `there` answers and says
  // no more, `closed` takes no work, `asking` has not answered yet, `away` does not answer.
  team: { at: 'number', whole: 'boolean', name: 'string', take: 'boolean', paused: 'boolean', mates: '[mate]', given: '[given]', taken: '[took]', asked: '[question]' },
  mate: { name: 'string', circle: 'here|fleet|outside', may: '[string]', give: 'boolean', projects: '[string]', state: 'free|busy|paused|closed|there|asking|away', ahead: 'number', os: 'string?', memory: 'number?', models: '[theirs]', trouble: 'string?' },
  theirs: { name: 'string', away: 'boolean' },
  given: { id: 'string', project: 'string', number: 'string?', name: 'string?', title: 'string', to: 'string?', state: 'offered|nobody|given|asks|delivered|refused|accepted|back|closed', at: 'number', heard: 'number?', news: 'string?', why: 'string?', asks: '[waiting]' },
  waiting: { number: 'number', words: 'string', run: 'string' },
  took: { id: 'string', project: 'string', number: 'string?', title: 'string', by: 'string', state: 'offered|working|asks|delivered|failed|canceled', at: 'number', last: 'number', news: 'string?', why: 'string?' },
  question: { id: 'string', project: 'string', words: 'string', by: 'string', at: 'number', state: 'waits|answered|failed|canceled', why: 'string?' },

  // The open issues of a project, as its loop last read them; `wave` is null for one that a circle holds.
  map: { at: 'number?', issues: '[issue]', longest: '[number]', circles: '[number]' },
  issue: { number: 'number', title: 'string', needs: '[number]', wave: 'number?', chain: 'number', behind: 'number' },

  // The projects of this instance, and what this machine has to link them. `taken`: Peer may start this task by itself.
  projects: { accounts: 'accounts', help: '[help]', kinds: '[start]', projects: '[home]' },
  accounts: { git: 'boolean', identity: 'boolean', github: { state: 'ready|missing|signed out|unreachable', login: 'string?' } },
  help: { what: 'string', why: 'string', run: 'string?' },
  start: { id: 'string', label: 'string' },
  home: { name: 'string', repo: 'string', base: 'string', where: 'here|git|github', address: 'string?', enabled: 'boolean', tasks: 'number', pulls: 'number' },
  kept: { project: 'home', reach: 'reach?', items: '[item]' },
  reach: { ok: 'boolean', text: 'string' },
  item: { number: 'number', kind: 'task|pull', title: 'string', state: 'open|closed|merged', draft: 'boolean', by: 'string', at: 'number', taken: 'boolean', remarks: 'number' },
  // `missing`: why the change of a pull request cannot be shown.
  one: {
    project: 'string', number: 'number', kind: 'task|pull', title: 'string', state: 'open|closed|merged', draft: 'boolean', by: 'string', at: 'number', taken: 'boolean', remarks: 'number',
    body: 'string', comments: '[comment]', branch: 'string?', base: 'string?', change: 'diff?', missing: 'string?',
  },
  comment: { by: 'string', body: 'string', at: 'number' },
  diff: { sha: 'string', text: 'string', cut: 'boolean', files: '[string]' },

  // Where a project stands, phase by phase, as its machine last read it, and the next steps that were proposed there.
  standing: { project: 'string', repo: 'string', at: 'number?', kinds: '[string]', phases: '[phase]', state: 'string?', moved: 'boolean', next: '[next]' },
  phase: { phase: 'string', items: '[deliverable]' },
  deliverable: { name: 'string', what: 'string', seen: 'string?', ask: 'string' },
  next: { title: 'string', text: 'string', why: 'string', phase: 'string', kind: 'software|film|music', taken: 'string?' },

  // The documents: those that people write here, the files they send, what the sessions made. `open`: { settings, body } for words, { book } for a workbook, { problem } when only
  // its text can be changed.
  // `by`: who wrote last; `owner`: whose it is; `sessions`: the ones it was given to.
  // `asks`: the changes that this caller asked for in words; `loop`: whether somebody is there to write them.
  papers: { papers: '[brief]', files: '[sent]', made: '[made]', asks: '[asked]', loop: 'running|paused|off' },
  // `of`: the document; `made`: the one that came of it; `text`: what it would say, only when this one is asked for alone.
  asked: { id: 'string', project: 'string', of: 'string', words: 'string', at: 'number', state: 'waits|ready|done|failed|over', revision: 'number?', made: 'string?', note: 'string?', problem: 'string?', text: 'string?' },
  brief: { instance: 'string', repo: 'string', id: 'string', project: 'string', kind: PAPER, title: 'string', at: 'number', by: 'by?', owner: 'by?', revision: 'number', ai: 'boolean', gone: 'boolean', shared: 'boolean', sessions: '[string]' },
  // A file that somebody sent. `notes`: what to know before opening it.
  sent: { instance: 'string', repo: 'string', id: 'string', project: 'string', kind: 'document|slides|sheet|text|image', format: 'string', name: 'string', size: 'number', at: 'number', owner: 'by?', gone: 'boolean', shared: 'boolean', notes: '[string]', sessions: '[string]' },
  // A file that a task made. `session` is null for the task of an issue; `size`, when only its pull request has the file.
  made: { instance: 'string', repo: 'string', id: 'string', project: 'string', number: 'string', session: 'string?', kind: 'string', name: 'string', path: 'string', words: 'string', source: 'string?', at: 'number', url: 'string?', shared: 'boolean', size: 'number?', owner: 'by?' },
  // One of either, by its address; and what is written in it.
  either: (v) => (KINDS.object(v) && Object.hasOwn(v, 'format') ? fits('sent', v) : fits('made', v)), words: { text: 'string?', problem: 'string?' },
  paper: {
    instance: 'string', repo: 'string', id: 'string', project: 'string', kind: PAPER, title: 'string', at: 'number', by: 'by?', owner: 'by?', revision: 'number', ai: 'boolean', gone: 'boolean', shared: 'boolean', sessions: '[string]',
    last: 'number', text: 'string', open: 'opened', problems: '[string]', files: '[string]',
  },
  opened: (v) => (KINDS.object(v) && (typeof v.problem === 'string' || KINDS.object(v.book) || (KINDS.object(v.settings) && typeof v.body === 'string')) ? [] : ['expected { settings, body }, { book } or { problem }']),
  versions: { versions: '[version]' },
  version: { revision: 'number', at: 'number', by: 'by?', why: 'string', ai: 'boolean' },
  file: { name: 'string', type: 'string', data: 'string' },

  // One object of a machine, as the atlas of tools/sonde gives it, and what leads out of it.
  thing: { key: 'string', name: 'string', kind: 'string', what: 'string', road: '[object]', measures: '[object]', parts: '[object]', rest: 'object?', count: 'number', doors: '[door]', facts: '[object]', notes: '[string]', counting: 'boolean', live: 'boolean' },
  door: { name: 'string', why: 'string?', count: 'number', items: '[object]' },
  // A shell of that machine; then what it has shown since the last look, in base 64: `count` is where that ends.
  // The page draws what Sonde says part by part, and this only holds the outline: what it is made of changes with each system.
  sonde: (v) => (!KINDS.object(v) ? ['expected an object'] : [...['machine', 'settings', 'system'].filter((k) => !KINDS.object(v[k])).map((k) => `${k}: expected an object`), ...['domains', 'devices', 'services', 'actions', 'networks', 'drivers', 'modules', 'findings'].filter((k) => !Array.isArray(v[k]) || !v[k].every(KINDS.object)).map((k) => `${k}: expected a list of objects`)]),
  answered: (v) => (!KINDS.object(v) ? ['expected an object'] : v.refused === undefined || (Array.isArray(v.refused) && v.refused.every(KINDS.string)) ? [] : ['refused: expected a list of words']),
  // It becomes a part of an address: nothing else than what terminals.mjs makes.
  terminalId: (v) => (typeof v === 'string' && /^[0-9a-f]{32}$/.test(v) ? [] : ['expected 32 hexadecimal digits']),
  terminal: { id: 'terminalId', user: 'string', shell: 'string', folder: 'string', admin: 'boolean' },
  screen: { data: 'string', count: 'number', lost: 'boolean', ended: 'number?' },
  done: { done: 'boolean' },

  doctor: { at: 'number', lines: '[line]' },
  line: { ok: 'boolean', text: 'string' },

  links: { name: 'string', port: 'number', addresses: '[string]', out: '[link]', in: '[link]' },
  // `in`: who follows this instance; its state and address are null. An invitation nobody used yet has `expires` and no fingerprint.
  link: { name: 'string', may: '[right]', projects: '[string]', since: 'number', seen: 'number?', state: `${STATES}?`, address: 'string?', fingerprint: 'string?', expires: 'number?' },
  invited: { invitation: 'string', expires: 'number' },
  people: { people: '[person]' },
  // `may` is what peer.yaml says: it also holds the rights of the remote control.
  person: { name: 'string', may: '[string]', paired: 'boolean', console: 'boolean', media: '[string]' },
  journal: { lines: '[noted]' },
  noted: { at: 'number', who: 'string', hub: 'string?', what: 'string', instance: 'string?' },
};

// Which shape each address answers with. The others give what they give today: `/instances/<name>/state.json` is what
// `viewOf` of src/interfaces/console/dashboard.mjs builds, a conversation is what `told` of src/interfaces/api.mjs builds, with `by`.
export const ANSWERS = {
  'GET /projects.json': 'projects', 'POST /projects': 'home', 'GET /projects/:project': 'kept', 'POST /projects/:project/link': 'home', 'POST /projects/:project/tasks': 'item', 'GET /projects/:project/:item': 'one', 'POST /projects/:project/:item/:verb': 'done',
  'GET /me': 'me', 'GET /who': 'proof', 'POST /signin': 'signin', 'GET /fleet.json': 'fleet', 'GET /sessions.json': 'sessions', 'POST /sessions': 'placed', 'GET /repos.json': 'repos',
  'GET /instances/:name/doctor.json': 'doctor', 'GET /instances/:name/machine': 'thing', 'GET /instances/:name/machine/state': 'sonde', 'POST /instances/:name/machine/plan': 'answered', 'POST /instances/:name/machine/change': 'answered', 'POST /instances/:name/terminal': 'terminal', 'GET /instances/:name/terminal/:id': 'screen', 'POST /instances/:name/terminal/:id': 'done', 'POST /instances/:name/terminal/:id/end': 'done', 'GET /instances/:name/graphs/:project': 'map', 'GET /instances/:name/standing/:project': 'standing', 'GET /instances/:name/graphs/:project/:number': 'way', 'GET /instances/:name/mind/:project/:number': 'mind', 'GET /instances/:name/memory/:project': 'memory', 'POST /instances/:name/forget/:project/:n': 'done', 'GET /instances/:name/models.json': 'models', 'GET /instances/:name/team.json': 'team', 'GET /links.json': 'links', 'GET /papers.json': 'papers', 'POST /papers/:project': 'paper', 'GET /papers/:project/:id': 'paper', 'POST /papers/:project/:id': 'paper', 'GET /papers/:project/:id/versions': 'versions', 'GET /papers/:project/:id/file': 'file', 'POST /files/:project': 'sent', 'POST /asks/:project': 'asked', 'GET /asks/:project/:id': 'asked', 'GET /files/:project/:id': 'either', 'GET /files/:project/:id/file': 'file', 'GET /files/:project/:id/words': 'words', 'POST /links/in': 'invited', 'GET /people.json': 'people', 'GET /journal.json': 'journal',
};

// → what is wrong with this value, one line for each fault; an empty list when it fits.
export const fits = (shape, value, at = typeof shape === 'string' ? shape : 'value') => {
  if (typeof shape === 'function') return shape(value).map((c) => `${at}: ${c}`);
  if (typeof shape === 'string') {
    if (shape.endsWith('?')) return value === null ? [] : fits(shape.slice(0, -1), value, at);
    if (shape.startsWith('[')) return Array.isArray(value) ? value.flatMap((v, i) => fits(shape.slice(1, -1), v, `${at}[${i}]`)) : [`${at}: expected a list`];
    if (shape.includes('|')) return shape.split('|').includes(value) ? [] : [`${at}: expected one of ${shape}, got ${JSON.stringify(value)}`];
    if (Object.hasOwn(KINDS, shape)) return KINDS[shape](value) ? [] : [`${at}: expected ${shape === 'object' ? 'an object' : `a ${shape}`}, got ${JSON.stringify(value)}`];
    return Object.hasOwn(SHAPES, shape) ? fits(SHAPES[shape], value, at) : [`${at}: no shape is named "${shape}"`];
  }
  if (!KINDS.object(value)) return [`${at}: expected an object`];
  return [
    ...Object.entries(shape).flatMap(([k, s]) => (Object.hasOwn(value, k) ? fits(s, value[k], `${at}.${k}`) : [`${at}.${k}: absent`])),
    ...Object.keys(value).filter((k) => !Object.hasOwn(shape, k)).map((k) => `${at}.${k}: no shape names it`),
  ];
};
