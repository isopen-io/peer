// THE TEXT OF A DOCUMENT: Markdown with a few settings on top, read into blocks. Pure functions, no input or output.
// What is not understood is a problem that is said, never a piece that disappears.

import { parse } from 'yaml';

const isMap = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
// "---", settings in YAML, "---", then the text.
export const settingsOf = (text) => {
  const m = text.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n').match(/^\s*---\n([\s\S]*?)\n---[ \t]*(?:\n|$)([\s\S]*)$/); if (!m) return { settings: {}, body: text.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n') };
  try { const settings = parse(m[1], { maxAliasCount: 0 }) ?? {}; return isMap(settings) ? { settings, body: m[2] } : { problem: 'the settings between the two "---" are "name: value" lines' }; } catch (e) { return { problem: `the settings between the two "---" are not YAML: ${e.message.split('\n')[0]}` }; }
};

// → [{ text, bold, italic, code, strike, link }]. A star or an underscore that closes nothing is itself.
const MARKS = [[/^`([^`]+)`/, (m) => [{ text: m[1], code: true }]], [/^\[([^\]]+)\]\(([^()\s]+(?:\([^()\s]*\)[^()\s]*)*)\)/, (m, on) => inline(m[1], { ...on, link: m[2] })],
  [/^(\*\*|__)(?=\S)([\s\S]*?\S)\1/, (m, on) => inline(m[2], { ...on, bold: true })], [/^~~(?=\S)([\s\S]*?\S)~~/, (m, on) => inline(m[1], { ...on, strike: true })],
  [/^\*(?=[^\s*])([^*]*[^\s*])\*(?!\*)/, (m, on) => inline(m[1], { ...on, italic: true })], [/^_(?=[^\s_])([^_]*[^\s_])_(?![\p{L}\p{N}_])/u, (m, on) => inline(m[1], { ...on, italic: true })]];
export const inline = (text, on = {}) => {
  const runs = []; let plain = ''; const flush = () => { if (plain) runs.push({ ...on, text: plain }); plain = ''; };
  for (let i = 0; i < text.length;) {
    if (text[i] === '\\' && /[\\`*_[\]()#+\-.!|~>]/.test(text[i + 1] ?? '')) { plain += text[i + 1]; i += 2; continue; }
    const inside = text[i] === '_' && /[\p{L}\p{N}]/u.test(text[i - 1] ?? '');
    const found = '`[*_~'.includes(text[i]) && !inside && MARKS.map(([re, make]) => [text.slice(i).match(re), make]).find(([m]) => m);
    if (!found) { plain += text[i]; i += 1; continue; }
    flush(); runs.push(...found[1](found[0], on).map((r) => ({ ...on, ...r }))); i += found[0][0].length;
  }
  flush(); return runs;
};
export const plainOf = (text) => inline(text).map((r) => r.text).join('');

const ITEM = /^(\s*)(?:([-*+])|(\d{1,3})[.)])\s+(.*)$/; const RULE = /^ {0,3}(?:-{3,}|\*{3,}|_{3,})\s*$/;
const cells = (line) => line.trim().replace(/^\|/, '').replace(/(?<!\\)\|$/, '').split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'));
const isRow = (l) => l !== undefined && l.includes('|'); const isLine = (l) => l !== undefined && l.includes('-') && l.includes('|') && cells(l).every((c) => /^:?-+:?$/.test(c));
const starts = (lines, i) => /^(#{1,6}\s|```|~~~|>|\s*!\[[^\]]*\]\([^)]+\)\s*$)/.test(lines[i]) || ITEM.test(lines[i]) || RULE.test(lines[i]) || (isRow(lines[i]) && isLine(lines[i + 1]));
// → [{ type: heading|text|list|table|code|quote|picture|rule, … }]
export const blocksOf = (body) => {
  const lines = body.replace(/<!--[\s\S]*?-->/g, '').split('\n'); const blocks = [];
  for (let i = 0; i < lines.length;) {
    const l = lines[i]; let m;
    if (l.trim() === '') { i += 1; continue; }
    if ((m = l.match(/^(#{1,6})\s+(.*?)\s*#*$/))) { blocks.push({ type: 'heading', level: m[1].length, text: m[2] }); i += 1; continue; }
    if ((m = l.match(/^(```|~~~)\s*([\w-]*)\s*$/))) { const end = lines.findIndex((x, k) => k > i && x.trim() === m[1]); const to = end < 0 ? lines.length : end; blocks.push({ type: 'code', language: m[2], text: lines.slice(i + 1, to).join('\n'), ...(end < 0 ? { open: true } : {}) }); i = to + 1; continue; }
    if (RULE.test(l)) { blocks.push({ type: 'rule' }); i += 1; continue; }
    if ((m = l.match(/^\s*!\[([^\]]*)\]\(([^)]+)\)\s*$/))) { blocks.push({ type: 'picture', alt: m[1].trim(), path: m[2].trim() }); i += 1; continue; }
    if (isRow(l) && isLine(lines[i + 1])) {
      const align = cells(lines[i + 1]).map((c) => (/^:.*:$/.test(c) ? 'center' : c.endsWith(':') ? 'right' : 'left')); const rows = []; let k = i + 2;
      while (isRow(lines[k]) && lines[k].trim() !== '') { rows.push(cells(lines[k])); k += 1; }
      blocks.push({ type: 'table', head: cells(l), align, rows }); i = k; continue;
    }
    if (l.startsWith('>')) { const said = []; while (i < lines.length && lines[i].startsWith('>')) { said.push(lines[i].replace(/^>\s?/, '')); i += 1; } blocks.push({ type: 'quote', text: said.join('\n').trim() }); continue; }
    if (ITEM.test(l)) {
      const items = []; const steps = [];
      while (i < lines.length) {
        const it = lines[i].match(ITEM);
        if (it && !RULE.test(lines[i])) { const at = it[1].replace(/\t/g, '    ').length; while (steps.length > 0 && at < steps.at(-1)) steps.pop(); if (steps.length === 0 || at > steps.at(-1)) steps.push(at); items.push({ level: Math.min(steps.length - 1, 3), ordered: it[3] !== undefined, text: it[4] }); i += 1; } else if (lines[i].trim() !== '' && /^\s+/.test(lines[i])) { items.at(-1).text += ` ${lines[i].trim()}`; i += 1; } else if (lines[i].trim() === '' && ITEM.test(lines[i + 1] ?? '')) i += 1; else break;
      }
      blocks.push({ type: 'list', items }); continue;
    }
    const said = [l.trim()]; i += 1; while (i < lines.length && lines[i].trim() !== '' && !starts(lines, i)) { said.push(lines[i].trim()); i += 1; }
    blocks.push({ type: 'text', text: said.join(' ') });
  }
  return blocks;
};
// What no reader of the file could make sense of.
export const blockProblems = (blocks, { picture } = {}) => blocks.flatMap((b) => ({
  code: () => (b.open ? ['a block of code is never closed'] : []),
  table: () => b.rows.filter((r) => r.length !== b.head.length).slice(0, 3).map((r) => `the table that starts with "${b.head[0]}" has ${b.head.length} columns, and a line of ${r.length}: "${r[0]}"`),
  picture: () => [...(b.alt ? [] : [`the picture ${b.path} says nothing between its brackets: write what it shows`]), ...(picture?.(b.path) ? [] : [`there is no png or jpg picture ${b.path}`])],
}[b.type]?.() ?? []));
// An address that a click may follow. The model may write any other one: it becomes text.
export const address = (link) => (/^(https?:\/\/|mailto:)[^\s]+$/i.test(link ?? '') ? link : null);
