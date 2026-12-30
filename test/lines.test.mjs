// What a key does to a text, decided without a screen: nothing that somebody wrote is lost but what they erased.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { blocksOf, textOf } from '../src/office/blocks.mjs';
import { back, blocksFrom, edge, enter, erase, forward, fromHtml, fromText, hasWords, indented, inserted, lineOf, linesFrom, lookAt, looksOf, newTable, nextCell, quick, sizeAt, styled, tabled, textIn, turned, typedAt } from '../src/office/lines.mjs';

const of = (text) => linesFrom(blocksOf(text)); const md = (lines) => textOf(blocksFrom(lines)); const at = (line, n, cell) => ({ line, at: n, ...(cell ? { cell } : {}) });
const TEXT = '# Title\n\nSome **bold** words.\n\n- One\n  - Two\n- Three\n\n> Said\n> twice\n\n```sh\na\nb\n```\n\n| A | B |\n|---|--:|\n| 1 | 2 |\n\n---\n\nEnd\n';

test('a text becomes lines and comes back as it was', () => { assert.equal(md(of(TEXT)), TEXT); assert.deepEqual(of('').map((l) => l.kind), ['text']); assert.equal(md(of('')), ''); });
test('Enter splits a line, leaves a list, a quote and a code, and goes down in a table', () => {
  const go = (text, p) => { const r = enter(of(text), p); return [md(r.lines), r.at]; };
  assert.deepEqual(go('ab **cd**', at(0, 4)), ['ab **c**\n\n**d**\n', at(1, 0)]); assert.deepEqual(go('# Title', at(0, 5)), ['# Title\n', at(1, 0)]); assert.deepEqual(go('# Title', at(0, 0)), ['# Title\n', at(1, 0)]);
  assert.deepEqual(go('- one', at(0, 1)), ['- o\n- ne\n', at(1, 0)]); const twice = enter(enter(of('- one'), at(0, 3)).lines, at(1, 0)); assert.deepEqual(twice.lines.map((l) => l.kind), ['item', 'text']);
  assert.deepEqual(enter([lineOf('item', [{ text: 'a' }]), lineOf('item', [], { level: 1 })], at(1, 0)).lines[1].level, 0); assert.deepEqual(go('```\nab\n```', at(0, 1)), ['```\na\nb\n```\n', at(0, 2)]);
  const out = enter([lineOf('code', [{ text: 'a\n' }])], at(0, 2)); assert.deepEqual(out.lines.map((l) => [l.kind, textIn(l.runs)]), [['code', 'a'], ['text', '']]);
  const table = of('| A | B |\n|---|---|\n| 1 | 2 |'); assert.deepEqual(enter(table, at(0, 1, [0, 1])).at, at(0, 0, [1, 1])); assert.equal(enter(table, at(0, 1, [1, 1])).lines[0].rows.length, 3);
});
test('Backspace at the start undoes the kind, then joins the line above; Delete joins the one below', () => {
  const go = (text, line, f = back) => { const lines = of(text); const r = f(lines, f === back ? edge(lines, line) : edge(lines, line, true)); return r && [md(r.lines), r.at]; };
  assert.deepEqual(go('a\n\nb', 1), ['ab\n', at(0, 1)]); assert.deepEqual(go('- a\n- b', 1), ['- a\n\nb\n', at(1, 0)]); assert.deepEqual(go('- a\n  - b', 1), ['- a\n- b\n', at(1, 0)]); assert.deepEqual(go('# a', 0), ['a\n', at(0, 0)]); assert.equal(go('a', 0), null);
  assert.deepEqual(go('a\n\n---\n\nb', 2), ['a\n\nb\n', at(1, 0)]); assert.deepEqual(go('| A | B |\n|---|---|\n| 1 | 23 |\n\nb', 1)[1], at(0, 2, [1, 1])); assert.deepEqual(go('a\n\nb', 0, forward), ['ab\n', at(0, 1)]); assert.equal(go('a\n\nb', 1, forward), null); assert.deepEqual(go('a\n\n---\n\nb', 0, forward)[0], 'a\n\nb\n');
});
test('erasing across lines joins what is left, and never cuts a table in two', () => {
  const lines = of(TEXT); assert.equal(md(erase(lines, at(0, 2), at(1, 7)).lines).split('\n\n')[0], '# Ti**ld** words.'); assert.deepEqual(erase(lines, at(1, 7), at(0, 2)), erase(lines, at(0, 2), at(1, 7)));
  const upTo = lines.findIndex((l) => l.kind === 'table'); assert.match(md(erase(lines, at(1, 4), at(upTo, 1, [1, 0])).lines), /Some\n\n\| A \| B \|/); assert.deepEqual(erase(lines, edge(lines, 0), edge(lines, lines.length - 1, true)).lines, [{ kind: 'text', runs: [] }], 'nothing is left of the title either');
  assert.match(md(erase(lines, at(upTo, 0, [0, 1]), at(upTo, 1, [1, 1])).lines), /\| A \| {2}\|\n\|---\|--:\|\n\| 1 \| {2}\|/);
});
test('a look is put on words and taken off, across lines and cells; what is typed takes the look before it', () => {
  const lines = of('one two\n\nthree'); const bold = styled(lines, at(0, 4), at(1, 2), 'bold'); assert.equal(md(bold), 'one **two**\n\n**th**ree\n'); assert.equal(md(styled(bold, at(1, 2), at(0, 4), 'bold')), 'one two\n\nthree\n'); assert.equal(looksOf(bold, at(0, 4), at(0, 7)).bold, true); assert.equal(looksOf(bold, at(0, 0), at(0, 7)).bold, false);
  assert.equal(md(styled(lines, at(0, 0), at(0, 3), 'link', 'https://a.example')), '[one](https://a.example) two\n\nthree\n'); assert.equal(lookAt(bold, at(0, 5)).bold, true); assert.equal(md(typedAt(bold, at(0, 7), '!').lines), 'one **two!**\n\n**th**ree\n'); assert.equal(md(typedAt(bold, at(0, 7), '!', { bold: false }).lines), 'one **two**!\n\n**th**ree\n');
  const table = of('| A | B |\n|---|---|\n| 1 | 2 |'); assert.match(md(styled(table, at(0, 0, [0, 1]), at(0, 1, [1, 0]), 'italic')), /\| A \| \*B\* \|\n\|---\|---\|\n\| \*1\* \| 2 \|/); assert.equal(md(styled(of('```\na\n```'), at(0, 0), at(0, 1), 'bold')), '```\na\n```\n');
});
test('a line turns into another kind and keeps its words; a list goes in by one step at a time', () => {
  const lines = of('a **b**\n\nc'); assert.equal(md(turned(lines, at(0, 0), at(1, 0), 'item', { ordered: true })), '1. a **b**\n2. c\n'); assert.equal(md(turned(lines, at(0, 0), at(0, 0), 'heading', { level: 2 })), '## a **b**\n\nc\n'); assert.equal(md(turned(lines, at(0, 0), at(0, 0), 'code')), '```\na b\n```\n\nc\n');
  const list = of('- a\n- b'); assert.equal(md(indented(list, at(0, 0), at(1, 0), 1)), '- a\n  - b\n'.replace('- a\n  - b', '- a\n  - b')); assert.deepEqual(indented(list, at(0, 0), at(0, 0), 1).map((l) => l.level), [0, 0]); assert.deepEqual(indented(of('- a\n  - b'), at(1, 0), at(1, 0), 1).map((l) => l.level), [0, 1]);
  assert.deepEqual(['-', '1.', '##', '>', '```', 'x'].map((t) => quick([lineOf('text', [{ text: t }])], at(0, t.length))?.lines[0].kind ?? null), ['item', 'item', 'heading', 'quote', 'code', null]); assert.equal(quick([lineOf('heading', [{ text: '##' }])], at(0, 2)).lines[0].level, 2); assert.equal(quick([lineOf('heading', [{ text: '-' }])], at(0, 1)), null);
});
test('a table grows, shrinks and lines up its columns, and keeps a head and a row', () => {
  const lines = [newTable(2, 2)]; const p = at(0, 0, [1, 1]); assert.deepEqual(tabled(lines, p, 'row').lines[0].rows.length, 3); assert.deepEqual(tabled(lines, p, 'column').lines[0].align.length, 3); assert.equal(tabled(lines, p, 'no-row'), null); assert.equal(tabled(tabled(lines, p, 'no-column').lines, at(0, 0, [0, 0]), 'no-column'), null);
  assert.equal(tabled(lines, p, 'right').lines[0].align[1], 'right'); assert.deepEqual(tabled(lines, p, 'no-table').lines.map((l) => l.kind), ['text']); assert.deepEqual(nextCell(lines, at(0, 0, [0, 1])).at, at(0, 0, [1, 0])); assert.equal(nextCell(lines, p).lines[0].rows.length, 3); assert.equal(nextCell(lines, at(0, 0, [0, 0]), -1), null);
});
test('what is pasted from Word, a browser or a sheet keeps its titles, lists, tables and looks, and brings nothing else', () => {
  const word = `<html><head><style>p{color:red}</style></head><body><!--StartFragment--><h1 style="x"><b>Plan</b></h1><p class=MsoNormal>Some <b>bold</b>,<i> italic</i> and <span style='font-weight:700'>heavy</span>&nbsp;words &amp; more&hellip;<o:p></o:p></p><ul><li>One<ol><li>Two</li></ol></li><li><p>Three</p></li></ul>
    <table border=1><tr><td><p>A</p></td><td>B</td></tr><tr><td>1</td><td><b>2</b></td></tr></table><blockquote>Said</blockquote><pre>a\n  b</pre><p><a href="https://a.example/x">there</a> <a href="javascript:alert(1)">not there</a></p><!--EndFragment--></body></html>`;
  assert.equal(md(fromHtml(word)), '# Plan\n\nSome **bold**, *italic* and **heavy** words & more…\n\n- One\n  1. Two\n- Three\n\n| A | B |\n|---|---|\n| 1 | **2** |\n\n> Said\n\n```\na\n  b\n```\n\n[there](https://a.example/x) not there\n');
  // Google writes everything inside one <b> that is not bold.
  assert.equal(md(fromHtml('<b style="font-weight:normal;" id="docs-1"><p><span style="font-weight:400">a </span><span style="font-weight:700">b</span></p><br><p>c</p></b>')), 'a **b**\n\nc\n');
  for (const bad of ['<script>alert(1)</script>x', '<img src=x onerror=alert(1)>x', '<svg><script>1</script></svg>x', '<style>x{}</style>x', '<iframe src="//e"></iframe>x', '<a href="data:text/html,x">x</a>', '<x y="<b>">x', '<textarea><b>no</textarea>x']) assert.equal(md(fromHtml(bad)), 'x\n', bad);
  for (const odd of ['', '<', '<p', '</p></p>', '<table><tr>', '<li>', '&#xffffffff;', '&#0;', '<b><b><b>']) assert.doesNotThrow(() => fromHtml(odd), odd);
  assert.equal(md(fromText('A\tB\nx\t12\ny\t1,5')), '| A | B |\n|---|--:|\n| x | 12 |\n| y | 1,5 |\n'); assert.equal(md(fromText('one\ntwo *three\n\nfour')), 'one\n\ntwo \\*three\n\nfour\n'); assert.equal(md(fromText('# A\n\n- b')), '# A\n\n- b\n');
  const long = `<p>${'<b><i>x</i></b> '.repeat(20_000)}</p>`; const from = Date.now(); fromHtml(long); assert.ok(Date.now() - from < 3000, `${Date.now() - from} ms`);
});
test('pasted lines go between the two halves of a line, and words into it', () => {
  const lines = of('hello world'); assert.equal(md(inserted(lines, at(0, 5), fromText('there')).lines), 'hellothere world\n'); const r = inserted(lines, at(0, 6), of('- a\n- b')); assert.equal(md(r.lines), 'hello\n\n- a\n- b\n\nworld\n'); assert.deepEqual(r.at, at(2, 1));
  assert.equal(md(inserted(of('| A | B |\n|---|---|\n| 1 | 2 |'), at(0, 1, [1, 0]), of('x\n\ny')).lines), '| A | B |\n|---|---|\n| 1x y | 2 |\n'); assert.equal(md(inserted(of('```\nab\n```'), at(0, 1), of('x\n\ny')).lines), '```\nax\nyb\n```\n'); assert.equal(md(inserted([lineOf()], at(0, 0), [newTable(2, 2)]).lines), '|  |  |\n|---|---|\n|  |  |\n');
});
test('ten thousand keys pressed at random: the text stays one that is read back, and the caret stays in it', () => {
  let s = 7; const next = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; }; const one = (l) => l[Math.floor(next() * l.length)];
  const somewhere = (lines) => { const i = Math.floor(next() * lines.length); const l = lines[i]; const p = l.kind === 'table' ? { line: i, cell: [Math.floor(next() * l.rows.length), Math.floor(next() * l.align.length)] } : { line: i }; return { ...p, at: l.kind === 'table' || hasWords(l) ? Math.floor(next() * (sizeAt(lines, p) + 1)) : 0 }; };
  let lines = of(TEXT); for (let i = 0; i < 10_000; i += 1) {
    const p = somewhere(lines); const q = somewhere(lines); const what = one(['enter', 'enter', 'back', 'forward', 'erase', 'type', 'type', 'type', 'bold', 'turn', 'in', 'out', 'paste', 'row', 'cell', 'quick']);
    const r = { enter: () => enter(lines, p), back: () => back(lines, p), forward: () => forward(lines, p), erase: () => (next() < 0.3 ? erase(lines, p, q) : null), type: () => (lines[p.line].kind === 'table' || hasWords(lines[p.line]) ? typedAt(lines, p, one(['a', ' ', '*', '**b', '# ', '|', '`'])) : null), bold: () => ({ lines: styled(lines, p, q, one(['bold', 'italic', 'code', 'strike'])), at: p }), turn: () => ({ lines: turned(lines, p, p, one(['text', 'heading', 'item', 'quote', 'code'])), at: { ...p, at: Math.min(p.at, sizeAt(lines, p)) } }), in: () => ({ lines: indented(lines, p, q, 1), at: p }), out: () => ({ lines: indented(lines, p, q, -1), at: p }), paste: () => (next() < 0.2 ? inserted(lines, p, of(one(['x', TEXT, '- a\n- b']))) : null), row: () => tabled(lines, p, one(['row', 'column', 'no-row', 'no-column', 'right', 'no-table'])), cell: () => (p.cell ? nextCell(lines, p, one([1, -1])) : null), quick: () => quick(lines, p) }[what]();
    if (!r) continue; lines = r.lines.length > 60 ? of(TEXT) : r.lines; const caret = r.lines.length > 60 ? edge(lines, 0) : r.at;
    assert.ok(lines.length > 0 && lines[caret.line], `${what} ${i}`); if (caret.cell) assert.ok(lines[caret.line].rows[caret.cell[0]]?.[caret.cell[1]], `${what} ${i}`); assert.ok(caret.at >= 0 && caret.at <= sizeAt(lines, caret), `${what} ${i}: ${JSON.stringify(caret)}`);
    if (i % 20 === 0) { const text = md(of(md(lines))); assert.equal(md(of(text)), text, `${what} ${i}`); const plain = (ls) => ls.flatMap((l) => (l.kind === 'table' ? l.rows.flat() : [l.runs ?? []])).map((r) => textIn(r).replace(/\s+/g, ' ').trim()).filter(Boolean).join('/'); assert.equal(plain(of(text)), plain(lines), `the words, ${what} ${i}`); }
  }
});
