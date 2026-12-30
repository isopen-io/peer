// A WORKBOOK, or a CSV file, from the description of its sheets. The formulas stay formulas: whoever opens the file changes
// a figure, and sees the rest follow. Each one is read here first, since a model may name a cell that does not exist.

import { HEAD, NS, office, relations, xml } from './package.mjs';

const S = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'; const TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
export const TYPES = ['text', 'number', 'integer', 'money', 'percent', 'date'];
const isMap = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
export const letterOf = (i) => (i < 26 ? '' : letterOf(Math.floor(i / 26) - 1)) + String.fromCharCode(65 + (i % 26));
const indexOf = (letters) => [...letters].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
const isFormula = (v) => typeof v === 'string' && /^=\S/.test(v);
const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
// Days since 30 December 1899, as spreadsheets count them.
const dayOf = (v) => { const [, y, m, d] = String(v).match(DAY) ?? []; if (!y) return null; const at = Date.UTC(y, m - 1, d); return new Date(at).toISOString().slice(0, 10) === v ? at / 86_400_000 + 25_569 : null; };

// The lines as they stand in the sheet: "{row}" is the number of the line, a column with a formula fills itself.
export const linesOf = (sheet) => {
  const at = (v, row) => (isFormula(v) ? v.replaceAll('{row}', String(row)) : v);
  const rows = sheet.rows.map((r, i) => sheet.columns.map((c, k) => at(r[k] ?? c.formula ?? null, i + 2)));
  return sheet.total ? [...rows, sheet.columns.map((_, k) => at(typeof sheet.total[k] === 'string' ? sheet.total[k].replaceAll('{last}', String(rows.length + 1)) : sheet.total[k] ?? null, rows.length + 2))] : rows;
};
// What a formula may not do: leave the workbook, or start a program.
export const REACHES = /\b(WEBSERVICE|FILTERXML|HYPERLINK|IMAGE|RTD|DDE|CALL|REGISTER(?:\.ID)?|EXEC|INDIRECT|IMPORT(?:DATA|XML|HTML|FEED|RANGE)|STOCKHISTORY|PY)\s*\(/i;
const formulaProblem = (formula, here, sheets) => {
  const text = formula.replace(/"(?:[^"]|"")*"/g, '""');
  if (REACHES.test(text)) return `${text.match(REACHES)[1].toUpperCase()} reaches outside of the workbook`;
  if (/[|[\]{}]/.test(text)) return 'it names another file, or holds a character that has no place here';
  let open = 0; for (const c of text) { open += c === '(' ? 1 : c === ')' ? -1 : 0; if (open < 0) break; } if (open !== 0) return 'its brackets do not close';
  for (const [, quoted, plain, from, r1, to, r2] of text.matchAll(/(?:'((?:[^']|'')+)'!|([\p{L}_][\p{L}\p{N}_.]*)!)?\$?([A-Z]{1,3})\$?(\d{1,7})(?::\$?([A-Z]{1,3})\$?(\d{1,7}))?(?![\p{L}\p{N}_(])/gu)) {
    const name = (quoted?.replaceAll("''", "'") ?? plain); const target = name === undefined ? here : sheets.find((s) => s.name.toLowerCase() === name.toLowerCase());
    if (!target) return `there is no sheet "${name}"`;
    for (const [c, r] of [[from, r1], ...(to ? [[to, r2]] : [])]) if (indexOf(c) >= target.width || Number(r) < 1 || Number(r) > target.height) return `${c}${r} is empty${name ? ` in "${name}"` : ''}: the table goes from A1 to ${letterOf(target.width - 1)}${target.height}`;
    if (target.name === here.name) { const [c1, c2] = [indexOf(from), indexOf(to ?? from)].sort((a, b) => a - b); const [a, b] = [Number(r1), Number(r2 ?? r1)].sort((x, y) => x - y); if (here.at.column >= c1 && here.at.column <= c2 && here.at.row >= a && here.at.row <= b) return 'it counts itself'; }
  }
  return null;
};
const fits = { text: (v) => typeof v === 'string' || typeof v === 'number', number: Number.isFinite, money: Number.isFinite, percent: Number.isFinite, integer: Number.isInteger, date: (v) => dayOf(v) !== null };
export const sheetProblems = (book, { csv = false } = {}) => {
  if (!isMap(book) || !Array.isArray(book.sheets) || book.sheets.length === 0) return ['it needs "sheets", a list of at least one sheet'];
  if (book.sheets.length > 30) return [`${book.sheets.length} sheets, 30 at most`];
  const shaped = book.sheets.flatMap((s, i) => {
    const at = `sheet ${i + 1}${typeof s?.name === 'string' ? ` "${s.name}"` : ''}`;
    if (!isMap(s)) return [`${at}: expected "name", "columns" and "rows"`];
    const odd = Object.keys(s).filter((k) => !['name', 'columns', 'rows', 'total'].includes(k));
    return [...odd.map((k) => `${at}: "${k}" is unknown`), ...(typeof s.name === 'string' && s.name.trim() !== '' && s.name.length <= 31 && !/[[\]:*?/\\]|^'|'$/.test(s.name) ? [] : [`${at}: "name" has 1 to 31 characters, without [ ] : * ? / \\`]), ...(book.sheets.findIndex((o) => String(o?.name).toLowerCase() === String(s.name).toLowerCase()) < i ? [`${at}: two sheets have this name`] : []),
      ...(Array.isArray(s.columns) && s.columns.length > 0 && s.columns.length <= 100 ? s.columns.flatMap((c, k) => (!isMap(c) || typeof c.header !== 'string' || c.header.trim() === '' ? [`${at}, column ${letterOf(k)}: "header" is missing`] : [...(c.type === undefined || TYPES.includes(c.type) ? [] : [`${at}, column ${letterOf(k)}: "type" is one of ${TYPES.join(', ')}`]), ...(c.formula === undefined || isFormula(c.formula) ? [] : [`${at}, column ${letterOf(k)}: "formula" starts with =`]), ...(c.currency === undefined || /^[A-Z]{3}$/.test(c.currency) ? [] : [`${at}, column ${letterOf(k)}: "currency" is a code such as EUR`]), ...(c.width === undefined || (c.width >= 4 && c.width <= 100) ? [] : [`${at}, column ${letterOf(k)}: "width" goes from 4 to 100`])])) : [`${at}: "columns" is a list of 1 to 100 { header, type }`]),
      ...(Array.isArray(s.rows) && s.rows.length <= 50_000 && s.rows.every(Array.isArray) ? s.rows.flatMap((r, k) => (Array.isArray(s.columns) && r.length > s.columns.length ? [`${at}, line ${k + 2}: ${r.length} values for ${s.columns.length} columns`] : [])).slice(0, 5) : [`${at}: "rows" is a list of lists, 50000 at most`]), ...(s.total === undefined || (Array.isArray(s.total) && s.total.length <= (s.columns?.length ?? 0)) ? [] : [`${at}: "total" is one line of values`])];
  });
  if (shaped.length > 0) return shaped;
  if (csv && book.sheets.length > 1) return ['a CSV file holds one sheet: write an .xlsx for several'];
  const sheets = book.sheets.map((s) => { const lines = linesOf(s); return { name: s.name, width: s.columns.length, height: lines.length + 1, lines, columns: s.columns, rows: s.rows.length }; });
  const wrong = [];
  for (const s of sheets) s.lines.forEach((line, i) => line.forEach((v, k) => {
    if (v === null || v === undefined || v === '' || wrong.length >= 12) return; const cell = `"${s.name}" ${letterOf(k)}${i + 2}`;
    if (isFormula(v)) { const why = csv ? 'a CSV file holds values, not formulas' : formulaProblem(v, { ...s, at: { column: k, row: i + 2 } }, sheets); if (why) wrong.push(`${cell}, ${v}: ${why}`); return; }
    const type = s.columns[k].type ?? 'text'; if (i < s.rows ? !fits[type](v) : !['string', 'number'].includes(typeof v)) wrong.push(`${cell}: ${JSON.stringify(v)} is not ${{ date: 'a date such as 2027-01-31', integer: 'a whole number', text: 'a text' }[type] ?? 'a number'}`);
  }));
  return wrong;
};

// The first two are headers: over words, over figures.
const STYLES = ['General', 'General', 'General', '#,##0.00', '#,##0', '0.0%', 'yyyy\\-mm\\-dd'];
export const xlsx = ({ book, settings: s, ai }) => {
  const money = [...new Set(book.sheets.flatMap((x) => x.columns.filter((c) => c.type === 'money').map((c) => c.currency ?? 'EUR')))]; const formats = [...STYLES, ...money.map((c) => `#,##0.00\\ "${c}"`)];
  // Each format twice: a line of the table, then its total.
  const styleOf = (c, bold) => ({ text: 2, number: 3, integer: 4, percent: 5, date: 6, money: 7 + money.indexOf(c.currency ?? 'EUR') }[c.type ?? 'text']) + (bold ? formats.length : 0); const headerOf = (c) => (['text', undefined].includes(c.type) ? 0 : 1);
  const accent = s.accent.slice(1).toUpperCase(); const border = '<border><left/><right/><top/><bottom/><diagonal/></border>';
  const xf = (f, font, more = '', fill = 0, line = 0) => `<xf numFmtId="${f === 'General' ? 0 : 164 + formats.indexOf(f)}" fontId="${font}" fillId="${fill}" borderId="${line}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">${more}</xf>`;
  const styles = `${HEAD}<styleSheet xmlns="${S}"><numFmts count="${formats.length - 3}">${formats.map((f, i) => (f === 'General' ? '' : `<numFmt numFmtId="${164 + i}" formatCode="${xml(f)}"/>`)).join('')}</numFmts><fonts count="3">${['<color rgb="FF1F1F1F"/>', '<b/><color rgb="FFFFFFFF"/>', '<b/><color rgb="FF1F1F1F"/>'].map((x) => { const bold = x.startsWith('<b/>'); return `<font>${bold ? '<b/>' : ''}<sz val="11"/>${x.replace('<b/>', '')}<name val="${xml(s.font)}"/></font>`; }).join('')}</fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF${accent}"/></patternFill></fill></fills><borders count="2">${border}<border><left/><right/><top style="thin"><color rgb="FF7F7F7F"/></top><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${formats.length * 2}">${formats.map((f, i) => (i < 2 ? xf('General', 1, `<alignment vertical="center"${i === 1 ? ' horizontal="right"' : ''} wrapText="1"/>`, 2) : xf(f, 0, `<alignment vertical="top"${i === 2 ? ' wrapText="1"' : ''}/>`))).join('')}${formats.map((f) => xf(f, 2, '<alignment vertical="top"/>', 0, 1)).join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  const cell = (v, k, row, c, bold) => {
    const at = `r="${letterOf(k)}${row}" s="${styleOf(c, bold)}"`; if (v === null || v === undefined || v === '') return `<c ${at}/>`;
    if (isFormula(v)) return `<c ${at}><f>${xml(v.slice(1))}</f></c>`; const day = c.type === 'date' ? dayOf(v) : null;
    return typeof v === 'number' && c.type !== 'text' && c.type !== undefined ? `<c ${at}><v>${v}</v></c>` : day !== null ? `<c ${at}><v>${day}</v></c>` : `<c ${at} t="inlineStr"><is><t xml:space="preserve">${xml(v)}</t></is></c>`;
  };
  const shown = (v, c) => (isFormula(v) || typeof v === 'number' ? 12 : c.type === 'date' ? 12 : String(v ?? '').length);
  const parts = {}; const names = book.sheets.map((_, i) => `xl/worksheets/sheet${i + 1}.xml`);
  book.sheets.forEach((x, i) => {
    const lines = linesOf(x); const last = letterOf(x.columns.length - 1); const wide = x.columns.map((c, k) => c.width ?? Math.min(50, Math.max(10, c.header.length + 4, ...lines.slice(0, 500).map((l) => shown(l[k], c) + 2))));
    parts[names[i]] = `${HEAD}<worksheet xmlns="${S}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="A1:${last}${lines.length + 1}"/><sheetViews><sheetView workbookViewId="0"${i === 0 ? ' tabSelected="1"' : ''}><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${wide.map((w, k) => `<col min="${k + 1}" max="${k + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData><row r="1">${x.columns.map((c, k) => `<c r="${letterOf(k)}1" s="${headerOf(c)}" t="inlineStr"><is><t>${xml(c.header)}</t></is></c>`).join('')}</row>${lines.map((l, r) => `<row r="${r + 2}">${l.map((v, k) => cell(v, k, r + 2, x.columns[k], r >= x.rows.length)).join('')}</row>`).join('')}</sheetData>${x.rows.length > 0 ? `<autoFilter ref="A1:${last}${x.rows.length + 1}"/>` : ''}<pageSetup orientation="landscape" fitToHeight="0"/></worksheet>`;
  });
  const quoted = (name) => `'${name.replaceAll("'", "''")}'`; const filtered = book.sheets.map((x, i) => (x.rows.length > 0 ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">${xml(`${quoted(x.name)}!$A$1:$${letterOf(x.columns.length - 1)}$${x.rows.length + 1}`)}</definedName>` : '')).join('');
  parts['xl/styles.xml'] = styles;
  // No value is written beside a formula: the program that opens the file counts them all.
  parts['xl/workbook.xml'] = `${HEAD}<workbook xmlns="${S}" xmlns:r="${NS.r}"><sheets>${book.sheets.map((x, i) => `<sheet name="${xml(x.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>${filtered ? `<definedNames>${filtered}</definedNames>` : ''}<calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`;
  parts['xl/_rels/workbook.xml.rels'] = relations([...names.map((n, i) => [`rId${i + 1}`, 'worksheet', n.slice(3)]), [`rId${names.length + 1}`, 'styles', 'styles.xml']]);
  return office({ main: 'xl/workbook.xml', type: `${TYPE}.sheet.main+xml`, types: [...names.map((n) => [n, `${TYPE}.worksheet+xml`]), ['xl/styles.xml', `${TYPE}.styles+xml`]], parts, title: s.title, author: s.author, language: s.language, ai });
};
// A text that starts like a formula would be run by the program that opens the file: it gets a mark in front.
export const csv = ({ book }) => {
  const [x] = book.sheets; const by = book.separator ?? ','; const field = (v) => { const t = v === null || v === undefined ? '' : typeof v === 'number' ? String(v) : /^[=+\-@\t\r]/.test(v) ? `'${v}` : String(v); return /["\r\n]/.test(t) || t.includes(by) ? `"${t.replaceAll('"', '""')}"` : t; };
  return `\ufeff${[x.columns.map((c) => c.header), ...linesOf(x)].map((l) => l.map(field).join(by)).join('\r\n')}\r\n`;
};
