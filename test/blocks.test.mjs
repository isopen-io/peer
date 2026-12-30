// What the page writes is what Peer reads: blocks written as text and read again are the same blocks, whatever they hold.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { blocksOf, inline, inlineText, joined, slidesOf, slidesText, textOf } from '../src/office/blocks.mjs';

// The same draws at each run: a failure can be played again.
const dice = (seed) => { let s = seed; const next = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; }; return { one: (l) => l[Math.floor(next() * l.length)], many: (from, to, make) => Array.from({ length: from + Math.floor(next() * (to - from + 1)) }, make), chance: (p) => next() < p }; };
const WORDS = ['price', 'été', 'snake_case', '5 * 3', '*', '**', '_', '__init__', '`', '[x]', '](', '~~', '#1', 'C#', '1.', '- no', '\\', 'a|b', '|', '||', 'Notes:', '---', '> 3', '!', '![a](b)', '<!-- hi -->', '<b>', '12)', 'https://a.example/x_(y)', '日本', '👍🏽', '*a*', '_b_', '"q"', '&amp;'];
const LINKS = ['https://a.example', 'https://a.example/x_(y)?a=1&b=2', 'mailto:a@example.org'];
const runsBy = (d) => joined(d.many(1, 4, () => { const r = { text: d.many(1, 3, () => d.one(WORDS)).join(' ') + (d.chance(0.5) ? ' ' : '') }; if (d.chance(0.12)) return { ...r, code: true, text: r.text.replaceAll('`', "'").trim() || 'x' }; for (const k of ['bold', 'italic', 'strike']) if (d.chance(0.25)) r[k] = true; if (d.chance(0.12)) r.link = d.one(LINKS); return r; }));
const lineBy = (d) => { const runs = runsBy(d); runs[0].text = runs[0].text.trimStart(); runs[runs.length - 1].text = runs.at(-1).text.trimEnd(); return runs.filter((r) => r.text !== '').length ? runs.filter((r) => r.text !== '') : [{ text: 'x' }]; };
const words = (runs) => runs.map((r) => r.text).join('').replace(/\s+/g, ' ').trim();
const looks = (runs) => JSON.stringify(joined(runs.flatMap((r) => (r.text.match(/\s+|\S+/g) ?? []).map((t) => (/^\s/.test(t) ? { text: ' ' } : { ...r, text: t })))));

test('words and their look, written then read, are the same', () => {
  let plain = 0;
  for (let i = 0; i < 6000; i += 1) {
    const runs = lineBy(dice(i + 1)); const text = inlineText(runs); const back = inline(text);
    assert.equal(words(back), words(runs), `the words of draw ${i}: ${text}`); if (looks(back.map((r) => ({ ...r, ...(r.link ? { link: r.link.replaceAll('%28', '(').replaceAll('%29', ')') } : {}) }))) !== looks(runs)) plain += 1;
  }
  // When two signs cannot stand together, the words are kept and the look is lost. That stays rare, on words made to trouble it.
  assert.ok(plain < 180, `${plain} of 6000 lost their look`);
});
test('what people write every day keeps its look, and is written as they would', () => {
  for (const [runs, text] of [
    [[{ text: 'a ' }, { text: 'bold', bold: true }, { text: ' word' }], 'a **bold** word'], [[{ text: 'x', bold: true, italic: true }], '***x***'], [[{ text: 'w' }, { text: 'or', italic: true }, { text: 'd' }], 'w*or*d'],
    [[{ text: 'bold ', bold: true }, { text: 'after' }], '**bold** after'], [[{ text: 'see ' }, { text: 'the page', link: 'https://a.example' }], 'see [the page](https://a.example)'], [[{ text: 'snake_case, 5 * 3 and C#' }], 'snake_case, 5 * 3 and C#'],
    [[{ text: 'all ', bold: true }, { text: 'of', bold: true, italic: true }, { text: ' it', bold: true }], '**all *of* it**'], [[{ text: 'a*b', code: true }], '`a*b`'],
  ]) { const wrote = inlineText(runs); assert.equal(looks(inline(wrote)), looks(runs), wrote); assert.equal(wrote, text); }
  assert.deepEqual(inline('***both***'), [{ text: 'both', bold: true, italic: true }].map((r) => ({ ...r }))); assert.deepEqual(blocksOf('# C#'), [{ type: 'heading', level: 1, text: 'C#' }]); assert.deepEqual(blocksOf('## Title ##'), [{ type: 'heading', level: 2, text: 'Title' }]);
});
const blockBy = (d) => {
  const text = () => inlineText(lineBy(d)); const type = d.one(['heading', 'text', 'text', 'list', 'table', 'quote', 'code', 'picture', 'rule']);
  if (type === 'heading') return { type, level: d.one([1, 2, 3]), text: text() }; if (type === 'text') return { type, text: text() }; if (type === 'rule') return { type };
  if (type === 'list') { let level = 0; return { type, items: d.many(1, 6, () => 0).map((_, i) => { level = i === 0 ? 0 : Math.min(3, d.one([0, level, level, level + 1])); return { level, ordered: d.chance(0.4), text: text() }; }) }; }
  if (type === 'table') { const n = d.one([1, 2, 3]); return { type, head: Array.from({ length: n }, text), align: Array.from({ length: n }, () => d.one(['left', 'right', 'center'])), rows: d.many(1, 4, () => Array.from({ length: n }, text)) }; }
  if (type === 'quote') return { type, text: d.many(1, 2, text).join('\n') }; if (type === 'picture') return { type, alt: d.one(['a cat', 'the plan (2027)']), path: 'pictures/a-1.png' };
  return { type, language: d.one(['', 'sh', 'c-sharp']), text: d.many(1, 4, () => d.one(['npm test', '---', '', '  # no title', '|| echo', '~~~', 'Notes: x'])).join('\n') };
};
// Two lists in a row are one, as on the page.
const meaning = (blocks) => blocks.reduce((all, b) => { const last = all.at(-1); if (b.type === 'list' && last?.type === 'list') last.items.push(...b.items); else all.push(structuredClone(b)); return all; }, []).map((b) => ({ ...b, ...(b.text !== undefined && b.type !== 'code' ? { text: b.text.split('\n').map((t) => looks(inline(t))) } : {}), ...(b.items ? { items: b.items.map((i) => ({ ...i, text: looks(inline(i.text)) })) } : {}), ...(b.head ? { head: b.head.map((c) => looks(inline(c))), rows: b.rows.map((r) => r.map((c) => looks(inline(c)))) } : {}) }));
test('blocks written as text, then read, are the same blocks', () => {
  for (let i = 0; i < 4000; i += 1) { const d = dice(i + 90_001); const blocks = d.many(1, 6, () => blockBy(d)); const text = textOf(blocks); assert.deepEqual(meaning(blocksOf(text)), meaning(blocks), `draw ${i}:\n${text}`); assert.equal(textOf(blocksOf(text)), text, `draw ${i}, written twice`); }
});
test('slides written as text, then read, are the same slides', () => {
  for (let i = 0; i < 2500; i += 1) {
    const d = dice(i + 500_001); const column = () => d.many(0, 3, () => blockBy(d)).filter((b) => b.type !== 'rule');
    const slides = d.many(1, 4, () => ({ title: inlineText(lineBy(d)), columns: d.chance(0.3) ? [column(), column()] : [column()], notes: d.one(['', 'Say it slowly', 'One\n---\nTwo', 'Notes: again']) })); const text = slidesText(slides); const back = slidesOf(text);
    const of = (all) => all.map((s) => ({ title: looks(inline(s.title)), columns: s.columns.map(meaning), notes: s.notes.replace(/^ +(?=-)/gm, '').replace(/^Notes: /, '') })); assert.deepEqual(of(back), of(slides), `draw ${i}:\n${text}`);
  }
});
