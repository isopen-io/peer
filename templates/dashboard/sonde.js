// THE MACHINE UNDER AN INSTANCE, IN SONDE: its own page, whole, in a frame of this one, so that the rail, the instance and
// its views stay around it.
//
// This page alone keeps the way one came. The frame asks it for each place one goes to (sonde-wire.js), and it leads the frame
// there without a step of its own: back, forward, a reload and a copied address then speak of one place, whatever is
// drawn there. Nothing is listened to: both pages are of the same server, and the frame only ever sets this address.
import { h } from './dom.js';
import { empty } from './pieces.js';
import { go, got, S } from './store.js';
import { answers, framed, sondeOf, whyClosed } from './words.js';

const FRAME = 'sonde-frame'; const machines = () => (got('/fleet.json')?.instances ?? []).filter((i) => i.name === S.route.instance || (i.may.includes('machine') && (i.self || answers(i))));
const wanted = () => (S.me && !S.locked && S.route.view === 'sonde' ? framed(S.route) : null);
// Called each time the page was drawn: a frame that is still loading is led at the next time.
export const followSonde = () => {
  const frame = document.getElementById(FRAME); const to = wanted(); if (!frame || !to) return;
  const there = frame.contentWindow?.location; if (there?.pathname === '/sonde/' && there.href !== new URL(to, location.href).href) there.replace(to);
};
const born = (node) => { const frame = document.createElement('iframe'); frame.id = FRAME; frame.title = `Sonde: the machine of ${S.route.instance}`; frame.src = wanted() ?? '/sonde/'; node.append(frame); };

// From one machine to the next, at the same part. What was looked at in Explore is of one machine alone.
export const chooseMachine = (name) => {
  const all = machines(); if (all.length < 2) return null;
  const turn = (e) => { const to = all.find((i) => i.name === e.target.value); const { part, row } = S.route; const walks = part === 'explore'; go(sondeOf(to.name, walks && to.os === 'windows' ? null : part, walks ? null : row)); };
  return h('label', { class: 'views-machine' }, h('span', { class: 'unseen' }, 'Machine'), h('select', { value: name, onchange: turn }, all.map((i) => h('option', { key: i.name, value: i.name }, i.name))));
};
export const drawSonde = (name, about) => { const why = whyClosed('machine', about, S.me); return why ? empty('machine', 'This machine does not show itself here', why) : h('div', { class: 'frame', key: `frame ${name}`, born }); };
