// The files that people send: what is taken, what is refused and why, and what a model reads of them.
import { home, put } from './scene.mjs';
import assert from 'node:assert/strict';
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { before, test } from 'node:test';

const { MACHINE_FILE } = await import('../src/config.mjs'); const { makeDocument } = await import('../src/documents.mjs'); const { FILE_MAX, filesOf, filesWith, readable, textOf } = await import('../src/files.mjs');
const { inMemory, onDisk } = await import('../src/kept.mjs'); const { madeBytes, madeOf } = await import('../src/made.mjs'); const { unzip, zip } = await import('../src/office/package.mjs'); const { plainPicture } = await import('../src/rules.mjs'); const { libraries } = await import('../src/toolbox.mjs');
writeFileSync(MACHINE_FILE, '{}\n'); let absent; before(async () => { absent = (await libraries(['python-docx', 'python-pptx', 'openpyxl', 'pypdfium2'])).problem; });
const OFFER = '---\ntitle: Offer\n---\n\n# One & two\n\nSome **bold** words.\n\n| Item | Price |\n| - | - |\n| Basket | 12 |\n'; const COSTS = 'sheets:\n  - name: Costs\n    columns: [{ header: Item, type: text }, { header: Price, type: integer }]\n    rows: [[Basket, 12], [Lid, 3]]\n    total: [Total, "=SUM(B2:B{last})"]\n';
const TALK = '# First\n\n---\n\n# Second\n\n- one\n- two\n\nNotes: say it\n'; const word = makeDocument('document', 'docx', OFFER); const ana = { person: 'ana', hub: null };

test('what is sent is known by what it holds, and the rest says what to send instead', () => {
  const of = (name, bytes) => { const { format, kind } = readable(name, Buffer.from(bytes)); return [format, kind]; };
  assert.deepEqual(of('a.docx', word), ['docx', 'document']); assert.deepEqual(of('photo.txt', plainPicture([1, 2, 3], 8)), ['png', 'image'], 'a picture is one whatever its name'); assert.deepEqual(of('a.CSV', 'a;b\n1;2'), ['csv', 'sheet']); assert.deepEqual(of('notes', 'hello'), ['txt', 'text']); assert.deepEqual(of('a.pdf', '%PDF-1.7\n'), ['pdf', 'document']);
  for (const [name, bytes, why] of [['a.doc', '\xd0\xcf\x11', /save it as \.docx/], ['a.xlsm', word, /save it as \.xlsx/], ['a.xlsx', word, /not a \.xlsx file/], ['a.docx', 'PK', /not an office file/], ['a.bin', Buffer.from([0, 1, 2]), /none of what Peer reads: a Word/], ['a.png', 'not one', /none of what/], ['a.txt', '', /is empty/], ['a.txt', Buffer.alloc(FILE_MAX + 1, 'a'), /20 at most/]]) assert.throws(() => readable(name, Buffer.from(bytes)), why, name);
  assert.match(readable('a.docx', zip({ ...unzip(word), 'word/vbaProject.bin': 'x' })).notes[0], /can start a program/, 'it is taken, nothing of it runs, and whoever opens it is told');
});
test('a text is read in the letters it was written in', () => {
  assert.equal(textOf(Buffer.from('é')), 'é'); assert.equal(textOf(Buffer.from('prix;\xe9t\xe9\n', 'latin1')), 'prix;été\n'); assert.equal(textOf(Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('été', 'utf16le')])), 'été'); assert.equal(textOf(Buffer.from([1, 2, 3])), null);
});
test('a file is kept as it came, once for each person, removed and brought back', () => {
  let now = 5; const { bytesOf, file, filesOf: all, removeFile, restoreFile, sendFile } = filesWith(inMemory(), { clock: () => now }); const one = sendFile('shop', { name: '../../etc/Offer\u202e .docx', bytes: word, by: ana });
  assert.deepEqual([one.id, one.name, one.kind, one.size, one.at, one.by, one.gone], ['f1', 'Offer .docx', 'document', word.length, 5, ana, false]); assert.deepEqual(bytesOf('shop', 'f1'), word); now = 9;
  assert.equal(sendFile('shop', { name: 'Offer .docx', bytes: word, by: ana }).id, 'f1'); assert.equal(sendFile('shop', { name: 'Offer .docx', bytes: word, by: { person: 'leo', hub: null } }).id, 'f2'); assert.equal(sendFile('blog', { name: 'Offer .docx', bytes: word, by: ana }).id, 'f1');
  assert.equal(removeFile('shop', 'f1').gone, true); assert.deepEqual(all('shop').map((f) => [f.id, f.gone]), [['f2', false], ['f1', true]]); assert.equal(sendFile('shop', { name: 'Offer .docx', bytes: word, by: ana }).id, 'f3', 'what was removed stays removed'); assert.equal(restoreFile('shop', 'f1').gone, false);
  for (const id of ['f9', 'd1', '..', 'constructor', undefined]) assert.throws(() => file('shop', id), /no file/); assert.ok(sendFile('shop', { name: `${'x'.repeat(300)}.txt`, bytes: Buffer.from('a') }).name.endsWith('….txt'));
});
test('without the libraries of the trade, Peer still reads its words', async () => {
  const { sendFile, wordsOf } = filesWith(inMemory(), { outline: async () => ({ problem: 'no Python here' }) }); const read = async (name, bytes) => (await wordsOf('shop', sendFile('shop', { name, bytes: Buffer.from(bytes) }).id));
  assert.equal((await read('a.docx', word)).text, '# Offer\n# One & two\nSome bold words.\n| Item | Price |\n| Basket | 12 |'); assert.match((await read('a.pptx', makeDocument('slides', 'pptx', TALK))).text, /^slide 1\n {2}First\nslide 2\n {2}Second\n {2}one\n {2}two\n[\s\S]*notes: say it$/);
  assert.equal((await read('a.xlsx', makeDocument('sheet', 'xlsx', COSTS))).text, "sheet 'Costs'\n  A1: Item  B1: Price\n  A2: Basket  B2: 12\n  A3: Lid  B3: 3\n  A4: Total  B4: =SUM(B2:B3)"); assert.match((await read('a.pdf', '%PDF-1.7')).problem, /no Python here/); assert.equal((await read('a.csv', 'a,b')).text, 'a,b'); assert.match((await read('a.png', plainPicture([1, 2, 3], 8))).problem, /picture/);
});
test('its words are read in the sandbox by the libraries of the trade, once', async (t) => {
  if (absent) return t.skip(absent); const { sendFile, wordsOf } = filesWith(onDisk('files')); const send = (name, bytes) => sendFile('files-demo', { name, bytes: Buffer.from(bytes) }).id;
  const [w, p, x] = [send('a.docx', word), send('a.pptx', makeDocument('slides', 'pptx', TALK)), send('a.xlsx', makeDocument('sheet', 'xlsx', COSTS))]; const said = await Promise.all([w, p, x, w].map((id) => wordsOf('files-demo', id))); assert.deepEqual(said.map((s) => s.problem), [undefined, undefined, undefined, undefined]);
  assert.match(said[0].text, /\[Heading 1\] One & two[\s\S]*\| Basket \| 12/); assert.match(said[1].text, /slide 1[\s\S]*Second[\s\S]*notes: say it/); assert.match(said[2].text, /B4='=SUM\(B2:B3\)'/); assert.ok(existsSync(join(home, 'projects/files-demo/files', w, 'words.json'))); assert.equal(filesOf('files-demo').length, 3);
  const stream = 'BT /F1 24 Tf 72 700 Td (Twelve baskets) Tj ET'; const pdf = (inside) => `%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj\n4 0 obj<</Length ${inside.length}>>stream\n${inside}\nendstream endobj\n5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\ntrailer<</Root 1 0 R>>\n`;
  assert.equal((await wordsOf('files-demo', send('a.pdf', pdf(stream)))).text, 'page 1 of 1\nTwelve baskets'); assert.match((await wordsOf('files-demo', send('b.pdf', pdf('')))).problem, /scanned pages/); assert.match((await wordsOf('files-demo', send('c.pdf', '%PDF-1.4 nothing'))).problem, /cannot be read/);
  return undefined;
});
test('what a task made is listed as the task remembers it, and only its own copy is given', () => {
  const at = (n, task, files = {}) => { put(home, `projects/made/state/${n}/task.json`, JSON.stringify(task)); Object.entries(files).forEach(([f, b]) => put(home, `projects/made/state/${n}/assets/${f}`, b)); }; put(home, 'projects/made/state/r1/secret', 'x');
  at('r1', { url: 'https://github.example/pull/1', assets: [{ path: 'docs/a.docx', kind: 'document', words: 'the offer', source: 'docs/a.docx.md', copy: 'aa.docx' }, { path: 'docs/a.docx.md', kind: 'text', of: 'docs/a.docx', copy: 'aa.md' }, { path: 'docs/b.png', kind: 'image', words: 'a cart', copy: '../secret' }, { path: 'docs/c.png', kind: 'image', words: 'old' }] }, { 'aa.docx': 'word', 'aa.md': 'md' });
  at('12', { url: 'javascript:alert(1)', assets: [{ path: 'x.wav', kind: 'sound', words: 'a bell', copy: 'x.wav' }] }, { 'x.wav': 'RIFF' }); at('r2', { stage: 'plan' }); put(home, 'projects/made/state/r3/task.json', '{');
  const all = madeOf('made').sort((a, b) => (a.id < b.id ? -1 : 1)); assert.deepEqual(all.map((m) => [m.id, m.session, m.name, m.size, m.url]), [['12.1', null, 'x.wav', 4, null], ['r1.1', 'r1', 'a.docx', 4, 'https://github.example/pull/1'], ['r1.3', 'r1', 'b.png', null, 'https://github.example/pull/1'], ['r1.4', 'r1', 'c.png', null, 'https://github.example/pull/1']]);
  assert.equal(madeBytes('made', 'r1.1').toString(), 'word'); for (const id of ['r1.3', 'r1.4']) assert.throws(() => madeBytes('made', id), /take it from its pull request/); for (const id of ['r1.2', 'r9.1', '..', 'constructor']) assert.throws(() => madeBytes('made', id), /no file/, id); assert.deepEqual(madeOf('nothing'), []);
});
