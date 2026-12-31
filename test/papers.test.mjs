// The documents that people write on the page: nothing that somebody wrote is lost, and the file is made from what is read.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const home = mkdtempSync(join(tmpdir(), 'peer-papers-')); process.env.PEER_HOME = home; after(() => rmSync(home, { recursive: true, force: true }));
const { bringBack, Changed, composed, opened, papersWith, EMPTY, exported, filesOf, historyOf, openPaper, paper, PAPERS, papersOf, removePaper, restorePaper, savePaper } = await import('../src/papers.mjs');
const { inMemory } = await import('../src/kept.mjs');
const { documentProblems, DOCUMENTS } = await import('../src/documents.mjs'); const { inspect } = await import('../src/office/inspect.mjs');
const { sheetProblems } = await import('../src/office/xlsx.mjs'); const { officeProgram } = await import('../src/scripts.mjs');
const ada = { person: 'ada', hub: null }; const owner = { owner: true, hub: null }; const MINUTE = 60_000;

test('a new one of each kind is right from the start, and becomes its file', async () => {
  for (const kind of PAPERS) {
    assert.deepEqual(documentProblems(kind, DOCUMENTS[kind].files[0], EMPTY[kind]('The "plan": 2027')), [], kind);
    const p = openPaper('shop', kind, { title: 'The "plan": 2027', by: ada }); assert.equal(p.title, 'The "plan": 2027'); assert.deepEqual([p.revision, p.last, p.problems, p.by, p.ai], [1, 1, [], ada, false]);
    for (const file of filesOf(kind).filter((f) => ['docx', 'pptx', 'xlsx'].includes(f))) { const made = await exported('shop', p.id, file); assert.equal(made.name, `The plan 2027.${file}`); assert.deepEqual(inspect(made.bytes, file).problems, []); }
    assert.equal(String((await exported('shop', p.id, DOCUMENTS[kind].source)).bytes), p.text);
  }
  assert.deepEqual(papersOf('shop').map((p) => p.id).sort(), ['d1', 'd2', 'd3']); assert.deepEqual(papersOf('nobody'), []);
  assert.throws(() => openPaper('shop', 'film'), /kind: document, slides, sheet/); assert.throws(() => openPaper('shop', 'toString'), /kind/);
  for (const id of ['d9', '../shop', 'constructor', undefined]) assert.throws(() => paper('shop', id), /no document/);
});
test('somebody who goes on writing makes one version of it, and another person a new one', () => {
  let now = Date.now(); const { bringBack, historyOf, openPaper, paper, savePaper } = papersWith(inMemory(), { clock: () => now }); const { id } = openPaper('site', 'document', { title: 'Offer', by: ada }); let { revision } = paper('site', id);
  const say = (text, by, more) => { ({ revision } = savePaper('site', id, { text, revision, by })); return more; };
  for (const w of ['# A', '# Ab', '# Abc']) { say(w, ada); now += MINUTE; }
  assert.deepEqual(historyOf('site', id).map((v) => v.why), ['written', 'made']);
  say('# Abcd', owner); say('# Abcde', ada); now += 11 * MINUTE; say('# Abcdef', ada);
  assert.deepEqual(historyOf('site', id).map((v) => paper('site', id, { revision: v.revision }).text.trim().slice(0, 9)), ['# Abcdef', '# Abcde', '# Abcd', '# Abc', '---\ntitle']);
  // The same words again are not a new version.
  const was = revision; say('# Abcdef', owner); assert.equal(revision, was);
  const old = historyOf('site', id).at(-1).revision; const back = bringBack('site', id, { to: old, revision, by: owner });
  assert.match(back.text, /title: "Offer"/); assert.equal(back.title, 'Offer'); assert.equal(historyOf('site', id)[0].why, `version ${old} again`); assert.equal(historyOf('site', id).length, 6);
  assert.throws(() => paper('site', id, { revision: 999 }), /no version 999/);
});
test('who saves from an old version is told so, and overwrites nothing', () => {
  const { id, revision } = openPaper('site', 'document', { title: 'Two', by: ada }); savePaper('site', id, { text: '# Hers', revision, by: ada });
  assert.throws(() => savePaper('site', id, { text: '# Mine', revision, by: owner }), Changed); assert.equal(paper('site', id).text, '# Hers'); assert.throws(() => savePaper('site', id, { text: '# Mine', by: owner }), /revision/);
});
test('the same person with the page open twice: what was chosen over the other stays beside it', () => {
  const { bringBack, historyOf, openPaper, paper, savePaper } = papersWith(inMemory()); const { id } = openPaper('site', 'document', { title: 'Twice', by: ada }); const here = savePaper('site', id, { text: '# Here', revision: 1, by: ada });
  assert.throws(() => savePaper('site', id, { text: '# There', revision: 1, by: ada }), Changed); const over = savePaper('site', id, { text: '# There', revision: here.revision, by: ada, apart: true });
  assert.deepEqual(historyOf('site', id).map((v) => paper('site', id, { revision: v.revision }).text.trim().slice(0, 7)), ['# There', '# Here', '---\ntit']); assert.equal(bringBack('site', id, { to: here.revision, revision: over.revision, by: ada }).text, '# Here');
  const on = openPaper('site', 'document', { title: 'On', by: ada }); let { revision } = on; for (const [text, apart] of [['# A'], ['# B', true], ['# C'], ['# D']]) ({ revision } = savePaper('site', on.id, { text, revision, by: ada, apart })); assert.equal(historyOf('site', on.id).length, 3, 'who goes on writing after it makes one version again');
});
test('a slow program does not take the number of a version that was joined to the next one meanwhile', () => {
  const kept = inMemory(); let meanwhile = null; const slow = papersWith({ ...kept, take: (...a) => { const first = meanwhile; meanwhile = null; first?.(); return kept.take(...a); } }); const fast = papersWith(kept); const leo = { person: 'leo', hub: null };
  const { id } = fast.openPaper('site', 'document', { title: 'Slow', by: ada });
  // Between its look and its writing, somebody else saves twice: version 2 is joined to version 3, and its number is free again.
  meanwhile = () => { fast.savePaper('site', id, { text: '# two', revision: 1, by: leo }); fast.savePaper('site', id, { text: '# three', revision: 2, by: leo }); };
  assert.throws(() => slow.savePaper('site', id, { text: '# mine', revision: 1, by: ada }), Changed); assert.equal(fast.paper('site', id).text, '# three'); assert.deepEqual(fast.historyOf('site', id).map((v) => v.revision), [3, 1]);
  // Whoever really took it is not told otherwise when the next one comes before it has looked again.
  let late = null; const other = papersWith({ ...kept, take: (...a) => { const done = kept.take(...a); const then = late; late = null; then?.(); return done; } });
  late = () => fast.savePaper('site', id, { text: '# five', revision: 4, by: ada }); other.savePaper('site', id, { text: '# four', revision: 3, by: ada }); assert.equal(fast.paper('site', id).text, '# five');
});
test('programs that save at the same time: one succeeds, the others are told', async () => {
  const { id } = openPaper('race', 'document', { title: 'Race', by: ada }); const at = fileURLToPath(new URL('../src/papers.mjs', import.meta.url));
  const one = (who) => new Promise((done) => { const p = spawn(process.execPath, ['--input-type=module', '-e', `import { pathToFileURL } from 'node:url'; const { savePaper, Changed } = await import(pathToFileURL(${JSON.stringify(at)})); let won = 0; for (let n = 1; n <= 40; n += 1) { try { savePaper('race', '${id}', { text: '# ' + n + ' ${who}', revision: n, by: { person: '${who}', hub: null } }); won += 1; } catch (e) { if (!(e instanceof Changed)) throw e; await new Promise((r) => setTimeout(r, 1)); } } console.log(won);`], { env: process.env, stdio: ['ignore', 'pipe', 'inherit'] }); let out = ''; p.stdout.on('data', (d) => { out += d; }); p.on('close', () => done(Number(out))); });
  const won = await Promise.all(['a', 'b', 'c'].map(one)); const last = paper('race', id).revision;
  // Each number was taken once: as many versions as successes.
  assert.equal(won.reduce((a, b) => a + b, 0), last - 1); assert.ok(readdirSync(join(home, 'projects/race/papers', id)).every((f) => !f.endsWith('.new')));
});
test('what is not right yet is kept and said, and no file is made of it', async () => {
  const { id, revision } = openPaper('site', 'document', { title: 'Draft', by: ada }); const p = savePaper('site', id, { text: '# One\n\n### Three\n', revision, by: ada });
  assert.match(p.problems.join(), /skips a level/); await assert.rejects(exported('site', id, 'docx'), /no \.docx file yet: .*skips/); assert.equal(String((await exported('site', id, 'md')).bytes), '# One\n\n### Three\n'); await assert.rejects(exported('site', id, 'exe'), /had as \.docx/);
  assert.throws(() => savePaper('site', id, { text: 'x'.repeat(400_001), revision: p.revision, by: ada }), /400000 at most/); assert.throws(() => savePaper('site', id, { text: 7, revision: p.revision, by: ada }), /give the "text"/);
});
test('a .csv holds the values of one sheet, and says when it cannot', async () => {
  const text = (more = {}) => composed('sheet', { book: { title: 'Costs', sheets: [{ name: 'A', columns: [{ header: 'What' }, { header: 'On', type: 'date' }, { header: 'Price', type: 'money' }, { header: 'With VAT', type: 'money', formula: '=C{row}*1.2' }], rows: [['One', '2027-01-31', 0.1], ['-Two', null, 10, '=C3/0'], ['Three', '=B2+1', 3]], total: ['Total', null, '=SUM(C2:C{last})', null] }, { name: 'B', columns: [{ header: 'Of A', type: 'number' }], rows: [['=A!C5']] }], ...more } });
  const { id } = openPaper('csv', 'sheet', { text: text() }); const as = async (sheet) => { const f = await exported('csv', id, 'csv', { sheet }); return [f.name, String(f.bytes).slice(1)]; };
  assert.deepEqual(await as(1), ['Costs - A.csv', "What,On,Price,With VAT\r\nOne,2027-01-31,0.1,0.12\r\n'-Two,,10,#DIV/0!\r\nThree,2027-02-01,3,3.6\r\nTotal,,13.1,\r\n"]); assert.deepEqual(await as(2), ['Costs - B.csv', 'Of A\r\n13.1\r\n']);
  await assert.rejects(as(undefined), /one sheet: say which, 1 to 2/); await assert.rejects(as(3), /no sheet 3/); assert.match((await exported('csv', id, 'yaml')).bytes.toString(), /=SUM\(C2/);
  const odd = openPaper('csv', 'sheet', { text: 'title: Odd\nsheets:\n  - name: A\n    columns: [{ header: x, type: number }]\n    rows: [["=BESSELJ(1,2)"]]\n' }); await assert.rejects(exported('csv', odd.id, 'csv'), /A2: Peer does not count this formula/);
  assert.equal((await exported('csv', openPaper('csv', 'sheet', { title: 'New' }).id, 'csv')).name, 'New.csv');
});
test('a character that nobody sees is not kept; the ones that make an emoji or a Persian word are', () => {
  const { id, revision } = openPaper('site', 'document', { by: ada }); assert.equal(paper('site', id).title, 'Without a title');
  assert.equal(savePaper('site', id, { text: '# a\u202eb\u0007\r\n👩\u200d💻 می\u200cخواهم\ufeff', revision, by: ada }).text, '# ab\n👩\u200d💻 می\u200cخواهم');
});
test('a removed document leaves the list and comes back with all it had', () => {
  const { id, revision } = openPaper('bin', 'sheet', { title: 'Costs', by: ada }); removePaper('bin', id, { by: ada }); assert.equal(papersOf('bin')[0].gone, true);
  assert.throws(() => savePaper('bin', id, { text: 'x', revision, by: ada }), /was removed/); restorePaper('bin', id); assert.deepEqual([papersOf('bin')[0].gone, paper('bin', id).title], [false, 'Costs']);
});
test('a .pdf is what LibreOffice makes of the file', { skip: officeProgram() ? false : 'LibreOffice is not here' }, async () => {
  const { id } = openPaper('pdf', 'slides', { title: 'Talk', by: ada }); assert.equal((await exported('pdf', id, 'pdf')).bytes.subarray(0, 5).toString(), '%PDF-');
});
test('a text opens in pieces and closes as it was, and one that nobody reads stays a text', () => {
  for (const kind of PAPERS) { const text = EMPTY[kind]('Été: "x" #1'); assert.deepEqual(opened(kind, composed(kind, opened(kind, text))), opened(kind, text)); }
  assert.equal(composed('document', { settings: { title: 'A: b', author: '' }, body: '\n# A\n' }), '---\ntitle: "A: b"\n---\n\n# A\n'); assert.equal(composed('slides', { settings: {}, body: '# A\n' }), '# A\n');
  const book = { title: 'Costs', sheets: [{ name: 'One', columns: [{ header: 'Day', type: 'date' }, { header: 'No', type: 'text' }], rows: [['2027-01-31', '007'], [null, 'yes: no'], ['2027-02-01', '=A2']], total: [null, 'x'] }] };
  const text = composed('sheet', { book }); assert.match(text, /^ {6}- \[2027-01-31, "007"\]$/m); assert.deepEqual(opened('sheet', text), { book }); assert.deepEqual(sheetProblems(book), []);
  assert.match(opened('sheet', 'a: [').problem, /not YAML/); assert.match(opened('sheet', '- a').problem, /sheets/); assert.ok(opened('document', '---\na: [\n---\nx').problem); for (const wrong of [{}, { settings: [], body: '' }, { book: [] }]) assert.throws(() => composed('book' in wrong ? 'sheet' : 'document', wrong), /give the/);
});
