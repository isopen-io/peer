// What the page says of the agent that decides, of its models and of its neighbours, before it draws anything; and that no state of the
// server is left without words.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FILES, pageFile } from '../src/interfaces/console/console-page.mjs';
import { SHAPES } from '../src/interfaces/console/console-shapes.mjs';
import { LAWS } from '../src/mind/laws.mjs';
import { arcsOf } from '../templates/dashboard/graph.js';
import { NAMES } from '../templates/dashboard/icons.js';
import { alike, amount, awaits, awayLine, choiceOf, CIRCLE, costLine, deafLine, hears, legOf, mateLine, mateState, minded, money, noKey, placeOfModel, refusalOf, roleDoes, roleName, saidBy, sawOf, share, spentLine, sumLine, turnLine, usedLine, workState } from '../templates/dashboard/mind-words.js';
import { hashFor, routeOf, said, standing } from '../templates/dashboard/words.js';

const read = (name) => pageFile(name).bytes.toString('utf8');
const moment = (more = {}) => ({ at: 1, after: 'test', nobody: false, act: 'next', to: 'code', why: 'it can be written', steps: [], seen: [], refused: [], seconds: 8, used: null, ...more });
const session = (more = {}) => ({ instance: 'desk', project: 'shop', id: 'r5', status: 'accepted', production: null, task: { stage: 'code', stages: ['code'], url: null, stopped: null, further: false, asks: false }, turn: 'work', ahead: 0, ...more });
const all = (shape) => shape.split('|');

test('each decision has its words and its icon, and one that nobody took says so', () => {
  const words = (m) => choiceOf(moment(m)).text;
  assert.deepEqual([words({}), words({ act: 'steps', to: 'one-price' }), words({ act: 'back', to: 'plan' }), words({ act: 'give', to: 'test' }), words({ act: 'ask', to: null }), words({ act: 'stop', to: null }), words({ act: 'next', to: null })],
    ['Go on with the code', 'Take another way', 'Go back to the plan', 'Give the tests to another Peer', 'Ask you before going on', 'Stop the work here', 'End here']);
  assert.equal(words({ nobody: true }), 'Nobody decided: the flow went on with the code'); assert.equal(words({ nobody: true, to: null }), 'Nobody decided, and the work ended there');
  for (const act of all(SHAPES.decided.act)) { const c = choiceOf(moment({ act })); assert.ok(NAMES.includes(c.icon) && c.tone, act); } for (const by of all(SHAPES.spoken.by)) assert.ok(saidBy({ by }), by); assert.equal(saidBy({ by: 'mind', asks: true }), 'It asks you');
});
test('every law that refuses is said in words that need no program, with its own reason', () => {
  for (let law = 1; law <= LAWS.length; law += 1) assert.match(refusalOf({ act: 'steps', why: 'x', law }).title, /^It wanted to take another way\. The rule: (?!law)/); assert.doesNotMatch(refusalOf({ act: 'next', why: 'x', law: LAWS.length }).title, /undefined/);
  assert.deepEqual(refusalOf({ act: 'steps', why: 'what "code" makes would be judged by nobody', law: 1 }), { title: 'It wanted to take another way. The rule: nobody judges their own work.', why: 'What "code" makes would be judged by nobody' });
  assert.equal(refusalOf({ act: 'dance', why: '', law: null }).title, 'It wanted to do “dance”, and that could not be done.');
});
test('what it looked at is said once for each act, and nothing found is said too', () => {
  assert.deepEqual(sawOf(['read a.ts', 'find x y', 'read b.ts (gave nothing)', 'tell the words that are in the conversation', 'try npm test']), [{ did: 'Read', what: [{ text: 'a.ts', none: false }, { text: 'b.ts', none: true }] }, { did: 'Searched for', what: [{ text: 'x y', none: false }] }, { did: 'Ran', what: [{ text: 'npm test', none: false }] }]);
  assert.deepEqual(sawOf([]), []); assert.deepEqual(sawOf(['remember The rate lives alone, in one file., src/rates.mjs'])[0].what, [{ text: 'The rate lives alone, in one file.', none: false }]); assert.deepEqual(sawOf(['odd_one 3']), [{ did: 'Odd_one', what: [{ text: '3', none: false }] }]);
});
test('what it cost is said in short numbers, and only what is known', () => {
  assert.deepEqual([0, 999, 1000, 9440, 21_400, 812_400, 999_600, 1_250_000].map(amount), ['0', '999', '1k', '9.4k', '21k', '812k', '1M', '1.3M']); assert.deepEqual([money(0.004, 'USD'), money(0, 'EUR'), money(1.837, 'USD')], ['less than 0.01 USD', '0.00 EUR', '1.84 USD']);
  assert.equal(usedLine(moment({ used: { model: 'cloud', in: 9440, out: 126 } })), '8 s of thought · 9.4k tokens read, 126 written · by cloud'); assert.equal(usedLine(moment()), '8 s of thought', 'who only asks learns no model'); assert.equal(usedLine(moment({ nobody: true, seconds: 120 })), '2 min of waiting');
  assert.equal(sumLine({ decisions: 3, nobody: 1, refused: 2, seconds: 9 }), '3 decisions, 2 refused by a rule, 1 taken by nobody'); assert.match(sumLine({ decisions: 0, nobody: 0, refused: 0 }), /^Nothing was decided yet/);
  assert.equal(costLine({ in: 42_000, out: 700, money: 0.49, currency: 'USD', limit: 2 }), '42k tokens read and 700 written to decide. 0.49 USD spent on this whole work, of 2.00 USD at most'); assert.equal(costLine({ in: 10, out: 2, money: 0, currency: 'USD', limit: null }), '10 tokens read and 2 written to decide'); assert.equal(costLine(null), '');
});
test('the mind is asked about for a work that one leads, and for no goal, no film and no session that waits', () => {
  const route = { place: 'sessions', instance: 'desk', project: 'shop', id: 'r5' }; assert.equal(minded([session()], route)?.id, 'r5');
  for (const more of [{ status: 'asks' }, { task: null }, { task: { stage: 'goal' } }, { task: { stage: null } }, { production: { step: 'studio' } }, { id: 'r6' }]) assert.equal(minded([session(more)], route), null, JSON.stringify(more)); assert.equal(minded(undefined, route), null);
});
test('whoever cannot be heard is told why, and what words do is said before they are sent', () => {
  for (const deaf of all(SHAPES.mind.deaf.replace(/\?$/, ''))) assert.ok(deaf === 'over' ? deafLine({ deaf }) === null : /\.$/.test(deafLine({ deaf })), deaf); assert.equal(deafLine({ deaf: null }), null);
  assert.match(hears({ waits: null }), /before its next decision/); assert.match(hears({ waits: { words: 'x', options: [] } }), /as soon as it has your answer/); assert.match(hears({ waits: null }, true), /start it again/); assert.match(hears({ waits: { words: 'x', options: [] }, unread: true }, true), /^It has your answer/); assert.deepEqual([{ waits: {}, unread: false }, { waits: {}, unread: true }, { waits: null, unread: false }, null].map(awaits), [true, false, false, false]);
  assert.equal(standing(session({ task: { stage: 'test', stages: ['test'], url: null, stopped: 'it asks you: which one?', further: false, asks: true } })).text, 'Asks you'); assert.equal(said('stopped: it asks you: which one?'), 'asks you: which one?'); assert.equal(said('stopped: the review refused'), 'stopped: the review refused');
});
test('each move says who chose it, and what the flow was going to do in its place', () => {
  const leg = (more) => legOf({ from: 'plan', to: 'test', by: 'next', who: 'flow', act: null, foreseen: null, why: null, ...more });
  assert.deepEqual([leg({}).text, leg({ who: 'mind' }).text, leg({ who: 'mind', to: 'one-price', by: 'turn', foreseen: 'test' }).text, leg({ who: 'judge', to: 'code', by: 'back' }).text, leg({ who: 'person', to: 'plan', by: 'person' }).text, leg({ who: 'mind', to: null, act: 'ask' }).text, leg({ who: 'mind', to: null, act: 'stop' }).text],
    ['as the flow goes', 'its mind agreed with the flow', 'its mind chose it, instead of the tests', 'a judge sent it back', 'a person sent it back', 'its mind asked you first', 'its mind stopped it']);
  for (const who of all(SHAPES.leg.who)) assert.ok(NAMES.includes(leg({ who }).icon), who);
  const nodes = (...names) => names.map((name) => ({ name })); assert.equal(turnLine(['plan', 'test', 'code'], nodes('plan', 'one-price', 'test', 'code')), 'Its mind added “one-price”'); assert.equal(turnLine(['plan', 'test'], nodes('plan', 'quick')), 'Its mind added “quick”, and left out the tests'); assert.equal(turnLine(['plan', 'test'], nodes('plan')), 'Its mind left out the tests'); assert.equal(turnLine(['plan'], nodes('plan')), ''); assert.equal(turnLine([], nodes('a')), '');
});
test('a way back that its mind chose is told from one of a judge, and from yours', () => {
  const graph = { nodes: [{ name: 'plan' }, { name: 'code' }, { name: 'review' }], edges: [{ kind: 'back', from: 'review', to: 'code', most: 3 }] }; const label = (by, to) => arcsOf(graph, { moves: [{ from: 'review', to, by, times: 1 }] }).find((a) => a.to === to).label;
  assert.deepEqual([label('mind', 'plan'), label('person', 'plan'), label('back', 'code')], ['mind, 1×', 'you, 1×', '1 of 3']);
});
test('every model says whether what it reads leaves the machine, and each project what leaves for it', () => {
  const model = (name, more) => ({ name, kind: 'text', model: 'vendor/large-model', place: 'here', at: null, away: false, price: null, ...more }); const here = model('default'); const cloud = model('cloud', { place: 'provider', at: 'acme-cloud', away: true });
  assert.deepEqual([here, cloud, model('lan', { place: 'network', at: '10.0.0.4:8000' }), model('own', { place: 'server', at: 'models.example.com' })].map((m) => placeOfModel(m).text), ['Stays on this machine', 'Leaves for acme-cloud', 'On your network, 10.0.0.4:8000', 'Yours, at models.example.com']); for (const place of all(SHAPES.model.place)) assert.ok(placeOfModel(model('x', { place, at: 'x' })).text);
  const use = (project, models, more = {}) => ({ project, part: null, leads: true, refused: false, trouble: null, roles: [{ role: 'mind', steps: [], models }], ...more });
  assert.equal(awayLine(use('shop', ['cloud', 'default']), [here, cloud]), 'What its work needs leaves for acme-cloud.'); assert.equal(awayLine(use('shop', ['default']), [here, cloud]), 'Nothing leaves this machine.'); assert.equal(awayLine(use('shop', ['default'], { refused: true }), [here]), 'Nothing leaves this machine, and nothing may.'); assert.match(awayLine(use('shop', ['cloud'], { refused: true }), [cloud]), /its work stops/);
  assert.deepEqual(alike([use('shop', ['cloud']), use('handbook', ['default']), use('api', ['default']), use('api', ['cloud'], { part: 'web' })]).map((u) => u.names), [['shop', 'api, its web'], ['handbook', 'api']]);
  for (const role of ['mind', 'make', 'judge', 'ask', 'document', 'diagram', 'vision', 'image', 'video', 'music', 'sound', 'voice', 'hand']) assert.ok(roleName(role) && !roleName(role).includes('undefined'), role); assert.equal(roleDoes({ role: 'make', steps: ['plan', 'code'] }), 'plan, code'); assert.match(roleDoes({ role: 'mind', steps: [] }), /after each step/);
  assert.equal(spentLine({ money: 1.32, guessed: true, answers: 1, in: 604_000, out: 9100 }, 'USD'), 'about 1.32 USD · 1 answer · 604k tokens read, 9.1k written'); assert.deepEqual([share(1, 4), share(9, 4), share(1, null)], [25, 100, null]);
});
test('a key that is missing is said with the command that gives it, and the page has no place to type one', () => {
  const model = (name, place, at = null) => ({ name, place, at }); const models = [model('default', 'here'), model('cloud', 'provider', 'acme'), model('quick', 'provider', 'nimbus')]; const key = (provider, here) => ({ provider, here, needed: true, used: true }); const uses = (...roles) => [{ roles: roles.map((m) => ({ models: m })) }];
  assert.deepEqual(noKey({ uses: uses(['cloud', 'default'], ['default']), models, keys: [key('acme', false), key('nimbus', true)] }), { names: ['acme'], waits: false }, 'another one decides in its place'); assert.equal(noKey({ uses: uses(['cloud', 'default'], ['quick']), models, keys: [key('acme', true), key('nimbus', false)] }).waits, true); assert.equal(noKey({ uses: uses(['cloud']), models, keys: [key('acme', true)] }), null);
  for (const name of ['/models.js', '/team.js']) assert.doesNotMatch(read(name), /'(input|textarea|form)'/, name); assert.match(read('/models.js'), /command\(k\.run\)/); assert.doesNotMatch(read('/models.js'), /change\(/, 'nothing is changed from there');
});
test('every state of a neighbour and of a work that goes between two has its words and its icon', () => {
  const mate = (more = {}) => ({ name: 'tower', circle: 'fleet', may: ['work', 'consult'], give: true, projects: ['all'], state: 'free', ahead: 2, ...more });
  for (const state of all(SHAPES.mate.state)) { const s = mateState(mate({ state })); assert.ok(s.text && NAMES.includes(s.icon), state); } for (const circle of all(SHAPES.mate.circle)) assert.ok(CIRCLE[circle], circle); assert.equal(mateState(mate({ state: 'busy' })).text, 'Busy, 2 ahead');
  for (const [side, shape] of [['given', SHAPES.given], ['taken', SHAPES.took], ['asked', SHAPES.question]]) for (const state of all(shape.state)) { const s = workState(side, state); assert.ok(s.text && NAMES.includes(s.icon), `${side} ${state}`); }
  assert.equal(mateLine(mate()), 'May be given work for every project, and be asked.'); assert.equal(mateLine(mate({ projects: ['acme/shop'], may: ['work'] })), 'May be given work for acme/shop.'); assert.equal(mateLine(mate({ give: false })), 'May be asked, and given no work.'); assert.equal(mateLine(mate({ give: false, may: [] })), 'May be given nothing from here.');
});
test('no text of the page is set smaller than fourteen pixels: points are for paper', () => {
  const small = (css) => [...css.matchAll(/(?:--t-[a-z]+:|font-size:|font:)[^;}]+/g)].filter(([set]) => [...set.matchAll(/(?<![\d.])(\d*\.?\d+)rem/g)].some(([, size]) => Number(size) < 0.875) || /\dpx/.test(set.replace(/\/\S+/g, ''))).map(([set]) => set);
  for (const name of Object.keys(FILES).filter((n) => n.endsWith('.css'))) assert.deepEqual(small(read(name)), [], name); assert.equal(small('a { font: 600 .8rem/1 x; } b { font-size: 12px }').length, 2);
});
test('the models and the neighbours have their address, for who may read the machine', () => {
  const me = (may) => ({ instance: { name: 'desk' }, as: { owner: true }, from: 'here', may, write: true, code: false, links: 2 });
  for (const view of ['models', 'team']) { const hash = `#/fleet/tower/${view}`; const route = routeOf(hash, me(['read'])); assert.deepEqual(route, { place: 'instance', instance: 'tower', view }); assert.equal(hashFor(route), hash); assert.deepEqual(routeOf(hash, me(['talk'])), { place: 'sessions' }, 'who only asks sees neither'); }
});
