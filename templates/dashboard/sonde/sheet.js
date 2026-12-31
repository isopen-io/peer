// THE SHEET: "What Sonde will do". It says what would be written, what leans on it and whether it can be undone; only
// then is there an Apply.
import { h } from './dom.js';
import { icon } from './icons.js';
import { button, code, note, path } from './parts.js';
import { applyIt, at, goOn, keepIt, redraw, shut } from './store.js';
import { wordsTyped } from './plan.js';
import { mayTerminal, TELLS, toTerminal } from './wire.js';
import { ended, upper, tongue } from './words.js';

const part = (drawing, title, ...children) => h('section', { class: 'part', key: title }, icon(drawing), h('div', {}, h('h3', {}, title), ...children));
const filesOf = ({ text, files }) => [h('p', { class: 'written' }, code(text === '' ? 'nothing' : text)), h('p', { class: 'soft small' }, files.length > 1 ? `in these ${files.length} files` : 'in'), files.length > 3 ? h('details', {}, h('summary', {}, 'See the files'), h('ul', { class: 'files', role: 'list' }, files.map((f) => h('li', { key: f }, path(f))))) : h('ul', { class: 'files', role: 'list' }, files.map((f) => h('li', { key: f }, path(f))))];

const keepPart = (m, closed) => {
  const { keep } = m; if (!keep || closed) return null;
  if (!keep.can) return part('until', 'Until the machine restarts', h('p', { class: 'soft' }, ended(`It cannot be kept: ${keep.why}`)));
  return h('section', { class: 'part', key: 'keep' }, icon(keep.on ? 'kept' : 'until'), h('div', {}, h('button', { type: 'button', role: 'switch', class: 'switch wide', 'aria-checked': String(Boolean(keep.on)), onclick: () => keepIt(!keep.on) }, h('strong', {}, 'Keep after restart'), h('i', {})),
    keep.on ? [h('p', { class: 'soft small' }, m.holds ? 'Once you answer Keep it, Sonde adds to' : 'Sonde adds to', ' ', h('span', { class: 'mono' }, keep.file)), h('pre', { class: 'lines', tabindex: 0, 'aria-label': 'The lines it adds' }, keep.lines.map((l) => h('span', { key: l }, path(l), '\n'))), keep.others.length > 0 && note('warn', 'warn', h('p', {}, code(keep.others[0]), ' has the last word when the machine starts: this value would not come back.'))] : h('p', { class: 'soft small' }, 'Off: what was there comes back when the machine restarts.')));
};
const undoPart = (m) => (m.undo ? null : part('undo', m.undoable ? 'It can be undone' : 'It cannot be undone', h('p', { class: 'soft' }, m.undoable ? 'From the notice that follows, or later from History.' : ended(upper(m.undoWhy ?? 'it has no way back')))));

const refusal = (m, mine) => [
  note('bad', m.confirm ? 'leans' : 'bad', h('p', {}, h('strong', {}, m.confirm ? 'Sonde would rather not' : 'Sonde refuses')), m.refused.map((r) => h('p', { key: r }, ended(upper(r))))),
  m.confirm && h('div', { class: 'confirm' }, h('p', { class: 'soft' }, m.loses),
    h('label', { for: 'knows' }, 'Type ', code(m.confirm), ' to go on'), h('input', { id: 'knows', type: 'text', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', value: mine.name, oninput: (e) => { mine.name = e.target.value; redraw(); }, onkeydown: (e) => { if (e.key === 'Enter') goOn(); } })),
];
const planned = (m) => {
  const { closed } = m;
  return [
    m.command && part('command', 'It runs', h('p', { class: 'written' }, code(m.command.join(' ')))), m.writes.map((w) => part('file', 'It writes', filesOf(w))),
    m.under && m.writes.length > 0 && h('p', { class: 'soft small', key: 'under' }, 'These files are not this machine\'s own: they are under ', path(m.under)),
    m.into && part('file', 'It writes', h('p', { class: 'written' }, code(m.to)), h('p', { class: 'soft small' }, 'in'), h('p', { class: 'files' }, path(m.into))),
    m.by && part('command', 'It is changed with', h('p', { class: 'written' }, code(m.by))),
    !m.command && !m.into && !m.by && m.writes.length === 0 && part('file', 'It writes nothing now', h('p', { class: 'soft' }, 'The value is already this one. Keeping it adds the line below.')),
    m.leans.length > 0 && note('warn', 'leans', h('p', {}, h('strong', {}, m.leansTitle)), m.leans.map((l) => h('p', { key: l }, ended(upper(l))))),
    m.holds && part('clock', 'It asks “Keep it?”', h('p', { class: 'soft' }, `Without an answer in ${m.holds} seconds, Sonde puts back what was there.`)),
    keepPart(m, closed), undoPart(m), m.root && !closed && note('warn', 'lock', h('p', {}, tongue(at.state).root[0], code(tongue(at.state).root[1]), '. Here it will be refused.'), mayTerminal() && h('p', {}, button('Do it in a terminal', () => toTerminal(at.state, { words: wordsTyped(at.sheet.asked) })))),
    closed && note('main', 'lock', h('p', {}, closed.why), closed.allow && h('p', {}, 'To change it from here, ', TELLS.allow(closed.allow)[0], code(TELLS.allow(closed.allow)[1])), h('p', {}, 'In a terminal, this shows the whole plan, and ', code('--apply'), ' does it: ', code(closed.command))),
  ];
};
const change = (m) => (m.to !== undefined ? h('p', { class: 'from-to big' }, h('span', {}, h('span', { class: 'unseen' }, 'From '), m.from), icon('next'), h('strong', {}, h('span', { class: 'unseen' }, 'to '), m.to)) : m.what ? h('p', { class: 'from-to big' }, h('strong', {}, m.what)) : null);

export const sheetBody = () => {
  const mine = at.sheet; if (!mine) return null; const m = mine.model;
  const head = h('header', { class: 'sheet-head' }, h('div', {}, h('h2', { id: 'sheet-title', tabindex: -1 }, m?.closed ? 'What Sonde would do' : m?.undo ? 'What undoing will do' : 'What Sonde will do'), m && h('p', { class: 'sheet-name' }, m.name)), h('button', { type: 'button', class: 'quiet round', 'aria-label': 'Close', onclick: shut }, icon('close')));
  if (!m) return [head, h('div', { class: 'sheet-body', 'aria-busy': 'true' }, h('div', { class: 'bone' }), h('div', { class: 'bone' }))];
  const ready = !m.refused && !m.closed;
  return [head, h('div', { class: 'sheet-body', tabindex: 0, role: 'region', 'aria-label': 'The plan' }, change(m), m.refused ? refusal(m, mine) : planned(m), mine.failed && h('div', { role: 'alert' }, note('bad', 'bad', h('p', {}, h('strong', {}, 'It was not done')), mine.failed.map((r) => h('p', { key: r }, ended(upper(r))))))),
    h('footer', { class: 'sheet-foot' }, button(ready ? 'Cancel' : 'Close', shut), m.confirm && m.refused && button('Go on', goOn, { kind: 'ends', disabled: mine.name.trim() !== m.confirm || mine.busy }),
      ready && button(mine.busy ? 'Applying…' : 'Apply', applyIt, { kind: m.leans.length > 0 ? 'ends' : 'main', disabled: mine.busy, id: 'apply' }))];
};
