// THE TEXT OF A DOCUMENT OR OF A PRESENTATION, read into blocks, and blocks written as text again. No input, no output and no
// other module: the page of the console reads this very file, so that what a person sees there is what Peer makes.
//
// Reading what was written gives the same blocks: `test/blocks` tries it on thousands of them.

// → [{ text, bold, italic, code, strike, link }]. A star or an underscore that closes nothing is itself.
const MARKS = [[/^`([^`]+)`/, (m) => [{ text: m[1], code: true }]], [/^\[((?:\\.|[^\\\]])+)\]\(([^()\s]+(?:\([^()\s]*\)[^()\s]*)*)\)/, (m, on) => inline(m[1], { ...on, link: m[2] })],
  [/^\*\*\*(?=[^\s*])((?:\\.|[^\\*])*)\*\*\*(?!\*)/, (m, on) => (/\s$/.test(m[1]) ? null : inline(m[1], { ...on, bold: true, italic: true }))],
  [/^(\*\*|__)(?=\S)((?:\\[\s\S]|[^\\])*?(?:\\\S|[^\s\\]))\1/, (m, on) => inline(m[2], { ...on, bold: true })], [/^~~(?=\S)((?:\\[\s\S]|[^\\])*?(?:\\\S|[^\s\\]))~~/, (m, on) => inline(m[1], { ...on, strike: true })],
  [/^\*(?=[^\s*])((?:\\.|[^\\*])*)\*(?!\*)/, (m, on) => (/\s$/.test(m[1]) ? null : inline(m[1], { ...on, italic: true }))], [/^_(?=[^\s_])((?:\\.|[^\\_])*)_(?![\p{L}\p{N}_])/u, (m, on) => (/\s$/.test(m[1]) ? null : inline(m[1], { ...on, italic: true }))]];
export const inline = (text, on = {}) => {
  const runs = []; let plain = ''; const flush = () => { if (plain) runs.push({ ...on, text: plain }); plain = ''; };
  for (let i = 0; i < text.length;) {
    if (text[i] === '\\' && /[\\`*_[\]()#+\-.!|~>:]/.test(text[i + 1] ?? '')) { plain += text[i + 1]; i += 2; continue; }
    const end = text.startsWith('<!--', i) ? text.indexOf('-->', i + 4) : -1; if (end >= 0) { i = end + 3; continue; }
    const inside = text[i] === '_' && /[\p{L}\p{N}]/u.test(text[i - 1] ?? '');
    let found = null; if ('`[*_~'.includes(text[i]) && !inside) for (const [re, make] of MARKS) { const m = text.slice(i).match(re); const made = m && make(m, on); if (made) { found = [m, made]; break; } }
    if (!found) { plain += text[i]; i += 1; continue; }
    flush(); runs.push(...found[1].map((r) => ({ ...on, ...r }))); i += found[0][0].length;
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
  const lines = body.split('\n'); const blocks = [];
  for (let i = 0; i < lines.length;) {
    const l = lines[i]; let m;
    if (l.trim() === '') { i += 1; continue; }
    // A comment on its own is not shown; inside a line, `inline` leaves it out.
    if (/^\s*<!--/.test(l) && (m = lines.findIndex((x, k) => k >= i && x.slice(k === i ? l.indexOf('<!--') + 4 : 0).includes('-->'))) >= 0) { lines[m] = lines[m].slice(lines[m].indexOf('-->', m === i ? l.indexOf('<!--') + 4 : 0) + 3); i = m; continue; }
    if ((m = l.match(/^(#{1,6})\s+(.*?)(?:\s+#+)?\s*$/))) { blocks.push({ type: 'heading', level: m[1].length, text: m[2] }); i += 1; continue; }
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
// "---" between two slides, "# " for the title, "||" alone on a line between two columns, "Notes:" for what is only said.
export const slidesOf = (body) => {
  const slides = []; let slide; let fence = null; let notes = false; const start = () => { slide = { columns: [[]], notes: [] }; slides.push(slide); fence = null; notes = false; }; start();
  for (const l of body.split('\n')) {
    const [, sign] = l.match(/^(```|~~~)/) ?? []; const code = fence !== null; let m;
    if (!code && /^-{3,}\s*$/.test(l)) { start(); continue; }
    if (notes) { slide.notes.push(l); continue; }
    if (sign && !code) fence = sign; else if (code && l.trim() === fence) fence = null;
    if (!code && /^\|\|\s*$/.test(l)) slide.columns.push([]); else if (!code && (m = l.match(/^Notes?\s*:[ \t]*(.*)$/i))) { notes = true; slide.notes.push(m[1]); } else slide.columns.at(-1).push(l);
  }
  return slides.filter((s) => [...s.columns.flat(), ...s.notes].some((l) => l.trim() !== '')).map((s) => {
    const [[first, ...rest], ...right] = s.columns.map((c) => blocksOf(c.join('\n'))); const titled = first?.type === 'heading';
    return { title: titled ? first.text : '', columns: [titled ? rest : [first, ...rest].filter(Boolean), ...right], notes: s.notes.join('\n').trim() };
  });
};
// How a slide is laid out follows from what it holds.
export const layoutOf = (s, i) => (s.columns.length > 1 ? 'columns' : s.columns[0].every((b) => b.type === 'text') && s.columns[0].length <= 1 ? (i === 0 ? 'title' : 'section') : 'content');

// What no reader of the file could make sense of.
export const blockProblems = (blocks, { picture } = {}) => blocks.flatMap((b) => ({
  code: () => (b.open ? ['a block of code is never closed'] : []),
  table: () => b.rows.filter((r) => r.length !== b.head.length).slice(0, 3).map((r) => `the table that starts with "${b.head[0]}" has ${b.head.length} columns, and a line of ${r.length}: "${r[0]}"`),
  picture: () => [...(b.alt ? [] : [`the picture ${b.path} says nothing between its brackets: write what it shows`]), ...(picture?.(b.path) ? [] : [`there is no png or jpg picture ${b.path}`])],
}[b.type]?.() ?? []));
// An address that a click may follow. The model may write any other one: it becomes text.
export const address = (link) => (/^(https?:\/\/|mailto:)[^\s]+$/i.test(link ?? '') ? link : null);

// --- writing ----------------------------------------------------------------------------------------
const STYLES = ['link', 'bold', 'strike', 'italic', 'code'];
const same = (a, b) => STYLES.every((k) => (a[k] || undefined) === (b[k] || undefined));
// Neighbours that look the same are one, whoever cut them.
export const joined = (runs) => runs.filter((r) => r.text !== '').reduce((all, r) => { const last = all.at(-1); if (last && same(last, r)) last.text += r.text; else all.push({ text: r.text, ...Object.fromEntries(STYLES.filter((k) => r[k]).map((k) => [k, r[k]])) }); return all; }, []);
const all = (t) => t.replace(/[\\`*_[\]~]|(?<=<)!(?=--)/g, '\\$&');
// Only what would be read as a sign: "snake_case" and "5 * 3" stay as they are.
const light = (t) => t.replace(/\\(?=[\\`*_[\]()#+\-.!|~>:]|$)|`|\*(?=\S)|(?<![\p{L}\p{N}])_(?=\S)|\[(?=.*\])|~(?=~)|(?<=<)!(?=--)/gu, '\\$&');
const linked = (t) => t.replace(/[()\s]/g, (c) => ({ '(': '%28', ')': '%29' })[c] ?? '%20');
const written = (runs, [key, ...rest], way) => {
  if (key === undefined) return runs.map((r) => way.escape(r.text)).join('');
  const groups = runs.reduce((g, r) => { const last = g.at(-1); if (last && (last[0][key] || undefined) === (r[key] || undefined)) last.push(r); else g.push([r]); return g; }, []);
  return groups.map((g) => {
    if (!g[0][key]) return written(g, rest, way);
    if (key === 'code') return g.map((r) => (r.text.includes('`') ? way.escape(r.text) : `\`${r.text}\``)).join('');
    // A space just inside a sign would undo it: it goes outside.
    const inside = written(g, rest, way); const [, before, text, after] = inside.match(/^(\s*)([\s\S]*?)(\s*)$/); if (text === '') return inside;
    if (key === 'link') return `${before}[${text.replace(/(?<!\\)\]/g, '\\]')}](${linked(g[0].link)})${after}`;
    const sign = { bold: '**', strike: '~~', italic: way.italic }[key]; return `${before}${sign}${text}${sign}${after}`;
  }).join('');
};
const plainly = (runs) => runs.map((r) => r.text).join('');
const WAYS = [{ escape: light, italic: '*' }, { escape: light, italic: '_' }, { escape: all, italic: '*' }, { escape: all, italic: '_' }];
// Runs → text. Each way is read again before it is taken; when none gives the same runs back, the words stay and the look goes.
export const inlineText = (runs) => {
  const wanted = joined(runs.map((r) => ({ ...r, text: r.text.replace(/\s+/g, ' ') }))); const loose = (rs) => JSON.stringify(joined(rs.flatMap((r) => (r.text.match(/\s+|\S+/g) ?? []).map((t) => (/^\s/.test(t) ? { text: ' ' } : { ...r, text: t })))).map((r) => STYLES.concat('text').map((k) => (k === 'link' && r[k] ? linked(r[k]) : r[k] ?? null))));
  for (const way of WAYS) { const text = written(wanted, STYLES, way); // A star alone in bold would be five stars, which is a new page.
    if (!RULE.test(text) && loose(inline(text)) === loose(wanted)) return text; }
  return all(plainly(wanted));
};
// A line that begins like a list, a title or a quote, and is only words.
const began = (t) => t.replace(/^(\s*)(#{1,6}(?=\s|$)|>|[-*+](?=\s|$)|```|~~~|-{3,}\s*$|\|\||!\[)/, '$1\\$2').replace(/^(\s*\d{1,3})([.)])(?=\s|$)/, '$1\\$2').replace(/^(Notes?\s*):/i, '$1\\:').replace(/^\\\|\|/, '\\|\\|');
const cell = (t) => t.replace(/\s+/g, ' ').trim().replace(/\|/g, '\\|');
const blockText = (b) => ({
  heading: () => `${'#'.repeat(b.level)} ${b.text.trim().replace(/(\s)(#+)$/, '$1\\$2')}`,
  text: () => began(b.text.trim()),
  list: () => { const at = []; return b.items.map((it) => { at.length = it.level + 1; at[it.level] = it.ordered ? (at[it.level] ?? 0) + 1 : 0; return `${'  '.repeat(it.level)}${it.ordered ? `${at[it.level]}.` : '-'} ${it.text.trim()}`; }).join('\n'); },
  table: () => [`| ${b.head.map(cell).join(' | ')} |`, `|${b.head.map((_, i) => ({ center: ':-:', right: '--:' })[b.align?.[i]] ?? '---').join('|')}|`, ...b.rows.map((r) => `| ${b.head.map((_, i) => cell(r[i] ?? '')).join(' | ')} |`)].join('\n'),
  quote: () => b.text.trim().split('\n').map((l) => `> ${l}`.trimEnd()).join('\n'),
  code: () => { const fence = /^```\s*$/m.test(b.text) ? '~~~' : '```'; return `${fence}${b.language ?? ''}\n${b.text}\n${fence}`; },
  picture: () => `![${b.alt}](${b.path})`, rule: () => '---',
}[b.type]());
const isEmpty = (b) => (['text', 'quote'].includes(b.type) && b.text.trim() === '') || (b.type === 'list' && b.items.length === 0);
// Two lists in a row are one.
const whole = (blocks) => blocks.filter((b) => !isEmpty(b)).reduce((all, b) => { const last = all.at(-1); if (b.type === 'list' && last?.type === 'list') last.items = [...last.items, ...b.items]; else all.push({ ...b }); return all; }, []);
export const textOf = (blocks) => { const kept = whole(blocks); return kept.length === 0 ? '' : `${kept.map(blockText).join('\n\n')}\n`; };
// In a presentation, "---" is the next slide: a new page has no meaning there.
export const slidesText = (slides) => slides.map((s) => [`# ${s.title.trim()}`, s.columns.map((c) => textOf(c.filter((b) => b.type !== 'rule'))).join('\n||\n\n').trim(), s.notes.trim() && `Notes: ${s.notes.trim().split('\n').map((l) => (/^-{3,}\s*$/.test(l) ? ` ${l}` : l)).join('\n')}`].filter(Boolean).join('\n\n')).join('\n\n---\n\n').concat('\n');
