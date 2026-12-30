// EXPLORE: one object at a time, at the size of what it holds, with a door to every object it touches.
import { keyHref, walk } from './atlas.js';
import { h } from './dom.js';
import { icon } from './icons.js';
import { bar, button, code, empty, loading, note } from './parts.js';
import { at, go, hrefOf, redraw } from './store.js';
import { beside, layOut, readable } from './territory.js';
import { measured } from './words.js';

const LOOKS = { machine: ['explore', 'device'], world: ['explore', 'device'], process: ['process', 'process'], family: ['process', 'process'], memory: ['memory', 'memory'], folder: ['folder', 'file'], file: ['file', 'file'], link: ['file', 'file'], volume: ['storage', 'file'], free: ['storage', 'none'], 'device-file': ['devices', 'device'], device: ['devices', 'device'], host: ['host', 'net'], port: ['port', 'net'], interface: ['network', 'net'], find: ['search', 'device'], none: ['search', 'none'] };
const WORLD = { processes: ['process', 'process'], memory: ['memory', 'memory'], files: ['folder', 'file'], devices: ['devices', 'device'], network: ['network', 'net'] };
const looksOf = (o) => WORLD[o.key] ?? LOOKS[o.kind] ?? LOOKS.none;
const mark = (o) => h('span', { class: 'mark', 'data-hue': looksOf(o)[1] }, icon(looksOf(o)[0]));
const to = (key, zoom) => ({ href: keyHref(key), onclick: (e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; if (zoom) walk.zoom = e.currentTarget; } });
const shareOf = (n, total) => { const p = (n / total) * 100; return p >= 10 ? `${p.toFixed(0)} %` : p >= 0.1 ? `${p.toFixed(1)} %` : 'less than 0.1 %'; };

// --- the territory ---
const box = { w: 960, h: 520 }; let boxes = [];
const watch = new ResizeObserver(([e]) => { const { width: w, height } = e.contentRect; if (w > 0 && (Math.abs(w - box.w) > 1 || Math.abs(height - box.h) > 1)) { Object.assign(box, { w, h: height }); redraw(); } });
let watched = null; export const settled = () => { const node = document.getElementById('territory'); if (node === watched) return; if (watched) watch.unobserve(watched); watched = node; if (node) watch.observe(node); };
const place = (r) => ({ x: `${((r.x / box.w) * 100).toFixed(3)}%`, y: `${((r.y / box.h) * 100).toFixed(3)}%`, w: `${((r.w / box.w) * 100).toFixed(3)}%`, high: `${((r.h / box.h) * 100).toFixed(3)}%` });
const move = (e) => {
  const all = [...e.currentTarget.querySelectorAll('.plot')]; const i = all.indexOf(e.target.closest('.plot')); if (i < 0 || !/^Arrow/.test(e.key) || e.altKey || e.metaKey || e.ctrlKey) return;
  e.preventDefault(); const next = all[beside(boxes, i, e.key)]; if (next) { all.forEach((n) => { n.tabIndex = n === next ? 0 : -1; }); next.focus(); }
};
const plot = (p, r, i, { value, share, hue }) => {
  const words = [h('strong', {}, p.name), h('span', {}, value)]; const said = [p.name, value, share, p.about].filter(Boolean).join(', ');
  const props = { key: p.key ?? `part ${p.name}`, class: 'plot', 'data-hue': p.zone === 'free' || p.zone === 'other' ? 'none' : hue, 'data-counting': p.counting, title: said, 'aria-label': said, tabindex: i === 0 ? 0 : -1, vars: { ...place(r), deep: Math.min(1, r.share * 2.4).toFixed(3) } };
  return p.key ? h('a', { ...props, ...to(p.key, true) }, words) : h('div', { ...props, role: 'img' }, words);
};
const territory = (o, m) => {
  const weigh = (p) => p.weights[m.id] ?? 0; const { shown, small } = readable(o.parts, weigh, box); const total = o.parts.reduce((s, p) => s + weigh(p), 0) + (o.rest?.weights[m.id] ?? 0);
  const left = small.reduce((s, p) => s + weigh(p), 0) + (o.rest?.weights[m.id] ?? 0); const many = small.length + (o.rest?.count ?? 0); const drawn = many > 0 && left > 0 ? [...shown, { key: null, name: `${many.toLocaleString('en')} smaller`, few: true, weights: { [m.id]: Math.max(left, total * 0.012) } }] : shown;
  // What is put together comes last, however much it weighs: it is not one thing.
  boxes = layOut(drawn.map(weigh), box).map((r, i) => ({ ...r, share: total > 0 ? weigh(drawn[i]) / total : 0 }));
  return h('div', { id: 'territory', class: 'territory', role: 'group', 'aria-label': `${o.name}: the bigger, the more ${m.name.toLowerCase()}. Arrows go from one to the next.`, onkeydown: move }, drawn.map((p, i) => boxes[i] && (p.few
    ? h('button', { key: 'few', type: 'button', class: 'plot', 'data-hue': 'none', tabindex: -1, title: `${p.name}: see them in the list`, vars: { ...place(boxes[i]), deep: '0' }, onclick: () => { walk.list = true; redraw(); } }, h('strong', {}, p.name), h('span', {}, measured(left, m.unit)))
    : plot(p, boxes[i], i, { value: measured(weigh(p), m.unit), share: shareOf(weigh(p), total), hue: looksOf(p)[1] }))));
};
const SMALL = { w: 100, h: 62 };
const worlds = (o) => h('ul', { class: 'worlds', role: 'list' }, o.parts.map((p) => h('li', { key: p.key }, h('a', { class: 'world', 'data-hue': looksOf(p)[1], ...to(p.key, true) },
  h('span', { class: 'mini', 'aria-hidden': 'true' }, layOut(p.inside.map((x) => x.weight).filter((x) => x > 0), SMALL).map((r, i) => h('i', { key: `m${i}`, 'data-free': p.inside[i].zone === 'free', vars: { x: `${r.x}%`, y: `${(r.y / SMALL.h) * 100}%`, w: `${r.w}%`, high: `${(r.h / SMALL.h) * 100}%`, deep: (1 - i / 24).toFixed(2) } }))),
  h('span', { class: 'world-name' }, mark(p), h('span', {}, h('strong', {}, p.name), h('small', {}, p.about)))))));
const list = (o, m) => {
  const weigh = (p) => p.weights[m.id] ?? 0; const all = [...o.parts].sort((a, b) => weigh(b) - weigh(a)); const top = Math.max(1e-9, weigh(all[0] ?? { weights: {} }));
  return h('div', { class: 'card' }, h('ol', { class: 'ledger', role: 'list' }, all.map((p) => { const inside = [mark(p), h('span', { class: 'ledger-name' }, h('strong', {}, p.name), p.about && h('small', {}, p.about)), h('span', { class: 'ledger-bar', 'aria-hidden': 'true', 'data-hue': looksOf(p)[1], vars: { part: (weigh(p) / top).toFixed(4) } }), h('span', { class: 'ledger-value' }, p.shut ? 'Not counted' : measured(weigh(p), m.unit))]; return h('li', { key: p.key ?? `part ${p.name}` }, p.key ? h('a', to(p.key), inside) : h('div', {}, inside)); }), o.rest && h('li', { key: 'rest' }, h('div', {}, `And ${o.rest.count.toLocaleString('en')} smaller ones`))));
};

// --- around it ---
const facts = (o) => o.facts.length > 0 && h('section', { class: 'about-it', 'aria-labelledby': 'about-title' }, h('h2', { id: 'about-title' }, 'What it is'), h('dl', { class: 'card' }, o.facts.map((f) => h('div', { key: f.id, 'data-wide': typeof f.value === 'string' && f.value.length > 26 }, h('dt', {}, f.name), h('dd', { 'data-tone': f.state }, measured(f.value, f.unit), f.of && f.unit !== '%' && h('small', {}, ` of ${measured(f.of, f.unit)}`)), f.of && bar({ name: f.name, value: f.value, max: f.of, unit: null })))));
const FEW = 6;
const doorCard = (d) => { const id = `door ${d.name}`; const all = at.open.has(id); const items = all ? d.items : d.items.slice(0, FEW); return h('section', { key: d.name, class: 'door-card card' }, h('h3', {}, d.name, h('span', { class: 'count' }, d.count.toLocaleString('en'))),
  h('ul', { role: 'list' }, items.map((i) => h('li', { key: i.key }, h('a', to(i.key), mark(i), h('span', { class: 'door-name' }, h('strong', {}, i.name), i.about && i.about !== i.name && h('small', {}, i.about)), i.times > 1 && h('span', { class: 'count' }, `×${i.times}`), icon('next'))))),
  d.items.length > FEW && button(all ? 'Show less' : `Show ${d.items.length - FEW} more`, () => { if (all) at.open.delete(id); else at.open.add(id); redraw(); }, { kind: 'quiet more', 'aria-expanded': String(all) }), all && d.count > d.items.length && h('p', { class: 'soft small' }, `${(d.count - d.items.length).toLocaleString('en')} others are not listed.`)); };
const doors = (o) => o.doors.length > 0 && h('section', { class: 'doors', 'aria-labelledby': 'doors-title' }, h('h2', { id: 'doors-title' }, 'Go on to'), h('div', { class: 'door-cards' }, o.doors.map(doorCard)));
// Where it sits is one thing; how one came to it is another, and goes through all kinds of objects.
const road = (o) => o.road.length > 0 && h('nav', { class: 'road', 'aria-label': 'Where it is' }, h('ol', { role: 'list' }, o.road.map((r) => h('li', { key: r.key }, h('a', { ...to(r.key) }, r.name), icon('next')))));
const way = () => walk.way.length > 1 && h('nav', { class: 'way', 'aria-label': 'The way you came' }, h('span', { class: 'way-title' }, 'Your way'), h('ol', { role: 'list' }, walk.way.map((s, i) => h('li', { key: s.key }, h('a', { ...to(s.key), 'aria-current': i === walk.way.length - 1 ? 'location' : undefined, title: s.name }, mark(s), h('span', {}, s.name))))));
const search = () => h('form', { class: 'seek', role: 'search', onsubmit: (e) => { e.preventDefault(); const t = (at.filters.atlas ?? '').trim(); if (t) go('explore', `find:${t}`); } }, h('label', { class: 'field-in' }, h('span', { class: 'unseen' }, 'Go to an object'), icon('search'), h('input', { type: 'search', placeholder: 'A name, a number, or /a/path', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', value: at.filters.atlas ?? '', oninput: (e) => { at.filters.atlas = e.target.value; } })));

const HOW = 'It names your files, your programs and your connections. So it is off until you ask for it, and the page then has a key.';
export const explorePlace = (state, domain) => {
  if (!state.explore) return [h('header', { class: 'head' }, h('div', {}, h('h1', { id: 'title', tabindex: -1 }, domain.name), h('p', {}, domain.summary))), h('div', { class: 'card' }, empty('explore', 'Explore is off', HOW, h('p', {}, code('sonde serve --explore'))))];
  const o = walk.object; if (walk.refused && !o) return [h('div', { class: 'card' }, empty('bad', 'It could not be read', walk.refused, button('Try again', () => go('explore', walk.key))))]; if (!o) return [loading()];
  const m = o.measures.find((x) => x.id === walk.measure) ?? o.measures[0]; const any = m && o.parts.some((p) => (p.weights[m.id] ?? 0) > 0);
  const body = o.key === 'machine' ? worlds(o) : o.parts.length === 0 ? null : walk.list || !any ? list(o, m) : territory(o, m);
  return [
    h('div', { class: 'walked' }, way(), search()), walk.refused && note('bad', 'bad', h('p', {}, walk.refused)),
    h('header', { class: 'object-head', 'data-busy': walk.busy }, road(o), h('div', { class: 'object-name' }, mark(o), h('div', {}, h('h1', { id: 'title', tabindex: -1 }, o.name), h('p', {}, o.what, o.counting && h('span', { class: 'counting', role: 'status' }, 'Still counting'))),
      body && o.key !== 'machine' && h('div', { class: 'object-acts' }, o.measures.length > 1 && h('div', { class: 'segments', role: 'group', 'aria-label': 'Size by' }, o.measures.map((x) => h('button', { type: 'button', key: x.id, 'aria-pressed': String(x.id === m.id), onclick: () => { walk.measure = x.id; redraw(); } }, x.name))),
        any && h('div', { class: 'segments', role: 'group', 'aria-label': 'Drawn as' }, [[false, 'Map'], [true, 'List']].map(([l, t]) => h('button', { type: 'button', key: t, 'aria-pressed': String(walk.list === l), onclick: () => { walk.list = l; redraw(); } }, t)))))),
    h('div', { class: 'object', 'data-leaf': !body }, body && h('div', { class: 'object-body' }, body), facts(o)), doors(o),
    o.kind === 'none' && h('p', {}, h('a', { class: 'button', href: hrefOf('explore') }, 'Start again from this Mac')), o.notes.length > 0 && h('div', { class: 'object-notes' }, o.notes.map((n) => h('p', { key: n }, n))),
  ];
};
