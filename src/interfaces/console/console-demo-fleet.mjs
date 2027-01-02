// THE INVENTED FLEET'S BEGINNING: machines, projects, sessions, links, people and a journal that show every state.
//
// Nobody and nothing here is real. src/interfaces/console/console-demo.mjs makes it move.

import { MACHINE_DEFAULTS } from '../../config.mjs';
import { LINKS, memories, PRICES, QUESTION, WORDS } from './console-demo-mind.mjs';
import { planText } from '../../pieces.mjs';
import { sequence } from '../../rules.mjs';

const S = 1000; const M = 60 * S; const H = 60 * M; const D = 24 * H;
const all = ['read', 'talk', 'control', 'admin', 'machine', 'terminal'];
export const PEOPLE = [
  { name: 'ana', may: all, paired: true, console: true, media: ['whatsapp'] },
  { name: 'leo', may: ['talk'], paired: true, console: true, media: [] },
  { name: 'noor', may: ['read', 'approve'], paired: false, console: false, media: ['sms'] },
];
export const ROLES = {
  owner: { as: { owner: true }, from: 'here', may: all, code: false },
  tunnel: { as: { owner: true }, from: 'tunnel', may: all, code: true },
  admin: { as: { person: 'ana' }, from: 'tunnel', may: all, code: true },
  user: { as: { person: 'leo' }, from: 'tunnel', may: ['talk'], code: true },
};

const EXPORT = `## Context
The cart lives in \`src/cart/store.ts\` and has no way out: people copy it by hand into an e-mail.

## Done when
- [ ] a button "Export" in the cart downloads a CSV with one line for each item
- [ ] the file holds the name, the quantity, the price and the total, in the currency of the cart
- [ ] an empty cart shows no button

## Assumptions
- CSV rather than PDF, since it opens everywhere. The alternative is a PDF made on the server.

## Left out
- Sending the file by e-mail: it would be a second request.`;

// The events of a conversation, by how long ago each was. `read` says which message an answer read.
const told = (at) => { const events = []; const put = (ago, e) => { events.push({ ...e, at: new Date(at - ago).toISOString() }); return api; }; let last = -1;
  const api = { events, said: (ago, text, person, given) => { last = events.length; return put(ago, { type: 'said', text, ...(given ? { given } : {}), ...(person ? { person } : {}) }); }, asked: (ago, ...questions) => put(ago, { type: 'asked', questions: questions.map(([question, ...options]) => ({ question, options })), read: last + 1 }), proposed: (ago, revision, title, body, goal) => put(ago, { type: 'proposed', revision, title, body, ...(goal ? { goal } : {}), read: last + 1 }), looked: (ago, answers, pieces) => put(ago, { type: 'looked', answers, pieces, course: { state: 'forward' } }), accepted: (ago, revision, alone) => put(ago, { type: 'accepted', revision, ...(alone ? { alone } : {}) }), failed: (ago, text) => put(ago, { type: 'failed', text, read: last + 1 }), cancelled: (ago) => put(ago, { type: 'cancelled' }) };
  return api; };
const plain = (title) => `## Done when\n- [ ] ${title.toLowerCase()}, shown by a test that failed before\n- [ ] nothing else changes`;

const CUT = {
  title: 'People take their data away and close their account', body: '## Done when\n- [ ] everything about a person can be downloaded\n- [ ] a person closes their own account\n- [ ] they are told by mail when it is done',
  pieces: [{ title: 'One list of what is kept about a person', kind: 'base', needs: [], serves: [1, 2], stage: 'closed' }, { title: 'A person downloads their data', kind: 'new', needs: [1], serves: [1], stage: 'closed' }, { title: 'A person closes their account', kind: 'new', needs: [1], serves: [2, 3], stage: 'closed' }],
  later: { title: 'The mail that says it is done is sent', kind: 'fix', needs: [], serves: [3] },
};

// What was made of an invented film and of an invented track: enough for their graphs to be the real ones.
const scene = (n) => ({ seconds: 5, image: `scene ${n}`, motion: 'slow', characters: n % 2 ? ['Maud'] : [], ...(n < 5 ? { dialogue: [{ speaker: 'Maud', line: 'It is addressed to me.' }] } : {}), ...(n % 2 ? { sound: 'waves' } : {}) });
const step = (ready, times, seconds, more = {}) => ({ ready, times, refused: 0, seconds, again: 0, sent: {}, ...more });
const FILM = { facts: { fromPicture: true, withImage: true, listens: true, separates: true }, plan: { kind: 'film', shots: [1, 2, 3, 4, 5, 6].map(scene), characters: [{ name: 'Maud', look: 'sixty, a yellow raincoat' }], music: { brief: 'a low cello' }, judge: true, limits: { tries: 3, each: { shots: 5 } } },
  steps: { voices: step(4, 5, 96, { refused: 1, again: 19, sent: { listen: 1 }, over: true }), listen: { times: 5, refused: 1, seconds: 31, again: 6 }, sounds: step(3, 3, 74, { over: true }), music: step(1, 1, 118, { over: true }), cast: step(1, 1, 22, { over: true }), pictures: step(6, 8, 171, { refused: 2, again: 43, sent: { pictures: 2 }, over: true }), shots: step(3, 6, 4260, { refused: 3, again: 2130, sent: { look: 2 } }), look: { times: 5, refused: 2, seconds: 140, again: 56 } } };
const TRACK = { facts: { listens: true, separates: true }, plan: { kind: 'music', lyrics: '', seeds: [1, 2, 3, 4], limits: { tries: 3 } }, steps: { takes: step(4, 5, 1310, { refused: 1, again: 262, sent: { takes: 1 }, over: true }), master: step(1, 1, 12, { over: true }), stems: step(1, 1, 64, { over: true }) } };

export const beginning = (at) => {
  // Nobody's hub at the instance's own page; "ana@atlas" came through that hub, "@atlas" is its owner.
  const by = (who, instance) => { const [person, hub = instance === 'desk' ? null : 'desk'] = (who ?? '').split('@'); return person ? { person, hub } : { owner: true, hub }; };
  const session = (instance, project, id, who, ago, talk, more = {}) => { const events = [{ type: 'opened', key: 'demo', ...(more.kind ? { kind: more.kind } : {}), ...(more.of ? { of: more.of } : {}), at: new Date(at - ago).toISOString() }]; const t = told(at); talk(t); return { instance, project, id, kind: 'software', by: who === null ? null : by(who, instance), opened: at - ago, issue: null, task: null, production: null, slow: true, ...more, events: [...events, ...t.events.map((e) => (e.read === undefined ? e : { ...e, read: e.read + 1 }))] }; };
  const done = (title, who, ago, loops) => (t) => t.said(ago, `${title}${loops?.said ? `. ${loops.said}` : ''}`, who, loops?.given).proposed(ago - 8 * M, 1, title, `${plain(title)}${loops?.line ? `\n\n${loops.line}` : ''}`).accepted(ago - 15 * M, 1);
  const task = (stage, more = {}) => ({ stage, url: null, stopped: null, ...more });
  // A large request, cut into pieces that wait for each other (docs/efforts/sama.md).
  const cut = CUT.pieces.map((p, i) => ({ ...p, n: i + 1, body: plain(p.title) }));
  const large = [
    session('tower', 'api', 'r10', 'ana', 30 * H, (t) => t.said(30 * H, `${CUT.title}: they must be able to do it all without writing to us`, 'ana').proposed(29 * H, 1, CUT.title, `${planText(CUT.body, cut)}\n\nEffort: sama`, { body: CUT.body, pieces: cut }).accepted(29 * H - M, 1, true).looked(3 * H, [{ criterion: 1, reached: true, where: ['src/export.mjs'] }, { criterion: 2, reached: true, where: ['src/accounts.mjs'] }, { criterion: 3, reached: false, missing: 'the mail is written, and nothing sends it' }], [{ title: 'The mail is sent' }]), { effort: 'sama', task: task('goal') }),
    ...[...cut, { ...CUT.later, look: 1, n: 1, body: plain(CUT.later.title) }].map((p, i) => session('tower', 'api', `r${11 + i}`, 'ana', 28 * H - i * M, (t) => t.said(28 * H - i * M, `One piece of r10: ${p.title}`, 'ana').proposed(28 * H - i * M, 1, p.title, p.body).accepted(28 * H - i * M, 1), { of: { goal: 'r10', look: p.look ?? 0, n: p.n, kind: p.kind, needs: p.needs.map((n) => `r${10 + n}`), serves: p.serves }, task: p.stage ? task(p.stage, { url: `https://github.com/acme/api/pull/${90 + i}` }) : null })),
  ];
  return {
    at,
    instances: [
      { name: 'desk', os: 'macos', role: 'writer', write: true, opens: { machine: true, terminal: true }, machine: { tier: 48, memory: 48, sandbox: 'sandbox-exec' }, on: true, paused: false, held: [], link: null, move: { stage: 'code', since: at - 11 * M, every: 90 * S },
        projects: [{ name: 'shop', repo: 'acme/shop', enabled: true, parts: ['web', 'server'] }, { name: 'handbook', repo: 'acme/handbook', enabled: true, parts: [] }, { name: 'market-stall', repo: 'here/market-stall', enabled: true, parts: [] }], kinds: ['software'] },
      { name: 'tower', os: 'linux', role: 'writer', write: true, opens: { machine: true, terminal: true }, machine: { tier: 128, memory: 128, sandbox: 'bubblewrap' }, on: true, paused: false, held: [], link: { state: 'ok', seen: at, ms: 38, error: null, may: ['read', 'talk', 'control', 'machine', 'terminal'] },
        projects: [{ name: 'storefront', repo: 'acme/shop', enabled: true, parts: ['web', 'server'] }, { name: 'api', repo: 'acme/api', enabled: true, parts: [] }], kinds: ['software', 'film', 'music'] },
      { name: 'studio', os: 'macos', role: 'writer', write: true, machine: { tier: 96, memory: 96, sandbox: 'sandbox-exec' }, on: true, paused: 'a new disk goes in tonight', pausedBy: 'its owner', held: [{ text: '9 GB free on the disk, 20 are needed', remedy: 'free some disk space, or lower limits.free_disk_gb', since: at - 3 * H }], link: { state: 'ok', seen: at, ms: 112, error: null, may: ['read', 'talk', 'control', 'machine'] },
        projects: [{ name: 'lighthouse', repo: 'acme/lighthouse', enabled: true, parts: [] }], kinds: ['software', 'film', 'music'] },
      { name: 'cabin', os: 'linux', role: 'writer', write: true, machine: { tier: 24, memory: 32, sandbox: 'bubblewrap' }, on: true, paused: false, held: [], link: { state: 'ok', seen: at, ms: 64, error: null, may: ['talk'] },
        projects: [{ name: 'handbook', repo: 'acme/handbook', enabled: true, parts: [] }], kinds: ['software'] },
      { name: 'loft', os: null, role: null, write: false, machine: null, link: { state: 'unreachable', seen: at - 47 * M, ms: null, error: 'connection refused at 127.0.0.1:8015', may: ['read'] }, projects: [], kinds: [] },
      { name: 'van', os: null, role: null, write: false, machine: null, link: { state: 'clock', seen: at - 2 * D, ms: null, error: 'its clock is 6 minutes behind this one', may: ['read', 'talk'] }, projects: [], kinds: [] },
      { name: 'attic', os: null, role: null, write: false, machine: null, link: { state: 'none', seen: null, ms: null, error: null, may: [] }, projects: [], kinds: [] },
    ],
    sessions: [
      session('desk', 'shop', 'r7', 'leo', 26 * M, (t) => t.said(26 * M, 'Tell people when something in their cart is sold out', 'leo', [{ id: 'f1', name: 'What we say about stock.docx', format: 'docx' }]).asked(4 * M, ['When should people learn that an item is sold out?', 'As soon as they open the cart', 'Only at the payment', 'By e-mail, at once'], ['What happens to the item?', 'It stays, greyed out', 'It leaves the cart, with a word about it'], ['Which stock counts: the shop’s own, or the warehouse’s?'])),
      session('tower', 'storefront', 'r4', 'leo', 95 * M, (t) => t.said(95 * M, 'People want to keep their cart, or send it to someone. Can we have an export?', 'leo').asked(88 * M, ['Which file do they expect?', 'CSV', 'PDF']).said(71 * M, 'CSV', 'leo').proposed(60 * M, 1, 'The cart can be exported', '## Done when\n- [ ] a CSV of the cart can be downloaded').said(41 * M, 'No button when the cart is empty please', 'leo').proposed(9 * M, 2, 'People can export their cart as a file', EXPORT)),
      session('tower', 'api', 'r9', 'ana', 3 * M, (t) => t.said(3 * M, 'The search endpoint is slow when the words are long', 'ana')),
      session('desk', 'handbook', 'r3', undefined, 5 * H, (t) => t.said(5 * H, 'make the thing better').failed(4.8 * H, 'the model did not find what to change in this repository.')),
      session('desk', 'shop', 'r5', 'leo', 3 * H, done('Prices show the currency of the reader', 'leo', 3 * H, { said: 'At most 8 reviews of the integration', line: 'Loops: merge 8' }), { task: task('moving'), shape: { limits: { merge: 8 }, why: { merge: 'words' } }, route: PRICES.route, log: PRICES.log(at) }),
      session('desk', 'shop', 'r6', 'ana', 2 * H, done('The empty cart says what to do next', 'ana', 2 * H, { given: [{ id: 'd1', name: 'Offer for the new shop', format: 'document', revision: 2 }, { id: 'f2', name: 'empty-cart.png', format: 'png' }] })),
      session('tower', 'storefront', 'r2', 'leo', 9 * H, done('The product page keeps its place when one goes back', 'leo', 9 * H), { task: task('open', { url: 'https://github.com/acme/shop/pull/214' }), issue: 198 }),
      session('desk', 'handbook', 'r2', 'ana', 26 * H, done('Broken links are found before each release', 'ana', 26 * H), { task: task('review', { stopped: 'the reviewer refused three times: the new check also reads the archive, which is out of its zone', further: true }), log: LINKS(at) }),
      session('desk', 'handbook', 'r5', 'ana', 4 * H, done('A word that we never use is refused before it is published', 'ana', 4 * H), { task: task('test', { stopped: `it asks you: ${QUESTION.words}` }), log: WORDS(at), waits: QUESTION }),
      session('studio', 'lighthouse', 'r1', 'ana', 2 * D, done('A lighthouse keeper finds a letter', 'ana', 2 * D), { kind: 'film', made: FILM, production: { step: 'studio', stopped: null } }),
      session('studio', 'lighthouse', 'r2', undefined, 3 * D, done('Slow piano and rain, two minutes', undefined, 3 * D), { kind: 'music', made: TRACK, production: { step: 'finished', stopped: null } }),
      session('tower', 'api', 'r7', 'leo', 4 * D, done('Every error answers with the same shape', 'leo', 4 * D), { task: task('closed', { url: 'https://github.com/acme/api/pull/88' }) }),
      session('tower', 'api', 'r5', null, 6 * D, done('Old tokens stop working after a month', undefined, 6 * D), { task: task('closed', { url: 'https://github.com/acme/api/pull/81' }) }),
      session('desk', 'shop', 'r8', 'mia@atlas', 50 * M, (t) => t.said(50 * M, 'Gift cards should work at the payment too', 'mia').asked(44 * M, ['Can one order use several cards?', 'Yes', 'One at most']).said(12 * M, 'One at most', 'mia').proposed(6 * M, 1, 'A gift card pays for an order', plain('A gift card pays for an order'))),
      session('cabin', 'handbook', 'r1', 'ana', 20 * M, (t) => t.said(20 * M, 'List the words we never use', 'ana').asked(18 * M, ['Where is the list kept?'])),
      session('desk', 'handbook', 'r4', '@atlas', 7 * H, (t) => t.said(7 * H, 'Say how a hub is invited').asked(6.9 * H, ['Who reads it?', 'Administrators', 'Everybody'])),
      session('desk', 'shop', 'r4', 'ana', 5 * D + H, done('A price list that the people who sell can send', 'ana', 5 * D + H, { given: [{ id: 'f3', name: 'prices-spring.csv', format: 'csv' }] }), { task: task('closed', { url: 'https://github.com/acme/shop/pull/207' }) }),
      session('desk', 'shop', 'r1', 'leo', 8 * D, (t) => t.said(8 * D, 'A dark theme for the shop', 'leo').cancelled(8 * D - H)),
      ...large,
    ],
    // What each repository would show of its phases, and what a session proposed for one of them.
    standing: {
      shop: {
        kinds: ['web', 'node-server'],
        files: { 'docs/product.md': '', 'docs/roadmap.md': '', 'docs/architecture.md': '', 'design/cart.html': '', 'README.md': '```sh\nnpm install && npm start\n```', 'package-lock.json': '', 'eslint.config.js': '', 'test/cart.test.mjs': '', 'playwright.config.mjs': '', '.github/workflows/ci.yml': 'run: npm test', 'CHANGELOG.md': '', LICENSE: '', Dockerfile: '', 'docs/guide.md': '' },
        lead: {
          state: 'People buy, and the main path is tested on screen. What holds the shop back is what happens after a delivery: nobody is told when a payment fails, and going back to the version before was never tried.',
          next: [
            { title: 'A payment that fails is known within a minute', text: 'Count the payments that fail, and tell the person on duty when three fail in five minutes. For the team that looks after the shop. src/pay.mjs:40 swallows the answer of the bank today. Done when a test makes three fail and the alert is seen. Leaves out a page of figures.', why: 'Two customers wrote before anybody noticed, last week.', phase: 'operate', kind: 'software', taken: null },
            { title: 'Anyone on duty can go back to the version before', text: 'Write docs/runbook.md with the commands that deploy, go back and restore the database, each one played once. For whoever is on duty, at night, without having written the code. Done when somebody else has followed it.', why: 'The only person who knows how is on leave in January.', phase: 'operate', kind: 'software', taken: null },
            { title: 'A thirty-second film shows how to pay in several times', text: 'A film of thirty seconds for the page of the cart: choose, pay a third, see the next dates. In the colours of the shop, without a voice, with subtitles.', why: 'It is the first question that customers ask.', phase: 'release', kind: 'film', taken: 'r9' },
          ],
        },
      },
      other: { kinds: ['node-cli'], files: { 'README.md': '```sh\nnpm install\n```', 'package-lock.json': '', 'test/a.test.mjs': '', '.github/workflows/ci.yml': 'run: npm test' } },
    },
    // The open issues, and what holds what among them.
    memory: memories(at),
    map: { desk: { shop: [
      { number: 220, title: 'Prices are kept in one place', body: '' }, { number: 221, title: 'A price can have an end date', body: 'Depends on: #220' }, { number: 224, title: 'A sale starts by itself at midnight', body: 'Depends on: #221' },
      { number: 222, title: 'The invoice shows the price of the day', body: 'Depends on: #220' }, { number: 217, title: 'The search forgives one wrong letter', body: '' },
      { number: 230, title: 'Pay in several times', body: 'Depends on: #231' }, { number: 231, title: 'Choose the bank of the payment', body: 'Depends on: #230' },
    ] } },
    // Tasks that come from issues, beside the sessions.
    issues: {
      desk: { shop: [{ number: 212, stage: 'closed', branch: 'peer/212-search-accents', url: 'https://github.com/acme/shop/pull/213' }] },
      tower: { api: [{ number: 91, stage: 'open', branch: 'peer/91-rate-limit', url: 'https://github.com/acme/api/pull/92' }, { number: 90, stage: 'open', branch: 'peer/90-openapi', url: 'https://github.com/acme/api/pull/93', merging: { waits: 'the CI' } }] },
    },
    links: {
      out: [['tower', 41 * D, 'tower.example.net', 'b7f2-09ce', ['read', 'talk', 'control', 'machine', 'terminal'], ['all']], ['studio', 40 * D, null, '51d0-e3a8', ['read', 'talk', 'control', 'machine'], ['all']], ['cabin', 20 * D, null, '77c2-1f0b', ['talk'], ['acme/handbook']], ['loft', 12 * D, null, 'c94e-7716', ['read'], ['acme/api']], ['van', 5 * D, null, '20ab-f58d', ['read', 'talk'], ['acme/shop']]]
        .map(([name, ago, host, fingerprint, may, projects], i) => ({ name, may, projects, since: at - ago, seen: null, state: 'ok', address: host ? `https://${host}` : `http://127.0.0.1:${8013 + i}`, fingerprint, expires: null })),
      in: [
        { name: 'atlas', may: ['read', 'talk', 'control'], projects: ['all'], since: at - 18 * D, seen: at - 6 * M, state: null, address: null, fingerprint: '8e31-4bd2', expires: null },
        { name: 'annex', may: ['read', 'control'], projects: ['acme/handbook'], since: at - 9 * D, seen: at - 2 * H, state: null, address: null, fingerprint: '30fa-c66e', expires: null },
        { name: 'kiosk', may: ['read', 'talk'], projects: ['acme/handbook'], since: at - 3 * M, seen: null, state: null, address: null, fingerprint: null, expires: at + 12 * M },
      ],
    },
    journal: [[3 * M, 'owner', null, 'invited kiosk', 'desk'], [3 * M, 'ana', null, 'opened r9 in acme/api', 'tower'], [9 * M, 'leo', null, 'answered r4 in acme/shop', 'tower'], [50 * M, 'mia', 'atlas', 'opened r8 in acme/shop', 'desk'], [2 * H, 'ana', null, 'accepted r6 in acme/shop', 'desk'], [3 * H, 'owner', null, 'paused', 'studio'], [3 * H, 'leo', null, 'accepted r5 in acme/shop', 'desk'], [7 * H, 'owner', 'atlas', 'opened r4 in acme/handbook', 'desk'], [26 * H, 'ana', null, 'retried r2 in acme/handbook', 'desk'], [5 * D, 'owner', null, 'followed van', 'desk'], [8 * D, 'leo', null, 'gave up r1 in acme/shop', 'desk']]
      .map(([ago, who, hub, what, instance]) => ({ at: at - ago, who, hub, what, instance })),
    stages: sequence(MACHINE_DEFAULTS.flow),
  };
};
