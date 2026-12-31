// THE MACHINE UNDER AN INSTANCE: Sonde, whole, as a part of this page (sonde/). Its place is held here, with the choice of
// the machine.
import { h } from './dom.js';
import { empty } from './pieces.js';
import { go, got, S } from './store.js';
import { mountSonde } from './sonde/view.js';
import { answers, sondeOf, whyClosed } from './words.js';

const machines = () => (got('/fleet.json')?.instances ?? []).filter((i) => i.name === S.route.instance || (i.may.includes('machine') && (i.self || answers(i))));
// From one machine to the next, at the same part. What was looked at in Explore is of one machine alone.
export const chooseMachine = (name) => {
  const all = machines(); if (all.length < 2) return null; const turn = (e) => { const { part, row } = S.route; go(sondeOf(e.target.value, part, part === 'explore' ? null : row)); };
  return h('label', { class: 'views-machine' }, h('span', { class: 'unseen' }, 'Machine'), h('select', { value: name, onchange: turn }, all.map((i) => h('option', { key: i.name, value: i.name }, i.name))));
};
export const drawSonde = (name, about) => { const why = whyClosed('machine', about, S.me); return why ? empty('machine', 'This machine does not show itself here', why) : h('div', { class: 'frame', key: `frame ${name}`, born: mountSonde }); };
