// A presentation: the slides on the left, and the one that is open as the file will show it. Where things stand and how large
// the words are comes from slides.mjs, the very file that makes the PowerPoint.
import { inline, inlineText, plainOf, slidesText } from './blocks.mjs';
import { blocksFrom, lineOf, linesFrom, newTable } from './lines.mjs';
import { BIG, BODY, boxesFor, boxesOf, EDGE, fit, HIGH, layoutOf, slidesOf, tableSize, TITLE, UNDER, WIDE, widthsOf } from './slides.mjs';
import { askLink, bar } from './bar.js';
import { arrows, h, patch } from './dom.js';
import { icon } from './icons.js';
import { drawn, rich } from './rich.js';
import { coloured } from './write-text.js';

const opened = (body) => { const all = slidesOf(body).map((s) => ({ title: [lineOf('text', inline(s.title))], columns: s.columns.map(linesFrom), notes: s.notes ?? '' })); return all.length > 0 ? all : [fresh('title')]; };
const closed = (s) => ({ title: inlineText(s.title[0].runs), columns: s.columns.map(blocksFrom), notes: s.notes });
const fresh = (kind) => ({ title: [lineOf()], columns: { title: [[lineOf()]], points: [[lineOf('item')]], columns: [[lineOf('item')], [lineOf('item')]], table: [[newTable()]] }[kind], notes: '' });
const NEW = [['points', 'bullets', 'Points'], ['columns', 'columns', 'Columns'], ['table', 'table', 'Table'], ['title', 'slides', 'Title']];

const place = (node, { x, y, width, height }) => { for (const [k, v, of] of [['left', x, WIDE], ['top', y, HIGH], ['width', width, WIDE], ['height', height, HIGH]]) node.style[k] = `${(v / of) * 100}%`; };
const div = (name, ...inside) => { const n = document.createElement('div'); n.className = name; n.append(...inside); return n; };
// Puts what a slide holds where the file will, at its sizes. A list that has no word yet is one all the same.
const arrange = (node, slide, i, { title, columns, about, number }) => {
  const shut = closed(slide); const kind = shut.columns.length === 1 && slide.columns[0].some((l) => l.kind !== 'text') ? 'content' : layoutOf(shut, i); const large = ['title', 'section'].includes(kind); node.dataset.layout = kind;
  place(title, large ? BIG : TITLE); title.style.setProperty('--size', { title: 44, section: 38 }[kind] ?? 30); const boxes = boxesOf(shut);
  columns.forEach((column, c) => {
    const box = large ? UNDER : boxes[c] ?? BODY; const { words, wordsBox, thing, thingBox } = boxesFor(shut.columns[c], box); place(column, box); column.style.setProperty('--size', large ? 22 : words.length > 0 ? fit(words, wordsBox ?? box) ?? 14 : 24);
    const table = column.querySelector('table'); const from = thing ? ((thingBox.y - box.y) / box.height) * 100 : 0; for (const n of column.querySelectorAll('table, figure')) { n.style.top = `${from}%`; if (n !== table) n.style.height = `${100 - from}%`; }
    if (table && thing?.type === 'table') { table.style.setProperty('--size', tableSize(thing, thingBox) ?? 11); const wide = widthsOf(thing, 100_000); [...table.rows[0].cells].forEach((cell, k) => { cell.style.width = `${wide[k] / 1000}%`; }); }
  });
  about.hidden = kind !== 'title'; place(about, { ...UNDER, y: UNDER.y + (plainOf(shut.columns[0][0]?.text ?? '') ? 480_000 : 0) }); number.hidden = large; place(number, { x: WIDE - EDGE - 900_000, y: HIGH - 480_000, width: 900_000, height: 300_000 });
};
const frame = (slide, i, settings) => {
  const title = div('slide-title'); const columns = slide.columns.map(() => div('slide-words')); const about = div('slide-about', [settings.author, settings.date].filter(Boolean).join(' · ')); const number = div('slide-number', String(i + 1));
  const node = div('slide', div('slide-in', title, ...columns, about, number)); coloured(node, settings); node.lang = typeof settings.language === 'string' ? settings.language : 'en'; return { node, title, columns, about, number };
};
// A slide that is only looked at.
const picture = (slide, i, settings) => { const f = frame(slide, i, settings); for (const [n, l] of [[f.title, slide.title], ...f.columns.map((c, k) => [c, slide.columns[k]])]) { n.classList.add('rich'); n.append(...drawn(l)); } arrange(f.node, slide, i, f); return f.node; };

// The whole screen, one slide after the other.
const play = (slides, from, settings) => {
  let i = from; const node = document.createElement('dialog'); node.className = 'play'; node.setAttribute('aria-label', 'Presentation'); const show = () => { const s = picture(slides[i], i, settings); s.setAttribute('role', 'img'); s.setAttribute('aria-label', `Slide ${i + 1} of ${slides.length}: ${plainOf(closed(slides[i]).title)}. ${s.innerText}`); node.replaceChildren(s); };
  const to = (by) => { const n = i + by; if (n >= slides.length) { node.close(); return; } i = Math.max(0, n); show(); };
  node.onkeydown = (e) => { const by = { ArrowRight: 1, ArrowDown: 1, PageDown: 1, ' ': 1, Enter: 1, ArrowLeft: -1, ArrowUp: -1, PageUp: -1, Backspace: -1, Home: -slides.length }[e.key]; if (by) { e.preventDefault(); to(by); } }; node.onclick = (e) => to(e.clientX < innerWidth / 4 ? -1 : 1);
  node.onclose = () => { node.remove(); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); }; document.body.append(node); show(); node.showModal(); node.requestFullscreen?.().catch(() => { /* the window is enough */ });
  document.addEventListener('fullscreenchange', function gone() { if (!document.fullscreenElement) { document.removeEventListener('fullscreenchange', gone); if (node.open) node.close(); } });
};

export const writeSlides = (node, { open, still, changed }) => {
  let { settings } = open; let slides = opened(open.body); let at = 0; let gone = null; let now = null; let tools = null; const seen = new Map();
  const buttons = div('bar'); const list = div('thumbs'); const stage = div('stage'); const under = div('under-slide'); const right = div('slide-side', stage, under); node.classList.add('write-slides'); if (!still) node.append(buttons); node.append(div('slides', list, right));
  const wrote = () => { changed(); thumbs(); below(); };
  // The one that is open is built once, and what it holds moves as it is written.
  const mount = () => {
    const slide = slides[at]; const f = frame(slide, at, settings); now = { ...f, slide }; stage.replaceChildren(f.node); const again = () => { if (now?.slide === slide && now.texts) arrange(f.node, slide, at, f); };
    const text = (n, lines, label, more, keep) => rich(n, { lines, label, still, askLink, drew: () => queueMicrotask(again), ...more, changed: () => { keep(now.texts.get(n).lines()); again(); wrote(); } }); now.texts = new Map();
    now.texts.set(f.title, text(f.title, slide.title, `Title of slide ${at + 1}`, { only: ['text'], alone: () => now.texts.get(f.columns[0]).focus(), placeholder: still ? '' : 'Say it in one line' }, (l) => { slide.title = l; }));
    f.columns.forEach((c, k) => now.texts.set(c, text(c, slide.columns[k], `${f.columns.length > 1 ? ['Left', 'Right'][k] ?? 'Next' : ''} words of slide ${at + 1}`.trim(), { only: ['text', 'item', 'quote', 'code', 'table', 'heading'], placeholder: still ? '' : 'What there is to say' }, (l) => { slide.columns[k] = l; }))); again();
  };
  const go = (i, focus = false) => { at = Math.max(0, Math.min(slides.length - 1, i)); mount(); thumbs(); below(); if (focus) list.querySelector('[aria-current]')?.focus(); };
  const change = (next, i, focus) => { slides = next; changed(); go(i, focus); };
  const add = (kind) => { gone = null; change([...slides.slice(0, at + 1), fresh(kind), ...slides.slice(at + 1)], at + 1); now.texts.get(now.title).focus(); };
  const copy = () => change([...slides.slice(0, at + 1), structuredClone(slides[at]), ...slides.slice(at + 1)], at + 1, true);
  const remove = () => { gone = { slide: slides[at], at }; const left = slides.filter((_, i) => i !== at); change(left.length > 0 ? left : [fresh('title')], Math.min(at, left.length - 1), true); };
  const move = (from, to) => { if (to < 0 || to >= slides.length || to === from) return; const left = slides.filter((_, i) => i !== from); change([...left.slice(0, to), slides[from], ...left.slice(to)], to, true); };
  const columns = () => { const s = slides[at]; if (s.columns.length > 1) s.columns = [[...s.columns[0], ...s.columns.slice(1).flat()].filter((l, i, all) => all.length === 1 || l.kind === 'table' || l.kind === 'picture' || l.runs?.length > 0)]; else s.columns = [s.columns[0], [lineOf('item')]]; if (s.columns[0].length === 0) s.columns[0] = [lineOf('item')]; mount(); wrote(); };

  const thumb = (s, i) => {
    const key = JSON.stringify([closed(s), i, settings]); if (!seen.has(key)) seen.set(key, picture(s, i, settings)); const name = plainOf(closed(s).title) || 'Without a title';
    return h('li', { key: i, 'data-over': undefined, ondragover: (e) => { if (!still) e.preventDefault(); }, ondrop: (e) => { e.preventDefault(); const from = Number(e.dataTransfer.getData('text/x-slide') || NaN); if (Number.isInteger(from)) move(from, i); } },
      h('button', { type: 'button', class: 'thumb', 'data-entry': '', draggable: still ? undefined : 'true', 'aria-current': i === at ? 'true' : undefined, 'aria-label': `Slide ${i + 1}: ${name}`, onclick: () => { if (i !== at) go(i); }, ondragstart: (e) => { e.dataTransfer.setData('text/x-slide', String(i)); e.dataTransfer.effectAllowed = 'move'; },
        onkeydown: (e) => { if (still) return; if (e.altKey && /^Arrow(Up|Down)$/.test(e.key)) { e.preventDefault(); e.stopPropagation(); move(i, i + (e.key === 'ArrowUp' ? -1 : 1)); } else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); if (i !== at) go(i); remove(); } } },
      h('span', { class: 'thumb-number', 'aria-hidden': 'true' }, i + 1), h('span', { class: 'thumb-picture', key, 'aria-hidden': 'true', born: (n) => n.append(seen.get(key).cloneNode(true)) })));
  };
  const thumbs = () => {
    if (seen.size > 400) seen.clear();
    patch(list, [h('ol', { role: 'list', key: 'list', onkeydown: (e) => { arrows(e); const i = [...list.querySelectorAll('.thumb')].indexOf(document.activeElement); if (i >= 0 && i !== at && /^(Arrow|Home|End)/.test(e.key)) go(i, true); } }, slides.map(thumb)),
      !still && h('div', { class: 'new-slide', key: 'new' }, h('span', { class: 'soft small' }, 'New slide'), h('div', { class: 'tools' }, NEW.map(([kind, name, label]) => h('button', { type: 'button', key: kind, class: 'quiet worded', 'aria-label': `New slide: ${label}`, onclick: () => add(kind) }, icon(name), label))), gone && h('button', { type: 'button', class: 'quiet worded', onclick: () => { const back = gone; gone = null; change([...slides.slice(0, back.at), back.slide, ...slides.slice(back.at)], back.at, true); } }, icon('undo'), `Bring slide ${gone.at + 1} back`))]);
  };
  const full = () => { const s = closed(slides[at]); if (['title', 'section'].includes(now.node.dataset.layout)) return false; return s.columns.some((blocks, c) => { const { words, wordsBox, thing, thingBox } = boxesFor(blocks, boxesOf(s)[c] ?? BODY); return (words.length > 0 && !fit(words, wordsBox)) || (thing?.type === 'table' && !tableSize(thing, thingBox)); }); };
  const below = () => patch(under, [
    full() && h('p', { class: 'too-much', role: 'status', key: 'full' }, icon('alert'), 'It holds more than it can show: say less, or make two slides of it.'),
    h('div', { class: 'row slide-does', key: 'does' }, h('span', { class: 'soft small' }, `Slide ${at + 1} of ${slides.length}`), h('span', { class: 'grow' }), !still && [h('button', { type: 'button', class: 'quiet', key: 'columns', 'aria-pressed': slides[at].columns.length > 1 ? 'true' : 'false', title: 'Two columns', 'aria-label': 'Two columns', onclick: columns }, icon('columns')), h('button', { type: 'button', class: 'quiet', key: 'up', title: 'Move it up, Alt+↑ on the list', 'aria-label': 'Move the slide up', disabled: at === 0, onclick: () => move(at, at - 1) }, icon('up')),
      h('button', { type: 'button', class: 'quiet', key: 'down', title: 'Move it down, Alt+↓ on the list', 'aria-label': 'Move the slide down', disabled: at === slides.length - 1, onclick: () => move(at, at + 1) }, icon('below')), h('button', { type: 'button', class: 'quiet', key: 'copy', title: 'Copy the slide', 'aria-label': 'Copy the slide', onclick: copy }, icon('copy')), h('button', { type: 'button', class: 'quiet', key: 'remove', title: 'Remove the slide', 'aria-label': 'Remove the slide', onclick: remove }, icon('trash'))],
      h('button', { type: 'button', key: 'play', onclick: () => play(slides, at, settings) }, icon('play'), 'Show')),
    h('label', { class: 'notes', key: `notes ${at} ${slides.length}` }, h('span', { class: 'soft small' }, 'Notes, for who speaks'), h('textarea', { rows: 2, readonly: still, value: slides[at].notes, placeholder: still ? '' : 'What to say here, that is not on the slide', oninput: (e) => { slides[at].notes = e.target.value; changed(); } }))]);
  mount(); thumbs(); below(); if (!still) tools = bar(buttons, { kinds: ['text', 'heading1', 'quote', 'code', 'bullets', 'numbers'], rule: false });
  return {
    pieces: () => ({ settings, body: slidesText(slides.map(closed)) }), focus: () => now.texts.get(now.title).focus(),
    put: (next) => { ({ settings } = next); seen.clear(); const was = slides.map((s) => JSON.stringify(closed(s))); slides = opened(next.body); const i = Math.min(at, slides.length - 1); if (i === at && was[at] === JSON.stringify(closed(slides[at]))) { slides[at] = now.slide; coloured(now.node, settings); now.about.textContent = [settings.author, settings.date].filter(Boolean).join(' · '); thumbs(); below(); } else go(i); },
    end: () => tools?.end(),
  };
};
