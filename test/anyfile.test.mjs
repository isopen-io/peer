// Any other file that a script makes: what is refused before a person opens it, and the way of one from a request to its pull request.
import { ACCEPT, agents, examiner, file, home, host, origin, put, RIGHT, seen, sh, VISIBLE } from './scene.mjs';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { test } from 'node:test';
import { deflateSync } from 'node:zlib';

const { MACHINE_FILE } = await import('../src/config.mjs');
const { otherEnding } = await import('../src/documents.mjs');
const { make } = await import('../src/make.mjs');
const { fileProblems, isKnown } = await import('../src/office/any.mjs');
const { zip } = await import('../src/office/package.mjs');
const { runTask } = await import('../src/pipeline.mjs');
const { accept, note, openRequest } = await import('../src/requests.mjs');
const { plainPicture } = await import('../src/rules.mjs');
const { officeProgram, runScript, seen: look } = await import('../src/scripts.mjs');
const { libraries } = await import('../src/toolbox.mjs');
const says = (bytes, end) => fileProblems(Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes, 'latin1'), end).join('\n');

test('no list says what a file may be: only what starts a program, hides or is made otherwise is refused by its name', () => {
  for (const end of ['pdf', 'png', 'odt', 'epub', 'ics', 'vcf', 'srt', 'mid', 'stl', 'json', 'gpx', 'whatever']) assert.equal(otherEnding(end), null, end);
  for (const [end, why] of [['exe', /starts a program/], ['url', /starts a program/], ['xlsm', /\.xlsx holds the same/], ['zip', /ask for the files themselves/], ['py', /a step writes it/], ['docx', /kind "document"/], ['xhtml', /ask for a design/], ['svg', /kind "design"/], ['', /its name ends with/], ['a b', /its name ends with/]]) assert.match(otherEnding(end), why, end);
});
test('a file is read for what it would do when a person opens it', () => {
  for (const [b, end] of [['', 'ics'], ['MZ\x90', 'ics'], ['#!/bin/sh\nrm', 'txt'], ['\x7fELF\x02', 'dat'], [plainPicture([1, 2, 3]), 'jpg'], ['hello', 'png']]) assert.notEqual(says(b, end), '', end);
  assert.equal(says(plainPicture([1, 2, 3]), 'png'), ''); assert.equal(says('BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n', 'ics'), ''); assert.match(says('BEGIN:VALARM\r\nACTION:PROCEDURE\r\n', 'ics'), /an alarm of it starts a program/);
  assert.match(says('<gpx><script>x</script></gpx>', 'gpx'), /starts a program/); assert.match(says('<?xml version="1.0"?><!DOCTYPE a [<!ENTITY b SYSTEM "file:///etc/passwd">]><a>&b;</a>', 'xml'), /reads another file/); assert.match(says('<kml><img src="https://x/a.png"/></kml>', 'kml'), /fetches something/); assert.equal(says('<kml><a href="https://x">x</a></kml>', 'kml'), '');
  assert.equal(says('{\\rtf1 hello}', 'rtf'), ''); assert.match(says('{\\rtf1 {\\object\\objdata 00}}', 'rtf'), /holds an object/); assert.match(says('hello', 'rtf'), /not a \.rtf/); for (const r of ['{\\*\\fldinst INCL{}UDEPICTURE "http://x"}', "{\\*\\fldinst \\'44DEAUTO c}", '{\\*\\template http://x}']) assert.match(says(`{\\rtf1 ${r}}`, 'rtf'), /reads another file/, r); assert.equal(says('{\\rtf1 {\\field{\\*\\fldinst PAGE}}}', 'rtf'), '');
  assert.equal(says('<gpx><link href="https://x"><text>x</text></link></gpx>', 'gpx'), ''); assert.match(says('<a><image a=">" xlink:href="https://x"/></a>', 'xml'), /fetches something/); assert.match(says("a\t=cmd|' /C calc'!A0", 'tsv'), /starts a formula/);
  const unknown = Buffer.from([0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6]); assert.equal(says(unknown, 'mid'), ''); assert.equal(isKnown(unknown, 'mid'), false); assert.equal(isKnown(Buffer.from('a'), 'srt'), true);
});
test('a PDF is read to its packed objects, and names written with codes are read too', () => {
  const pdf = (...objects) => `%PDF-1.7\n${objects.map((o, i) => `${i + 1} 0 obj\n${o}\nendobj\n`).join('')}trailer << /Root 1 0 R >>\n%%EOF\n`; const stream = (head, body) => `<< ${head} /Length ${body.length} >>\nstream\n${body}\nendstream`; const packed = (text) => stream('/Type /ObjStm /N 1 /First 4 /Filter /FlateDecode', deflateSync(Buffer.from(text)).toString('latin1'));
  assert.equal(says(pdf('<< /Type /Catalog >>'), 'pdf'), ''); assert.equal(says(pdf('<< /Type /Catalog >>', stream('', 'BT (a page that says /JavaScript and /Launch) Tj ET')), 'pdf'), '', 'the words of a page start nothing'); assert.equal(says(pdf(packed('1 0 << /Type /Page >>')), 'pdf'), '');
  assert.match(says(pdf('<< /OpenAction << /S /JavaScript /JS (app.alert\\(1\\)) >> >>'), 'pdf'), /a script \(\/JavaScript\)/); assert.match(says(pdf('<< /S /L#61unch >>'), 'pdf'), /starts a program \(\/Launch\)/); assert.match(says(pdf(packed('1 0 << /S /JavaScript >>')), 'pdf'), /a script/); assert.match(says(pdf('<< /Names << /EmbeddedFiles 2 0 R >> >>'), 'pdf'), /another file/); assert.match(says(pdf('<< /Encrypt 2 0 R >>'), 'pdf'), /nobody can read/);
  assert.match(says(pdf(stream('/Type /ObjStm /Filter /LZWDecode', 'xx')), 'pdf'), /does not read/); assert.match(says(pdf(stream('/Type /ObjStm /Filter /FlateDecode', 'xx')), 'pdf'), /do not unpack/); assert.match(says('%PDF-1.7\n1 0 obj', 'pdf'), /not a whole \.pdf/); assert.match(says(pdf('<< >>'), 'dat'), /its name says something else/);
});
test('a PDF hides nothing where a reader would still go: in a page, behind a code, in a cut head', () => {
  const pdf = (...objects) => `%PDF-1.7\n${objects.map((o, i) => `${i + 1} 0 obj\n${o}\nendobj\n`).join('')}trailer << /Root 1 0 R >>\n%%EOF\n`; const stream = (head, body) => `<< ${head} /Length ${body.length} >>\nstream\n${body}\nendstream`; const z = (t) => deflateSync(Buffer.from(t)).toString('latin1'); const act = z('1 0 << /S /JavaScript >>'); const objects = '/Type /ObjStm /N 1 /First 4 /Filter /FlateDecode';
  for (const [name, b] of Object.entries({
    'an object in the stream of a page': pdf(stream('', 'q 9 0 obj << /S /JavaScript >> endobj Q')), 'a string that looks like a stream': pdf('<< /A (>>\nstream\n) /S /JavaScript /B (endstream) >>'), 'a type written with a code': pdf(stream(objects.replace('Stm', '#53tm'), act)), 'a type said elsewhere': pdf(stream(objects.replace('/ObjStm', '7 0 R'), act)),
    'a head that seems to begin again': pdf(stream(`${objects} /A ( obj)`, act)), 'a comment before the stream': pdf(stream(objects, act)).replace('>>\nstream', '>> % x\nstream'), 'a string made of names': pdf('<< /A#28 /S /JavaScript /B#29 1 >>'), 'a string in a comment': pdf('<< % (\n/S /JavaScript % )\n>>'), 'an object in a string': pdf('<< /A (9 0 obj /JavaScript endobj) >>'), 'a string in a pack': pdf(stream(objects, z('1 0 << /A ( /S /JavaScript ) >>'))), 'bytes counted from the line above': pdf(stream(`${objects} /DecodeParms << /Predictor 12 >>`, act)),
  })) assert.notEqual(says(b, 'pdf'), '', name);
  for (const b of [pdf('<< /Title (HTML /JavaScript, CSS/JS \\(and /Launch\\)) >>'), pdf('<< /Type /Outlines /First 3 0 R >>', stream('/Subtype /Image /Filter /DCTDecode', '\xff\xd8\xff')), pdf('<< /Type /Outlines /First 3 0 R >>', stream('/Filter /FlateDecode', z('BT (HTML /JavaScript) Tj ET')))]) assert.equal(says(b, 'pdf'), '');
});
test('a text is read whatever it is written in, in a pack too', () => {
  const wide = Buffer.from('\ufeff<html><script>x</script></html>', 'utf16le'); const book = (name, b) => zip({ mimetype: Buffer.from('application/epub+zip'), 'META-INF/container.xml': Buffer.from('<container/>'), [name]: Buffer.from(b) });
  assert.match(says(wide, 'xml'), /starts a program/); assert.match(says('<html>\xff<script>x</script></html>', 'xml'), /starts a program/); assert.match(says('<kml><img src="&#104;ttps://x/a.png"/></kml>', 'kml'), /fetches something/); assert.equal(says('caf\xe9', 'srt'), '');
  assert.match(says(book('a.txt', '<html><script>x</script></html>'), 'epub'), /a\.txt starts a program/); assert.match(says(book('a.xhtml', wide), 'epub'), /a\.xhtml starts a program/); assert.equal(says(book('f.otf', [0, 1, 255]), 'epub'), '');
  assert.match(says(zip({ mimetype: Buffer.from('application/vnd.oasis.opendocument.text'), 'content.xml': Buffer.from("<a><draw:image xlink:href='https://x/a.png'/></a>") }), 'odt'), /fetches something/);
});
test('a pack of files is opened: what it is, what it would start, what it would fetch', () => {
  const book = (more = {}, type = 'application/epub+zip') => zip({ mimetype: Buffer.from(type), 'META-INF/container.xml': Buffer.from('<container/>'), 'a.xhtml': Buffer.from('<html><p>Hi</p></html>'), ...Object.fromEntries(Object.entries(more).map(([n, t]) => [n, Buffer.from(t)])) });
  assert.equal(says(book(), 'epub'), ''); assert.match(says(book({ 'b.xhtml': '<html><script>x</script></html>' }), 'epub'), /b\.xhtml starts a program/); assert.match(says(book({ 'x.js': '1' }), 'epub'), /can start a program: x\.js/); assert.match(says(book({ 'b.xhtml': '<img src="http://x/a.png"/>' }), 'epub'), /fetches something/); assert.match(says(book({}, 'x'), 'epub'), /not a \.epub/); assert.match(says('hello', 'epub'), /not a \.epub/);
  const open = (more) => zip({ mimetype: Buffer.from('application/vnd.oasis.opendocument.text'), 'content.xml': Buffer.from('<office:document-content/>'), ...Object.fromEntries(Object.entries(more).map(([n, t]) => [n, Buffer.from(t)])) });
  assert.equal(says(open({}), 'odt'), ''); assert.match(says(open({}), 'ods'), /not a \.ods/); assert.match(says(open({ 'Basic/Standard/script-lb.xml': '<x/>' }), 'odt'), /can start a program/); assert.match(says(open({ 'styles.xml': '<draw:image xlink:href="https://x/a.png"/>' }), 'odt'), /fetches something/); assert.match(says(open({ 'styles.xml': '<script:event-listener/>' }), 'odt'), /starts a program/);
});

const script = (body, needs = '') => `# /// script\n# dependencies = [${needs}]\n# ///\nimport sys\n${body}\n`;
const AGENDA = script("open(sys.argv[1], 'w').write('BEGIN:VCALENDAR\\r\\nVERSION:2.0\\r\\nEND:VCALENDAR\\r\\n')"); const TUNE = script("open(sys.argv[1], 'wb').write(bytes([77, 84, 104, 100, 0, 0, 0, 6, 0]))");
writeFileSync(MACHINE_FILE, '{}\n'); const absent = (await libraries([])).problem; const skip = absent ?? false;
test('a script that needs no library makes such a file, and is told what it holds that it may not', { skip, timeout: 60_000 }, async () => {
  assert.match((await runScript(AGENDA, 'ics')).bytes.toString(), /VCALENDAR/); assert.match((await runScript('open(1)', 'ics')).problems[0], /dependencies = \[\]/); assert.match((await runScript(AGENDA, 'docx')).problems[0], /python-pptx/, 'an office file is not made by hand');
  assert.match((await runScript(script("open(sys.argv[1], 'w').write('#!/bin/sh')"), 'ics')).problems[0], /it is a program/); assert.match((await look(Buffer.from('x'), 'ics')).problem, /nothing here shows a \.ics file/);
});
test('peer make writes any file under its name, and keeps the script beside it', { skip, timeout: 60_000 }, async () => {
  const answers = [AGENDA]; const model = createServer((q, r) => { let b = ''; q.on('data', (d) => { b += d; }); q.on('end', () => { const probe = JSON.parse(b || '{}').messages?.length === 1; r.setHeader('connection', 'close'); r.setHeader('content-type', 'application/json'); r.end(JSON.stringify({ choices: [{ message: { content: probe ? 'ok' : answers.shift() ?? 'RIGHT' } }] })); }); }); await new Promise((done) => model.listen(0, '127.0.0.1', done));
  try {
    writeFileSync(MACHINE_FILE, `models:\n  far: { kind: text, model: x, url: "http://127.0.0.1:${model.address().port}" }\nuse: { document: far, text: far }\n`); const out = join(home, 'mine.ics'); await make('file', 'our dates', { out }); assert.match(readFileSync(out, 'utf8'), /VCALENDAR/); assert.equal(readFileSync(`${out}.py`, 'utf8'), AGENDA); assert.ok(existsSync(`${out}.json`));
    await assert.rejects(make('file', 'x'), /--out agenda\.ics/); await assert.rejects(make('file', 'x', { out: join(home, 'x.exe') }), /starts a program/); await assert.rejects(make('file', 'x', { out: join(home, 'x.docx') }), /kind "document"/); await assert.rejects(make('file', 'later', { from: out, out: join(home, 'y.ics') }), /changed by the script that made it: --from mine\.ics\.py/);
  } finally { model.close(); }
});
const nth = (name, ways) => `mkdir -p ${home}/fake/times; echo x >> ${home}/fake/times/${name}; case $(wc -l < ${home}/fake/times/${name} | tr -d ' ') in\n${ways.map((w, i) => `${i === ways.length - 1 ? '*' : i + 1}) ${w.trimEnd()}\n;;`).join('\n')}\nesac`;
const world = (name, code) => {
  agents({}); origin(name); put(home, 'fake/bin/gh', `#!/bin/sh\ncase "$1 $2" in "pr list"|"api "*) echo '[]';; "pr create") echo https://x/pull/1; while [ $# -gt 0 ]; do [ "$1" = --body-file ] && cp "$2" ${home}/fake/pr.md; shift; done;; *) exit 1;; esac\n`); chmodSync(join(home, 'fake/bin/gh'), 0o755); if (!process.env.PATH.startsWith(`${home}/fake/bin:`)) process.env.PATH = `${home}/fake/bin:${process.env.PATH}`;
  agents({ plan: file('.peer-task/plan.md', 'Change src/double.mjs'), test: file('test/double.test.mjs', VISIBLE), code, review: ACCEPT, examiner }); const { number } = openRequest('demo', name); note('demo', number, { type: 'proposed', revision: 1, read: 2, title: name, body: '## Context\nsrc/double.mjs returns 0\n\n## Done when\n- [ ] double(x) is twice x' }); accept('demo', number, 1); return number;
};
test('a step asks for files that no list foresaw, and the pull request says which one nobody could open', { skip, timeout: 60_000 }, async () => {
  const list = JSON.stringify([{ path: 'docs/agenda.ics', kind: 'file', words: 'the dates', source: 'agenda.py' }, { path: 'docs/tune.mid', kind: 'file', words: 'a tune', source: 'tune.py' }, { path: 'docs/words.srt', kind: 'file', words: 'what is said', source: 'words.srt' }]);
  const n = world('others', nth('code', [`${file('.peer-task/assets.json', list)}${file('.peer-task/agenda.py', AGENDA)}${file('.peer-task/tune.py', TUNE)}${file('.peer-task/words.srt', '1\n00:00:00,000 --> 00:00:01,000\nHi')}`, file('src/double.mjs', RIGHT)])); await runTask(n); const t = host.readTask(n); assert.equal(t.stage, 'open', t.stopped?.reason);
  assert.deepEqual(t.assets.map((a) => a.path), ['docs/agenda.ics', 'docs/agenda.ics.py', 'docs/tune.mid', 'docs/tune.mid.py', 'docs/words.srt']); assert.match(host.git('show', 'HEAD:docs/agenda.ics'), /VCALENDAR/);
  const body = readFileSync(join(home, 'fake/pr.md'), 'utf8'); assert.match(body, /tune\.mid`: file, [^\n]*nobody has opened it/); assert.doesNotMatch(body, /agenda\.ics`[^\n]*nobody has opened/);
  const files = seen('.prompt').find((p) => p.includes('THE CODE.')); assert.match(files, /\(document, slides, sheet, diagram, design, or any other file that a script can write\)/);
});
test('a document is wanted as a PDF: made from its text, printed here, and seen by its judge', { skip: !officeProgram() && 'LibreOffice is not here', timeout: 90_000 }, async () => {
  const list = JSON.stringify([{ path: 'docs/offer.pdf', kind: 'document', words: 'the offer', source: 'offer.md' }]); const n = world('printed', nth('print', [`${file('.peer-task/assets.json', list)}${file('.peer-task/offer.md', '# Our offer\n\nTen days.')}`, file('src/double.mjs', RIGHT)])); await runTask(n); const t = host.readTask(n); assert.equal(t.stage, 'open', t.stopped?.reason);
  assert.deepEqual(t.assets.map((a) => a.path), ['docs/offer.pdf', 'docs/offer.pdf.md']); const made = readFileSync(join(host.P.work, 'docs/offer.pdf')); assert.deepEqual(fileProblems(made, 'pdf'), []); assert.match(seen('.prompt').findLast((p) => p.includes('THE REVIEW')), /docs\/offer\.pdf: Peer made it from `docs\/offer\.pdf\.md`/);
});
test('the time it takes to read a file follows its size, whatever it holds', () => {
  const from = Date.now(); const pdf = (t) => `%PDF-1.7\n${t}\n>>\nstream\n${t}\nendstream\n%%EOF`; const many = (t, n = 2_000_000) => t.repeat(Math.floor(n / t.length));
  for (const t of ['(', '(x', '/S%', '/S ', '1 ', '#41', '>> ', '>>\nstream\nendstream', '1 0 obj', '/S/Launch%']) assert.doesNotMatch(says(pdf(many(t)), 'pdf'), /to its end/, t);
  for (const t of ['<img ', '<image ', '<image "', '<image \'"', '<link rel=', '<!ENTITY ', ' on', ' onabc ', 'url( ', '<use href="', 'src = ', '&#4']) assert.doesNotMatch(says(`<a>${many(t)}`, 'xml'), /to its end/, t);
  for (const t of ['\\fldinst ', '{', "\\'4", '\\a1']) fileProblems(Buffer.from(`{\\rtf\\fldinst${many(t)}`), 'rtf'); for (const t of [' ', '9', 'a', '\0']) { assert.doesNotMatch(says(`<image ${many(t, 9_000_000)}`, 'xml'), /to its end/); fileProblems(Buffer.from(pdf(`/S${many(t)} >>${many(t)}`)), 'pdf'); }
  assert.ok(Date.now() - from < 20_000, `${Date.now() - from} ms`);
});
