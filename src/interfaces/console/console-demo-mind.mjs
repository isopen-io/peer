// THE INVENTED MIND: what it decided in each work of the made-up fleet, what it remembers, the models behind it and its neighbours.
//
// A work has a journal like a real one, and its graph, its way and its decisions are read from it by the code that reads a real one.

const S = 1000; const M = 60 * S; const H = 60 * M; const D = 24 * H;
const MODEL = 'vendor/large-model'; const SMALL = 'vendor/small-model';

// Said after a step that went as foreseen, in a work that has no story of its own.
const WHY = {
  ready: 'The request says what is wanted and how it is proven: it can be planned.', plan: 'The plan names the files, and a test for each criterion: they can be written.', test: 'The test fails, and for the reason that the request gives: the code can be written.',
  code: 'The tests pass, and only the files of the plan have moved: others can read it.', hidden: 'The checks that the code never saw pass too.', review: 'The review found nothing that the request does not already say.', merge: 'It joins what the others delivered, and the whole suite is green.', acceptance: 'What was asked for can be seen on the screen.',
};
const done = (step, to, by = 'next', more = {}) => ({ type: 'step-done', facts: { step, to, by, seconds: 240 + 60 * step.length, ...(by === 'back' && { refused: true }), ...more } });
const chose = (after, act, to, why, more = {}) => ({ type: 'decided', facts: { after, act, why, to, steps: null, refused: [], seen: [], reflex: null, model: 'cloud', tokens: { in: 8200 + 310 * after.length, out: 90 + 9 * after.length }, seconds: 4 + (after.length % 5), ...more } });
const said = (by, words, more = {}) => ({ type: 'said', facts: { by, words, ...more } });
const timed = (at, all) => all.map(([ago, e]) => ({ at: new Date(at - ago).toISOString(), ...e }));

// A work that was asked for in the words of a user, and led by more than the usual steps.
export const PRICES = {
  route: { why: 'Prices are written in four places.', steps: [{ step: 'one-price', does: 'make', what: 'Write every price through one function of src/price, and nothing else: what people see stays the same.' }, ...['test', 'code', 'hidden', 'review'].map((step) => ({ step }))] },
  log: (at) => timed(at, [
    [58 * M, done('ready', 'plan')], [47 * M, done('plan', 'test')],
    [46 * M, chose('plan', 'steps', 'one-price', 'Prices are written in four places. Put in one first, they change once, and the tests say where.', { steps: ['one-price', 'test', 'code', 'hidden', 'review'], seen: ['read src/price/format.ts', 'find toFixed(2)', 'try npm test -- src/price'], refused: [{ act: 'steps', why: 'what "code" makes would be judged by nobody: keep "review"', law: 1 }], seconds: 11, tokens: { in: 21_400, out: 410 } })],
    [33 * M, done('one-price', 'test', 'next', { kind: 'make' })], [32 * M, chose('one-price', 'give', 'test', 'The tests need nothing of this machine, and tower is free: it writes them while the model here stays loaded.', { seen: ['report one-price'], seconds: 6 })],
    [31 * M, said('mind', 'An old order keeps the rate of its day, so that an invoice never changes. Tell me if you want it otherwise.')],
    [25 * M, said('person', 'Good. And the yen has no decimals.')], [13 * M, done('test', 'code')],
    [12 * M, chose('test', 'next', 'code', 'The tests of tower fail for the right reason, and one of them writes the yen without decimals, as you asked.', { seen: ['change test/price.test.ts', 'try npm test -- test/price.test.ts'], seconds: 8 })],
  ]),
};
// One that a judge refused three times: what it tried each time.
export const LINKS = (at) => timed(at, [
  [25.6 * H, done('ready', 'plan')], [25.4 * H, done('plan', 'test')], [25.4 * H, chose('plan', 'next', 'test', WHY.plan, { seen: ['report plan'] })], [25 * H, done('test', 'code')], [25 * H, chose('test', 'next', 'code', null, { reflex: 'the model did not answer within two minutes', model: null, tokens: { in: 0, out: 0 }, seconds: 120 })],
  [24.4 * H, done('code', 'hidden')], [24.4 * H, chose('code', 'next', 'hidden', WHY.code)], [24.2 * H, done('hidden', 'review')], [24.2 * H, chose('hidden', 'next', 'review', WHY.hidden)], [24 * H, done('review', 'code', 'back')],
  [24 * H, chose('review', 'next', 'code', 'The finding is right, and small: the check also reads the archive, which is out of its zone.', { seen: ['report review', 'read tools/links.mjs'] })], [23.5 * H, done('code', 'hidden')], [23.5 * H, chose('code', 'next', 'hidden', WHY.code)], [23.3 * H, done('hidden', 'review')], [23.3 * H, chose('hidden', 'next', 'review', WHY.hidden)], [23 * H, done('review', 'code', 'back')],
  [23 * H, chose('review', 'back', 'plan', 'The same finding twice: the mistake is in the plan, which asks for every folder. Another try of the code would change nothing.', { seen: ['report plan', 'report review', 'find archive/'], refused: [{ act: 'next', why: 'a judge refused, and its word stands: go back, or to another step that makes', law: 3 }], seconds: 14, tokens: { in: 30_200, out: 530 } })],
  [22.6 * H, done('plan', 'test')], [22.6 * H, chose('plan', 'next', 'test', WHY.plan)], [22.3 * H, done('test', 'code')], [22.3 * H, chose('test', 'next', 'code', WHY.test)], [21.8 * H, done('code', 'hidden')], [21.8 * H, chose('code', 'next', 'hidden', WHY.code)], [21.6 * H, done('hidden', 'review')], [21.6 * H, chose('hidden', 'next', 'review', WHY.hidden)], [21.4 * H, { type: 'step-stopped', facts: { step: 'review', seconds: 300 } }],
]);
// One that waits for an answer.
export const QUESTION = { words: 'Two lists of words exist, and they disagree on 14 of them. Which one counts?', options: ['The one of the style guide', 'The one of the translators', 'Both: a word of either is refused'] };
export const WORDS = (at) => timed(at, [
  [3.4 * H, done('ready', 'plan')], [3.2 * H, done('plan', 'test')], [3.2 * H, chose('plan', 'ask', null, 'The repository holds both, and neither says which is the last. A test written on the wrong one would prove nothing.', { seen: ['find words we never use', 'read docs/style.md', 'read i18n/banned.txt', 'look_up which list of a style guide prevails'], seconds: 17, tokens: { in: 19_800, out: 360 } })], [3.2 * H, said('mind', QUESTION.words, { asks: true, options: QUESTION.options })],
]);

// From where a journal stops to where the work stands now, as the flow foresaw it. `each`: how long a step takes.
export const goneOn = (log, stages, stage, { since, each, model = 'cloud' }) => {
  const from = log.length === 0 ? 0 : stages.indexOf(log.findLast((e) => e.facts.to)?.facts.to ?? stages[0]); const until = ['open', 'closed'].includes(stage) ? stages.length : stages.indexOf(stage); if (from < 0 || until <= from) return log;
  return [...log, ...stages.slice(from, until).flatMap((step, n) => { const to = stages[from + n + 1] ?? 'open'; const at = new Date(since - (until - from - n - 1) * each).toISOString(); return [{ at, ...done(step, to) }, ...(step === 'ready' ? [] : [{ at, ...chose(step, 'next', to, WHY[step] ?? 'What it had to make is there.', { model, seen: [`report ${step}`] }) }])]; })];
};
// The answer of a mind to what it was told: it heard, and what it does of it.
export const heard = (words) => said('mind', `Heard: "${words.replace(/\s+/g, ' ').slice(0, 160)}". I keep to it in the steps that come.`);

// --- what is remembered -------------------------------------------------------------------------------
export const memories = (at) => {
  const facts = (...all) => all.map(([fact, from, ago, used = null, outside = false], i) => ({ n: i + 1, fact, from, at: at - ago, used: used === null ? null : at - used, outside }));
  return {
    shop: facts(['Prices are kept in cents: a price with a comma in the database is a mistake.', 'src/price/store.ts', 9 * D, 46 * M], ['The tests of the payment need the variable BANK=fake, or they wait for a minute each.', 'npm test -- test/pay', 8 * D, 2 * D], ['A bank answers a payment that it refuses with 200, and says so in the body.', 'https://bank.example.com/errors', 5 * D, null, true], ['People who sell read the price list on a phone: a table of more than four columns is refused at the review.', 'the review of r4', 5 * D, 5 * D]),
    handbook: facts(['The folder archive/ is never corrected: it says what was true then.', 'docs/readme.md', 6 * D, 23 * H]),
  };
};

// --- the models -----------------------------------------------------------------------------------------
const LOCAL = { name: 'default', kind: 'text', model: 'vendor/open-model-30b', place: 'here', at: null, away: false, price: null }; const PICTURES = { name: 'pictures', kind: 'image', model: 'vendor/picture-model', place: 'here', at: null, away: false, price: null };
const CLOUD = { name: 'cloud', kind: 'text', model: MODEL, place: 'provider', at: 'acme-cloud', away: true, price: { in: 3, out: 15 } }; const QUICK = { name: 'quick', kind: 'text', model: SMALL, place: 'provider', at: 'nimbus', away: true, price: { in: 0.2, out: 0.8 } };
const role = (name, models, steps = []) => ({ role: name, steps, models }); const count = (answers, read, out, money) => ({ answers, in: read, out, money, guessed: false });
const use = (project, leads, roles, more = {}) => ({ project, part: null, leads, refused: false, trouble: null, roles, ...more });
const MADE = ['plan', 'test', 'code']; const JUDGED = ['hidden', 'review', 'acceptance'];
// The desk decides with a model of a provider, and writes on the spot. The others work with their own alone.
export const modelsFor = (i, { at, desk, named }) => {
  if (!desk) return { at, whole: true, uses: i.projects.map((p) => use(p.name, true, [role('mind', ['default']), role('make', ['default'], MADE), role('judge', ['default'], JUDGED), role('ask', ['default'])])), models: [{ ...LOCAL }], keys: [], spent: { currency: 'USD', today: count(0, 0, 0, 0), roles: [], day: null, work: null, full: false, works: [] } };
  const usual = (mind, judge) => [role('mind', mind), role('make', ['default'], MADE), role('judge', [judge], JUDGED), role('ask', ['default']), role('diagram', ['default']), role('image', ['pictures'])];
  return {
    at, whole: true, models: [LOCAL, CLOUD, QUICK, PICTURES].map((m) => ({ ...m })),
    uses: i.projects.map((p) => (p.name === 'shop' ? use(p.name, true, usual(['cloud', 'default'], 'quick')) : use(p.name, true, usual(['default'], 'default'), { refused: p.name === 'market-stall' }))),
    keys: [{ provider: 'acme-cloud', here: true, needed: true, used: true, where: 'kept by Peer, in a file that only the owner of the machine can read', run: null }, { provider: 'nimbus', here: false, needed: true, used: true, where: 'missing', run: 'peer keys add nimbus' }],
    spent: {
      currency: 'USD', day: 5, work: 2, full: false, today: count(61, 812_400, 21_300, 1.84), roles: [{ role: 'mind', ...count(38, 604_000, 9100, 1.32) }, { role: 'judge', ...count(23, 208_400, 12_200, 0.52) }],
      works: [['shop', 'r5', 20 * S, count(9, 142_600, 3900, 0.49)], ['handbook', 'r2', 21.4 * H, count(31, 388_000, 11_800, 1.34)], ['shop', 'r4', 5 * D, count(44, 690_000, 19_400, 1.97)]].map(([project, number, ago, c]) => ({ project, number, name: number, title: named(project, number), last: at - ago, ...c })),
    },
  };
};

// --- the neighbours --------------------------------------------------------------------------------------
const mate = (name, circle, state, more = {}) => ({ name, circle, may: ['work', 'consult'], give: true, projects: ['all'], state, ahead: 0, os: null, memory: null, models: [], trouble: null, ...more });
export const teamFor = (i, { at, desk }) => {
  const own = { at, whole: true, name: i.name, take: true, paused: Boolean(i.paused), mates: [], given: [], taken: [], asked: [] }; if (!desk) return { ...own, mates: [mate('desk', 'fleet', 'free', { os: 'macos', memory: 48, models: [{ name: 'vendor/open-model-30b', away: false }] })] };
  const gave = (n, number, title, to, state, ago, more = {}) => ({ id: `o-${String(n).repeat(16)}`, project: 'shop', number, name: number, title, to, state, at: at - ago, heard: at - ago + 4 * M, news: null, why: null, asks: [], ...more });
  return {
    ...own,
    mates: [
      mate('tower', 'fleet', 'busy', { ahead: 1, os: 'linux', memory: 128, models: [{ name: 'vendor/open-model-120b', away: false }] }), mate('bench', 'here', 'free', { os: 'macos', memory: 48, projects: ['acme/shop'], models: [{ name: 'vendor/open-model-30b', away: false }] }),
      mate('van', 'fleet', 'away', { trouble: 'its clock is 6 minutes behind this one' }), mate('lexicon', 'outside', 'there', { may: ['consult'], give: false, projects: [] }),
    ],
    given: [
      gave(1, 'r5', 'The tests of a price in the currency of the reader', 'tower', 'accepted', 32 * M), gave(2, '212', 'The search finds a word without its accents', 'bench', 'refused', 2 * D, { why: 'two files outside what was given have changed' }),
      gave(3, 'r6', 'The words of the empty cart, in the four languages', 'tower', 'asks', 20 * M, { asks: [{ number: 1, words: 'May I change the keys of the translations, or only their words?', run: `peer team answer o-${'3'.repeat(16)} 1 "<your answer>"` }] }),
    ],
    taken: [{ id: `t-${'4'.repeat(16)}`, project: 'handbook', number: 'r3', title: 'The page that says how a payment is refunded', by: 'tower', state: 'delivered', at: at - 30 * H, last: at - 28 * H, news: null, why: null }],
    asked: [{ id: `q-${'5'.repeat(16)}`, project: 'shop', words: 'Where is the total of an order computed?', by: 'tower', at: at - 3 * H, state: 'answered', why: null }],
  };
};
