// WHERE THINGS STAND ON A SLIDE, and how large its words are. The size follows how many there are, and what cannot fit is said.
// No input and no output: the page of the console draws a slide with this very file, so it shows what the file will show.

import { blockProblems, layoutOf, plainOf, slidesOf } from './blocks.mjs';

export { layoutOf, slidesOf };
export const WIDE = 12_192_000; export const HIGH = 6_858_000; export const EDGE = 640_000; export const PT = 12_700;
export const BODY = { x: EDGE, y: 1_650_000, width: WIDE - 2 * EDGE, height: 4_450_000 }; export const GAP = 400_000; export const HALF = Math.floor((BODY.width - GAP) / 2);
// The titles of a slide that opens a part, and of the others.
export const BIG = { x: 1_000_000, y: 2_000_000, width: WIDE - 2_000_000, height: 1_700_000 }; export const UNDER = { ...BIG, y: 3_800_000, height: 1_100_000 };
export const TITLE = { x: EDGE, y: 420_000, width: WIDE - 2 * EDGE, height: 1_000_000 };

// --- the slides -------------------------------------------------------------------------------------
// Lines of text that a box takes at a size. The width of a letter is that of a common font: a rough measure, on the safe side.
const linesAt = (text, size, width) => Math.max(1, Math.ceil((plainOf(text).length * size * 0.52 * PT) / width));
export const wordsIn = (blocks) => blocks.flatMap((b) => (b.type === 'list' ? b.items.map((it) => ({ text: it.text, level: it.level, bullet: true, ordered: it.ordered })) : ['text', 'quote', 'heading'].includes(b.type) ? [{ text: b.text, level: 0, quote: b.type === 'quote', strong: b.type === 'heading' }] : b.type === 'code' ? b.text.split('\n').map((text) => ({ text, level: 0, code: true })) : []));
export const heightOf = (words, size, width) => words.reduce((h, w) => { const at = size - w.level * 2; return h + (w.code ? 1 : linesAt(w.text, at, width - (w.level + 1) * 340_000)) * at * 1.2 * PT + (w.code ? 0 : 6 * PT); }, 0);
const SIZES = [24, 22, 20, 18, 16, 14];
export const fit = (words, box) => SIZES.find((size) => heightOf(words, size, box.width) <= box.height);
export const tableSize = (t, box) => [18, 16, 14, 12, 11].find((size) => { const wide = widthsOf(t, box.width); return [t.head, ...t.rows].reduce((h, r) => h + Math.max(...r.map((c, i) => linesAt(c, size, (wide[i] ?? wide[0]) - 180_000))) * size * 1.2 * PT + 100_000, 0) <= box.height; });
export const widthsOf = (t, width) => { const long = t.head.map((h, i) => Math.min(40, Math.max(6, ...[h, ...t.rows.map((r) => r[i] ?? '')].map((c) => plainOf(c).length)))); const all = long.reduce((a, b) => a + b, 0); return long.map((n) => Math.floor((n / all) * width)); };
// One column holds words, or one table, or one picture, or words above one of the two.
const split = (blocks) => { const thing = blocks.find((b) => ['table', 'picture'].includes(b.type)); return { thing, words: wordsIn(blocks) }; };
export const boxesFor = (blocks, box) => {
  const { thing, words } = split(blocks); if (!thing) return { words, wordsBox: box };
  if (words.length === 0) return { words, thing, thingBox: box };
  const used = Math.min(box.height * 0.45, heightOf(words, 18, box.width) + 80_000); return { words, wordsBox: { ...box, height: Math.round(used) }, thing, thingBox: { ...box, y: Math.round(box.y + used), height: Math.round(box.height - used) } };
};
export const boxesOf = (s) => (s.columns.length > 1 ? s.columns.map((_, i) => ({ ...BODY, x: BODY.x + i * (HALF + GAP), width: HALF })) : [BODY]);

export const slideProblems = (body, { picture } = {}) => {
  const slides = slidesOf(body); if (slides.length === 0) return ['it holds no slide'];
  return [...(slides.length > 60 ? [`${slides.length} slides, 60 at most`] : []), ...slides.flatMap((s, i) => {
    const wrong = [];
    if (s.title === '') wrong.push('it needs a title: its first line is "# " and what the slide says');
    if (plainOf(s.title).length > 90) wrong.push(`its title has ${plainOf(s.title).length} characters, 90 at most`);
    if (s.columns.length > 2) wrong.push('two columns at most');
    s.columns.forEach((blocks, c) => {
      const things = blocks.filter((b) => ['table', 'picture'].includes(b.type)); if (things.length > 1) { wrong.push('one table or one picture for each column: put the other on another slide'); return; }
      wrong.push(...blockProblems(blocks, { picture })); const box = boxesOf(s)[c] ?? BODY; const { words, wordsBox, thing, thingBox } = boxesFor(blocks, box);
      if (words.length > 0 && !fit(words, wordsBox)) wrong.push('it holds more words than it can show: say less, or make two slides of it');
      if (thing?.type === 'table' && thing.rows.every((r) => r.length === thing.head.length) && !tableSize(thing, thingBox)) wrong.push('its table is too large to be read: keep what matters, or make two slides of it');
    });
    return wrong.map((w) => `slide ${i + 1}: ${w}`);
  })];
};
