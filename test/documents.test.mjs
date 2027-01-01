// Documents that Peer makes from a text: what is refused before a file exists, and what the file then holds.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { answerOf, contrast, DOCUMENTS, documentNamed, documentProblems, makeDocument, sourceOf } from '../src/documents.mjs';
import { errorsIn, inspect, seal } from '../src/office/inspect.mjs';
import { blocksOf, inline, plainOf } from '../src/office/markdown.mjs';
import { unzip, zip } from '../src/office/package.mjs';
import { plainPicture } from '../src/rules.mjs';

const RED = plainPicture([200, 40, 40], 64); const picture = (p) => (p === 'red.png' ? RED : null);
const part = (bytes, name) => unzip(bytes)[name].toString('utf8');
const DOC = `---\ntitle: "An offer & <more>"\nlanguage: fr\ncontents: "Sommaire"\n---\n# What we do\nA **bold** and *thin* word, \`code\`, [a page](https://example.org/a_b), [bad](javascript:x).\n\n- one\n  - two\n1. first\n\n## Price\n| Lot | Price |\n|---|--:|\n| A | 3 \\| 4 |\n\n![A red square](red.png)\n\n> said\n\n\`\`\`js\nif (a < b) {}\n\`\`\`\n`;
const SLIDES = '# Returns fell by a third\nSix months\n---\n# Two ways\n- wait\n||\n- go\nNotes: say it slowly\n---\n# Figures\n| a | b |\n|---|---|\n| 1 | 2 |\n';
const book = (more = {}) => JSON.stringify({ sheets: [{ name: 'Rates', columns: [{ header: 'Name' }, { header: 'Value', type: 'percent' }], rows: [['VAT', 0.2]] }, { name: 'My costs', columns: [{ header: 'Item' }, { header: 'Price', type: 'money' }, { header: 'With tax', type: 'money', formula: '=B{row}*(1+Rates!$B$2)' }, { header: 'Day', type: 'date' }], rows: [['=cmd', 10, null, '2027-01-31'], ['b', 5]], total: ['Total', '=SUM(B2:B{last})'], ...more }] });

test('a text is read into blocks, and a mark that closes nothing is itself', () => {
  assert.deepEqual(blocksOf('# A\ntext\nmore\n\n- a\n  - b\n- c\n\n---\n1. x').map((b) => b.type), ['heading', 'text', 'list', 'rule', 'list']);
  assert.deepEqual(blocksOf('- a\n  - b\n- c')[0].items.map((i) => i.level), [0, 1, 0]);
  assert.equal(plainOf('2 * 3 and snake_case_name, **bold _and thin_**, 5*'), '2 * 3 and snake_case_name, bold and thin, 5*');
  assert.deepEqual(inline('**a `b`**'), [{ bold: true, text: 'a ' }, { bold: true, text: 'b', code: true }]);
});

test('a Word document holds real styles, links that may be followed, and the pictures it names', () => {
  assert.deepEqual(documentProblems('document', 'docx', DOC, { picture }), []);
  const bytes = makeDocument('document', 'docx', DOC, { picture }); const text = part(bytes, 'word/document.xml');
  for (const w of ['Heading1', 'Heading2', 'CodeBlock', 'Quote', 'w:tblHeader', 'An offer &amp; &lt;more&gt;', 'if (a &lt; b)', '3 | 4', 'descr="A red square"']) assert.ok(text.includes(w), w);
  const links = part(bytes, 'word/_rels/document.xml.rels'); assert.ok(links.includes('https://example.org/a_b')); assert.ok(!links.includes('javascript'));
  assert.ok(part(bytes, 'docProps/core.xml').includes('AI-generated')); assert.ok(!part(makeDocument('document', 'docx', DOC, { picture, ai: false }), 'docProps/core.xml').includes('AI-generated'));
  assert.ok(bytes.equals(makeDocument('document', 'docx', DOC, { picture })), 'the same text gives the same file');
  assert.deepEqual(inspect(bytes, 'docx').problems, []);
});
test('what cannot be made is said, with where', () => {
  const wrong = (kind, file, text) => documentProblems(kind, file, text, { picture }).join('\n');
  assert.match(wrong('document', 'docx', '---\ntitel: x\naccent: "#ffff00"\n---\n# A\n### C\n![](no.png)\n| a | b |\n|---|---|\n| 1 |\n'), /"titel" is not a setting[\s\S]*too light[\s\S]*says nothing[\s\S]*no png or jpg picture no\.png[\s\S]*2 columns, and a line of 1[\s\S]*skips a level/);
  assert.match(wrong('slides', 'pptx', `no title\n---\n# T\n${'- a long line of words that goes on and on and on, further than anyone reads\n'.repeat(30)}`), /slide 1: it needs a title[\s\S]*slide 2: it holds more words/);
  assert.match(wrong('sheet', 'xlsx', 'sheets: 3'), /it needs "sheets"/); assert.match(wrong('sheet', 'csv', book()), /a CSV file holds one sheet/);
  for (const [f, why] of [['=SUM(B2:B9)', /B9 is empty/], ['=Nope!A1', /no sheet "Nope"/], ['=WEBSERVICE("http://x")', /outside of the workbook/], ['=B2+B4', /counts itself/], ['=(1', /brackets/], ["=cmd|' /C calc'!A0", /another file/]]) assert.match(wrong('sheet', 'xlsx', book({ total: ['T', f] })), why, f);
  assert.match(wrong('sheet', 'xlsx', book({ rows: [['a', 'ten', null, '2027-02-30']] })), /"ten" is not a number[\s\S]*2027-02-30" is not a date/);
  assert.ok(contrast('#1F4E79', '#ffffff') > 4.5);
});
test('a presentation keeps its layouts, its notes and its table; a workbook its formulas', () => {
  assert.deepEqual(documentProblems('slides', 'pptx', SLIDES), []); const deck = makeDocument('slides', 'pptx', SLIDES); assert.deepEqual(inspect(deck, 'pptx').problems, []);
  assert.ok(part(deck, 'ppt/slides/_rels/slide1.xml.rels').includes('slideLayout1.xml')); assert.ok(part(deck, 'ppt/slides/_rels/slide2.xml.rels').includes('slideLayout4.xml')); assert.ok(part(deck, 'ppt/notesSlides/notesSlide2.xml').includes('say it slowly')); assert.ok(part(deck, 'ppt/slides/slide3.xml').includes('<a:tbl>'));
  for (const at of ['slides/slide2', 'slideLayouts/slideLayout3', 'slideMasters/slideMaster1']) assert.ok(part(deck, `ppt/${at}.xml`).includes('type="slidenum"'), `${at} holds the number of the slide`);
  const safe = book().replace('=cmd', 'Laptops'); assert.deepEqual(documentProblems('sheet', 'xlsx', safe), []); const xlsx = makeDocument('sheet', 'xlsx', safe); const costs = part(xlsx, 'xl/worksheets/sheet2.xml');
  assert.ok(costs.includes('<f>B3*(1+Rates!$B$2)</f>') && costs.includes('<f>SUM(B2:B3)</f>') && costs.includes('<v>46418</v>')); assert.deepEqual(inspect(xlsx, 'xlsx').problems, []);
  const csv = makeDocument('sheet', 'csv', JSON.stringify({ separator: ';', sheets: [{ name: 'a', columns: [{ header: 'x' }, { header: 'y', type: 'number' }], rows: [['a;"b"', -1.5], ['+33', 2]] }] })).toString('utf8');
  assert.equal(csv, '\ufeffx;y\r\n"a;""b""";-1.5\r\n\'+33;2\r\n');
});
test('a diagram and a design stand alone, and start nothing', () => {
  const wrong = (kind, file, text) => documentProblems(kind, file, text).join('\n');
  assert.equal(wrong('diagram', 'mmd', 'classDiagram\n  A <|-- B'), ''); assert.equal(wrong('diagram', 'puml', '@startuml\nA -> B: hi\n@enduml'), '');
  assert.match(wrong('diagram', 'mmd', 'hello\n a'), /first line/); assert.match(wrong('diagram', 'mmd', 'flowchart LR\n  A[x --> B'), /bracket/); assert.match(wrong('diagram', 'mmd', 'flowchart LR\n A-->B\n click A "http://x"'), /starts nothing/);
  assert.match(wrong('diagram', 'puml', '@startuml\n!include http://x/y\nA -> B\n@enduml'), /stands alone/);
  const page = (more = '') => `<!DOCTYPE html><html lang="en"><head><title>T</title><meta name="viewport" content="width=device-width"><style>:root { --ink: #111 }</style></head><body><main><h1>Hi</h1>${more}<a href="#x">x</a></main></body></html>`;
  assert.equal(wrong('design', 'html', page()), ''); assert.match(wrong('design', 'html', page('<script>1</script><img src="https://x/a.png">')), /no script[\s\S]*loads nothing/); assert.match(wrong('design', 'html', page('<b onclick="x()">')), /onclick/);
  assert.equal(wrong('design', 'svg', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><title>T</title><path d="M0 0"/></svg>'), ''); assert.match(wrong('design', 'svg', '<svg><path/></svg>'), /viewBox[\s\S]*<title>/);
});
test('people\'s words name a kind, and an answer loses the block of code around it', () => {
  assert.deepEqual(documentNamed('PowerPoint'), { kind: 'slides', file: 'pptx' }); assert.deepEqual(documentNamed('sheet'), { kind: 'sheet' }); assert.equal(documentNamed('opera'), null); assert.equal(documentNamed('__proto__'), null);
  assert.equal(sourceOf('docs/a.docx', 'document'), 'docs/a.docx.md'); assert.equal(sourceOf('docs/a.md', 'document'), null); assert.equal(sourceOf('a.mmd', 'diagram'), null);
  assert.equal(answerOf('Here it is:\n```markdown\n# A\n```js\n1\n```\nend\n```'), '# A\n```js\n1\n```\nend\n'); assert.equal(answerOf('# A\n\n```js\n1\n```\n\nb'), '# A\n\n```js\n1\n```\n\nb\n');
  assert.ok(Object.entries(DOCUMENTS).every(([k, d]) => d.files.length > 0 || k === 'file'));
});

test('a file that a script made is read before anybody opens it', () => {
  const parts = unzip(makeDocument('sheet', 'xlsx', book().replace('=cmd', 'a'))); const at = 'xl/worksheets/sheet2.xml'; const wrong = (more) => inspect(zip({ ...parts, ...more }), 'xlsx').problems.join('\n');
  assert.equal(wrong({}), ''); assert.match(wrong({ 'xl/vbaProject.bin': 'x' }), /can start a program/); assert.match(wrong({ [at]: parts[at].toString().replace('SUM(B2:B3)', 'HYPERLINK(&quot;http://x&quot;)') }), /outside of the workbook/);
  assert.match(wrong({ 'xl/_rels/workbook.xml.rels': '<Relationship Id="a" Type="x/externalLink" Target="http://x" TargetMode="External"/>' }), /reaches http:\/\/x/);
  assert.match(inspect(Buffer.from('hello'), 'docx').problems[0], /not an office file/); assert.match(inspect(zip(parts), 'docx').problems[0], /not a \.docx/);
  // A size that lies about what is packed.
  const lie = Buffer.from(zip({ a: 'x'.repeat(5000) })); const dir = lie.readUInt32LE(lie.length - 6); lie.writeUInt32LE(10, dir + 24); assert.throws(() => unzip(lie), /does not unpack/);
  assert.deepEqual(errorsIn({ 'xl/workbook.xml': Buffer.from('<sheet name="A &amp; B" sheetId="1"/>'), 'xl/worksheets/sheet1.xml': Buffer.from('<c r="B4" t="e"><f>1/0</f><v>#DIV/0!</v></c>') }), ['"A & B" B4 shows #DIV/0!']);
  const sealed = unzip(seal({ ...parts, 'docProps/core.xml': Buffer.from('<x><dc:creator xmlns:dc="d">openpyxl</dc:creator></x>') }, { ai: true, title: 'T' })); assert.match(sealed['docProps/core.xml'].toString(), /<dc:title>T<\/dc:title><dc:creator><\/dc:creator><cp:keywords>AI-generated/); assert.equal(Object.keys(sealed)[0], '[Content_Types].xml');
});

// What opens the file reads XML as it is defined; so does whoever looks for something forbidden in it.
test('what is forbidden in a file is seen however it is written', () => {
  const book = unzip(makeDocument('sheet', 'xlsx', 'sheets:\n  - name: A\n    columns: [{ header: B, type: text }]\n    rows: [[x]]\n')); const page = unzip(makeDocument('document', 'docx', '# One\n\nTwo.\n'));
  const at = 'xl/worksheets/sheet1.xml'; const cell = (f) => inspect(zip({ ...book, [at]: `<worksheet xmlns:x="x"><sheetData><row r="1"><c r="A1">${f}</c></row></sheetData></worksheet>` }), 'xlsx').problems.join('\n'); assert.equal(cell('<f>SUM(B1:B2)</f>'), '');
  for (const f of ['<f>WEBSERVICE(A2)</f>', '<x:f>WEBSERVICE(A2)</x:f>', '<f a="b>c">WEBSERVICE(A2)</f>', '<f>WEB<!-- -->SERVICE(A2)</f>', '<f><![CDATA[WEBSERVICE(A2)]]></f>', '<f>WEBSERV&#73;CE(A2)</f>', '<f>WEBSERV&#x49;CE(A2)</f>', "<f a='>'>WEBSERVICE(A2)</f>"]) assert.match(cell(f), /reaches outside of the workbook/, f);
  const rel = (r) => inspect(zip({ ...page, 'word/_rels/document.xml.rels': `<Relationships>${r}</Relationships>` }), 'docx').problems.join('\n'); assert.equal(rel('<Relationship Id="a" Type="x/hyperlink" Target="https://x.example" TargetMode="External"/>'), '');
  for (const r of ['<Relationship Id="a" Type="x/image" Target="http://x" TargetMode="External"/>', "<Relationship Id='a' Type='x/image' Target='http://x' TargetMode='External'/>", '<Relationship Id="a>b" Type="x/image" Target="http://x" TargetMode="External"/>', '<r:Relationship Id="a" Type="x/image" Target="http://x" TargetMode="External"/>', '<Relationship Id="a" Type="x/image" Target="http://x" TargetMode="&#69;xternal"/>', '<Relationship Id="a" Type="x/image" Target="http://x" TargetMode = "External"/>', '<Relationship Id="a" Type="x/hyperlink" Target="file:///etc/passwd" TargetMode="External"/>']) assert.match(rel(r), /reaches /, r);
  const word = (more) => inspect(zip({ ...page, 'word/document.xml': `<w:document><w:body><w:p><w:r><w:t>Two</w:t></w:r>${more}</w:p></w:body></w:document>` }), 'docx').problems.join('\n'); assert.equal(word('<w:instrText> PAGE </w:instrText>'), '');
  for (const f of ['<w:instrText> DDEAUTO c </w:instrText>', '<w:r><w:instrText>D</w:instrText></w:r><w:r><w:instrText>DE c</w:instrText></w:r>', "<w:fldSimple w:instr='INCLUDETEXT x'/>", '<w:fldSimple w:instr="ddeauto x"/>']) assert.match(word(f), /starts a program/, f);
  // One that is written so that a search does not find the letters, or that gives words another meaning.
  for (const bad of [Buffer.from('\ufeff<Relationships/>', 'utf16le'), '<?xml version="1.0" encoding="UTF-7"?><Relationships/>', '<!DOCTYPE r [<!ENTITY e "External">]><Relationships/>']) assert.match(inspect(zip({ ...page, 'word/_rels/document.xml.rels': bad }), 'docx').problems.join('\n'), /not written in UTF-8|words of its own/);
  // The time it takes follows its size, whatever it holds.
  const from = Date.now(); for (const long of ['<w:instrText '.repeat(400_000), `<w:instrText ${'"'.repeat(3_000_001)}`, '<!--'.repeat(1_000_000), '<w:t a="'.repeat(500_000)]) word(long); assert.ok(Date.now() - from < 8000, `${Date.now() - from} ms`);
});
