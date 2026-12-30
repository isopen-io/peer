// A project as a whole: what its repository shows of each phase, the next steps that were proposed, and a button that
// starts a request with the right words. Nothing is sent from here: the person reads the words first.
import { open, wrongLine } from './boxes.js';
import { prefill } from './compose.js';
import { h } from './dom.js';
import { icon } from './icons.js';
import { age, loading } from './pieces.js';
import { call, wrong } from './store.js';
import { hashOf, kindWord, sentence } from './words.js';

const enc = encodeURIComponent;
const PHASE = { frame: 'Frame', design: 'Design', build: 'Build', verify: 'Verify', release: 'Release', operate: 'Operate' };

const drawPhases = (s, { instance, may, close }) => {
  const asks = (text, kind, label) => may && h('button', { type: 'button', 'aria-label': label, onclick: () => { close(); prefill({ text, kind, repo: s.repo, instance }); } }, icon('send'), 'Ask for it');
  const item = (i) => h('li', { key: i.name, 'data-seen': i.seen ? '' : undefined }, icon(i.seen ? 'check' : 'question'), h('div', { class: 'grow' }, h('p', {}, h('strong', {}, sentence(i.name))), h('p', { class: 'soft small' }, i.seen ? ['Seen: ', h('span', { class: 'path' }, i.seen)] : `Not seen: ${i.what}`)), !i.seen && asks(i.ask, 'software', `Ask for it: ${i.name}`));
  const step = (n) => h('li', { key: n.title }, h('div', { class: 'grow' }, h('p', {}, h('strong', {}, n.title)), h('p', {}, n.why), h('p', { class: 'soft small' }, [PHASE[n.phase] ?? n.phase, n.kind !== 'software' && kindWord(n.kind)].filter(Boolean).join(' · '))),
    n.taken ? h('a', { class: 'button', href: hashOf('sessions', instance, s.project, n.taken), onclick: () => close(), 'aria-label': `Read ${n.taken}, ${n.title}` }, 'Read') : n.text && asks(`${n.title}\n\n${n.text}\n\nWhy now: ${n.why}`, n.kind, `Ask for it: ${n.title}`));
  return h('div', { class: 'phases' },
    s.next.length > 0 ? h('section', { key: 'next' }, h('h2', {}, 'What comes next'), s.state && h('p', {}, s.state), s.moved && h('p', { class: 'soft small' }, 'The project has moved since: "peer lead" looks again.'), h('ol', { role: 'list' }, s.next.map(step)))
      : h('p', { class: 'soft', key: 'none' }, 'No next step was proposed yet. On the machine: "peer lead".'),
    s.phases.length === 0 ? h('p', { class: 'soft', key: 'unread' }, 'The repository was not read yet. The loop reads it at its next turn, or "peer project" does now.')
      : s.phases.filter((p) => p.items.length > 0).map((p) => { const seen = p.items.filter((i) => i.seen).length; return h('section', { key: p.phase }, h('div', { class: 'row apart' }, h('h2', {}, PHASE[p.phase] ?? p.phase), h('span', { class: 'soft small' }, `${seen} of ${p.items.length} seen`)), h('ul', { role: 'list' }, p.items.map(item))); }),
    s.at && h('p', { class: 'soft small', key: 'at' }, 'Read in the repository ', age(s.at, { after: ' ago' }), '. A file that exists is not a file that is good, and what is not seen may be elsewhere: "practices" in project.yaml says it.'));
};
export const openPhases = async (instance, project, may) => {
  let s = null; let error = ''; let box = null;
  const closed = open((b) => { box = b; return s ? drawPhases(s, { instance, may, close: () => b.close() }) : error ? wrongLine(error, 'phases-lost') : loading(3); }, { title: `${project}: phases`, wide: true });
  try { s = await call(`/instances/${enc(instance)}/standing/${enc(project)}`); } catch (e) { error = wrong(e); }
  box.redraw(); return closed;
};
