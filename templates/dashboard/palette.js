// Ctrl or Cmd + K: go to a place, an instance or a session, or start one.
import { open } from './boxes.js';
import { h } from './dom.js';
import { icon } from './icons.js';
import { pill } from './pieces.js';
import { got, go, S } from './store.js';
import { lineOf, lookOf, mayWrite, shelfFound, shelfOf } from './shelf.js';
import { hashOf, placesFor, rank, sondeOf, standing, stateOf, WHERE } from './words.js';

const entries = () => {
  const { me } = S; const fleet = got('/fleet.json')?.instances ?? [];
  return [
    ...(me.write && me.may.includes('talk') ? [{ group: 'Do', label: 'Start a session', hint: 'ask the fleet for work', icon: 'plus', to: hashOf('sessions', 'new') }] : []),
    ...(mayWrite(me) ? [{ group: 'Do', label: 'Write a document', hint: 'a text, slides or a workbook', icon: 'plus', to: hashOf('papers', 'new') }] : []),
    ...(me.write && me.may.includes('admin') ? [{ group: 'Do', label: 'Start a project', hint: 'on this machine, from nothing', icon: 'plus', to: hashOf('projects', 'new') }] : []),
    ...placesFor(me).map((p) => ({ group: 'Places', label: p.label, icon: p.icon, to: hashOf(p.id) })),
    ...(me.links > 0 ? fleet : []).map((s) => ({ group: 'Instances', label: s.name, hint: s.projects.map((p) => p.repo).join(' '), icon: 'machine', state: stateOf(s), to: hashOf('fleet', s.name) })),
    ...fleet.flatMap((s) => [['machine', 'Sonde', sondeOf(s.name)], ['terminal', 'Terminal', hashOf('fleet', s.name, 'terminal')]].filter(([v]) => s.may.includes(v)).map(([v, word, to]) => ({ group: 'Machines', label: `${word} of ${s.name}`, icon: v, hidden: true, to }))),
    ...(got('/sessions.json')?.sessions ?? []).map((s) => ({ group: 'Sessions', label: s.title, hint: `${s.repo} ${s.id}${me.may.includes('read') ? ` ${s.instance}` : ''}`, icon: 'chat', state: standing(s, fleet), hidden: s.turn !== 'yours', to: hashOf('sessions', s.instance, s.project, s.id) })),
    ...(got('/projects.json')?.projects ?? []).map((p) => ({ group: 'Projects', label: p.name, hint: WHERE[p.where].text, icon: WHERE[p.where].icon, hidden: true, to: hashOf('projects', p.name) })),
    ...shelfFound(shelfOf(got('/papers.json')), {}, me).map((it) => ({ group: 'Documents', label: it.title, hint: lineOf(it, me), icon: lookOf(it.kind).icon, to: it.to })),
  ];
};
let up = false;
export const openPalette = async () => {
  if (up || document.querySelector('dialog[open]')) return;
  up = true; let query = ''; let at = 0; const menu = document.getElementById('who-menu'); if (menu?.matches(':popover-open')) menu.hidePopover();
  const to = await open((box) => {
    const all = rank(entries(), query).slice(0, 40); at = Math.min(at, Math.max(0, all.length - 1)); const byGroup = Object.entries(Object.groupBy ? Object.groupBy(all, (i) => i.group) : all.reduce((m, i) => ({ ...m, [i.group]: [...(m[i.group] ?? []), i] }), {}));
    const flat = byGroup.flatMap(([, items]) => items);
    const key = (e) => {
      const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      if (step) { e.preventDefault(); at = (at + step + flat.length) % (flat.length || 1); box.redraw(); document.getElementById(`go-${at}`)?.scrollIntoView({ block: 'nearest' }); }
      if (e.key === 'Enter') { e.preventDefault(); if (flat[at]) box.close(flat[at].to); }
    };
    return h('div', { class: 'palette' },
      h('div', { class: 'palette-in' }, icon('search'), h('input', { type: 'text', role: 'combobox', autofocus: true, 'aria-label': 'Go to a place, an instance, a session or a document', 'aria-expanded': 'true', 'aria-controls': 'go-list', 'aria-activedescendant': flat.length > 0 ? `go-${at}` : undefined, autocomplete: 'off', spellcheck: 'false', placeholder: 'Search or jump to', onkeydown: key, oninput: (e) => { query = e.target.value; at = 0; box.redraw(); } }),
        h('button', { type: 'button', class: 'quiet round', 'aria-label': 'Close', onclick: () => box.close() }, icon('close'))),
      flat.length === 0 && h('p', { class: 'palette-none', role: 'status' }, `Nothing here is called "${query}".`),
      h('div', { class: 'palette-list', id: 'go-list', role: 'listbox', 'aria-label': 'Where to go' }, byGroup.map(([name, items]) => h('div', { role: 'group', key: name, 'aria-label': name }, h('p', { class: 'palette-group', 'aria-hidden': 'true' }, name), items.map((i) => { const n = flat.indexOf(i); return h('div', { id: `go-${n}`, key: i.to, role: 'option', class: 'palette-item', 'aria-selected': n === at ? 'true' : 'false', onclick: () => box.close(i.to) }, icon(i.icon), h('span', { class: 'palette-label' }, i.label), i.state ? pill(i.state) : i.hint && h('span', { class: 'soft' }, i.hint)); })))),
      h('p', { class: 'palette-foot', 'aria-hidden': 'true' }, h('kbd', {}, '↑'), h('kbd', {}, '↓'), ' choose ', h('kbd', {}, '↵'), ' open ', h('kbd', {}, 'esc'), ' close'));
  }, { title: 'Search or jump to', bare: true });
  up = false; if (to) go(to);
};
