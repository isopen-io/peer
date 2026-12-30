// THE CELLS OF A WORKBOOK: where each one stands, what it holds, and what its formula gives. No input, no output and no other
// module: the page of the console counts with this very file.
//
// The program that opens the file still counts by itself. A formula that this file does not know gives "?", never a wrong
// figure: `test/cells.test.mjs` compares the others with what LibreOffice gives.

export const letterOf = (i) => (i < 26 ? '' : letterOf(Math.floor(i / 26) - 1)) + String.fromCharCode(65 + (i % 26));
export const indexOf = (letters) => [...letters.toUpperCase()].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
export const isFormula = (v) => typeof v === 'string' && /^=\S/.test(v);
const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
// Days since 30 December 1899, as spreadsheets count them.
export const dayOf = (v) => { const [, y, m, d] = String(v).match(DAY) ?? []; if (!y) return null; const at = Date.UTC(y, m - 1, d); return new Date(at).toISOString().slice(0, 10) === v ? at / 86_400_000 + 25_569 : null; };
export const dateOf = (n) => (Number.isFinite(n) && n >= 1 && n < 2_958_466 ? new Date((Math.floor(n) - 25_569) * 86_400_000).toISOString().slice(0, 10) : null);

// The lines as they stand in the sheet: "{row}" is the number of the line, a column with a formula fills itself.
export const linesOf = (sheet) => {
  const at = (v, row) => (isFormula(v) ? v.replaceAll('{row}', String(row)) : v);
  const rows = sheet.rows.map((r, i) => sheet.columns.map((c, k) => at(r[k] ?? c.formula ?? null, i + 2)));
  return sheet.total ? [...rows, sheet.columns.map((_, k) => at(typeof sheet.total[k] === 'string' ? sheet.total[k].replaceAll('{last}', String(rows.length + 1)) : sheet.total[k] ?? null, rows.length + 2))] : rows;
};

// --- reading a formula ------------------------------------------------------------------------------
const TOKEN = /\s*(?:(\d+(?:\.\d*)?(?:[eE][+-]?\d+)?|\.\d+(?:[eE][+-]?\d+)?)|"((?:[^"]|"")*)"|((?:'(?:[^']|'')+'|[\p{L}_][\p{L}\p{N}_.]*)!)?\$?([A-Za-z]{1,3})\$?([1-9]\d{0,6})(?::\$?([A-Za-z]{1,3})\$?([1-9]\d{0,6}))?(?![\p{L}\p{N}_(.])|([\p{L}_][\p{L}\p{N}_.]*)|(<=|>=|<>|[-+*/^&=<>%(),;]))/uy;
class Unknown extends Error {}
const read = (text) => {
  const all = []; let i = 0;
  while (i < text.length) {
    if (/^\s*$/.test(text.slice(i))) break; if (text.startsWith('#REF!', i)) { all.push({ lost: true }); i += 5; continue; } TOKEN.lastIndex = i; const m = TOKEN.exec(text); if (!m) throw new Unknown(); i = TOKEN.lastIndex;
    if (m[1] !== undefined) all.push({ n: Number(m[1]) }); else if (m[2] !== undefined) all.push({ t: m[2].replaceAll('""', '"') });
    else if (m[4]) all.push({ ref: { sheet: m[3] ? m[3].slice(0, -1).replace(/^'|'$/g, '').replaceAll("''", "'") : null, c: indexOf(m[4]), r: Number(m[5]) - 1, ...(m[6] ? { c2: indexOf(m[6]), r2: Number(m[7]) - 1 } : {}) } });
    else if (m[8]) all.push({ name: m[8].toUpperCase() }); else all.push({ op: m[9] });
  }
  return all;
};
// A minus sign in front binds tighter than "^", as in every spreadsheet: -2^2 is 4.
const LEVELS = [['=', '<>', '<', '>', '<=', '>='], ['&'], ['+', '-'], ['*', '/'], ['^']];
const tree = (tokens) => {
  let i = 0; const is = (op) => tokens[i]?.op === op; const need = (op) => { if (!is(op)) throw new Unknown(); i += 1; };
  const one = () => {
    const t = tokens[i]; if (!t) throw new Unknown(); i += 1;
    if (t.op === '-' || t.op === '+') return { sign: t.op, a: one() };
    let v = t;
    if (t.op === '(') { v = level(0); need(')'); } else if (t.op) throw new Unknown();
    else if (t.name) {
      if (!is('(')) { if (t.name === 'TRUE' || t.name === 'FALSE') v = { bool: t.name === 'TRUE' }; else throw new Unknown(); }
      else { i += 1; const args = []; if (!is(')')) for (;;) { args.push(is(',') || is(';') || is(')') ? { none: true } : level(0)); if (is(',') || is(';')) i += 1; else break; } need(')'); v = { call: t.name, args }; }
    }
    while (is('%')) { i += 1; v = { percent: v }; } return v;
  };
  const level = (n) => { if (n === LEVELS.length) return one(); let a = level(n + 1); while (LEVELS[n].includes(tokens[i]?.op)) { const { op } = tokens[i]; i += 1; a = { op, a, b: level(n + 1) }; } return a; };
  const all = level(0); if (i !== tokens.length) throw new Unknown(); return all;
};

// --- counting ---------------------------------------------------------------------------------------
class Wrong extends Error { constructor(code) { super(code); this.code = code; } }
const wrong = (code) => { throw new Wrong(code); };
const isBlank = (v) => v === null || v === undefined;
const num = (v) => { if (typeof v === 'number') return v; if (typeof v === 'boolean') return Number(v); if (isBlank(v)) return 0; const t = v.trim(); return t !== '' && Number.isFinite(Number(t)) ? Number(t) : dayOf(t) ?? wrong('#VALUE!'); };
const finite = (n) => (Number.isFinite(n) ? n : wrong('#NUM!'));
const text = (v) => (isBlank(v) ? '' : typeof v === 'boolean' ? (v ? 'TRUE' : 'FALSE') : typeof v === 'number' ? String(Number(v.toPrecision(15))) : v);
const yes = (v) => (typeof v === 'boolean' ? v : typeof v === 'string' ? wrong('#VALUE!') : num(v) !== 0);
// 0.1 + 0.2 is 0.3 there too.
const near = (a, b) => a === b || Math.abs(a - b) < Math.abs(a + b) * 2 ** -48;
const rank = (v) => (typeof v === 'number' ? 0 : typeof v === 'string' ? 1 : 2);
// Whether TRUE is 1 depends on the program: it is not counted here.
const order = (a, b) => { if (isBlank(a) && isBlank(b)) return 0; const [x, y] = [isBlank(a) ? (typeof b === 'string' ? '' : typeof b === 'boolean' ? false : 0) : a, isBlank(b) ? (typeof a === 'string' ? '' : typeof a === 'boolean' ? false : 0) : b]; if (rank(x) !== rank(y)) { if (rank(x) + rank(y) === 2) throw new Unknown(); return rank(x) - rank(y); } if (typeof x === 'number') return near(x, y) ? 0 : x - y; const [p, q] = typeof x === 'string' ? [x.toLowerCase(), y.toLowerCase()] : [Number(x), Number(y)]; return p < q ? -1 : p > q ? 1 : 0; };
// Rounded as written: 1.005 to two places is 1.01, though the machine holds a little less.
const shifted = (n, by) => { const [m, e = '0'] = String(n).split('e'); return Number(`${m}e${Number(e) + by}`); };
const rounding = (how) => (v, places = 0) => { const d = Math.trunc(places); const s = Math.sign(v); const near15 = Number(Math.abs(v).toPrecision(15)); return s * shifted(how(shifted(near15, d)), -d) || 0; };
const round = rounding((x) => Math.floor(x + 0.5)); const up = rounding(Math.ceil); const down = rounding(Math.floor);
// Before March 1900 programs count the days in two ways.
const parts = (v) => { if (num(v) >= 0 && num(v) < 61) throw new Unknown(); const [y, m, d] = (dateOf(num(v)) ?? wrong('#VALUE!')).split('-').map(Number); return { y, m, d }; };
const serial = (y, m, d) => { const n = Date.UTC(y < 1900 ? y + 1900 : y, m - 1, d) / 86_400_000 + 25_569; return Number.isFinite(n) ? n : wrong('#VALUE!'); };
const last = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const months = (v, n) => { const { y, m, d } = parts(v); const t = new Date(Date.UTC(y, m - 1 + Math.trunc(n), 1)); return [t.getUTCFullYear(), t.getUTCMonth() + 1, d]; };
// ">=10", "<>x", "ap*": what the functions that end in IF are given.
const meets = (rule) => {
  if (typeof rule !== 'string') return (v) => !isBlank(v) && order(v, rule) === 0 && rank(v) === rank(rule);
  const [, op, rest] = rule.match(/^(<=|>=|<>|<|>|=)?([\s\S]*)$/); const n = rest.trim() !== '' && Number.isFinite(Number(rest)) ? Number(rest) : dayOf(rest);
  if (n !== null) return (v) => (typeof v === 'number' ? { '<': v < n && !near(v, n), '>': v > n && !near(v, n), '<=': v <= n || near(v, n), '>=': v >= n || near(v, n), '<>': !near(v, n) }[op] ?? near(v, n) : op === '<>');
  if (rest === '') return op === '<>' ? (v) => !isBlank(v) : (v) => isBlank(v) || v === '';
  if (['<', '>', '<=', '>='].includes(op)) return (v) => typeof v === 'string' && { '<': order(v, rest) < 0, '>': order(v, rest) > 0, '<=': order(v, rest) <= 0, '>=': order(v, rest) >= 0 }[op];
  const like = new RegExp(`^${rest.replace(/~([*?~])|[.*+?^${}()|[\]\\]/g, (c, kept) => (kept ? `\\${kept}` : c === '*' ? '[\\s\\S]*' : c === '?' ? '[\\s\\S]' : `\\${c}`))}$`, 'i'); return (v) => (typeof v === 'string' && like.test(v)) !== (op === '<>');
};

const flat = (args) => args.flatMap((a) => (a.cells ? a.cells.flat() : [a.v]));
// In a range only figures count; one given by itself counts as what it is.
const figures = (args) => args.flatMap((a) => (a.cells ? a.cells.flat().map((v) => bare(v)).filter((v) => typeof v === 'number') : isBlank(a.v) ? (a.none ? [0] : a.ref ? [] : [0]) : a.ref ? (typeof a.v === 'number' ? [a.v] : []) : [num(a.v)]));
const bare = (v) => { if (v instanceof Wrong || v instanceof Unknown) throw v; return v; };
const total = (list) => { let sum = 0; let lost = 0; for (const n of list) { const t = sum + n; lost += Math.abs(sum) >= Math.abs(n) ? sum - t + n : n - t + sum; sum = t; } return sum + lost; };
const grid = (a) => a?.cells ?? [[a?.v ?? null]];
const same = (a, b) => (a.length === b.length && a[0].length === b[0].length ? undefined : wrong('#VALUE!'));
const chosen = (pairs, of) => { const rules = []; for (let i = 0; i < pairs.length; i += 2) { const g = grid(pairs[i]); if (of) same(of, g); rules.push([g, meets(pairs[i + 1] ? bare(pairs[i + 1].v ?? (pairs[i + 1].cells ? pairs[i + 1].cells[0][0] : null)) ?? 0 : wrong('#N/A'))]); } const [first] = rules[0]; rules.forEach(([g]) => same(first, g)); return first.flatMap((row, r) => row.map((_, c) => (rules.every(([g, ok]) => { const v = g[r][c]; return !(v instanceof Error) && ok(v); }) ? [r, c] : null))).filter(Boolean); };
const mean = (l) => (l.length === 0 ? wrong('#DIV/0!') : total(l) / l.length);
const picked = (g, at) => at.map(([r, c]) => bare(g[r]?.[c] ?? null)).filter((v) => typeof v === 'number');
const found = (list, what, exact) => { if (exact) { const ok = typeof what === 'string' && /[*?~]/.test(what) ? meets(what) : (v) => !isBlank(v) && rank(v) === rank(what) && order(v, what) === 0; return list.findIndex((v) => !(v instanceof Error) && ok(v)); } let at = -1; list.forEach((v, i) => { if (!isBlank(v) && !(v instanceof Error) && rank(v) === rank(what) && order(v, what) <= 0) at = i; }); return at; };
const spread = (l) => { const m = mean(l); return total(l.map((n) => (n - m) ** 2)); };
const sorted = (l) => [...l].sort((a, b) => a - b);
// `v(i)`: an argument as one value; `n(i, otherwise)`: as a figure.
const FUNCTIONS = {
  SUM: ({ args }) => total(figures(args)), PRODUCT: ({ args }) => { const l = figures(args); return l.length ? l.reduce((a, b) => a * b, 1) : 0; }, AVERAGE: ({ args }) => mean(figures(args)),
  MIN: ({ args }) => { const l = figures(args); return l.length ? l.reduce((a, b) => Math.min(a, b)) : 0; }, MAX: ({ args }) => { const l = figures(args); return l.length ? l.reduce((a, b) => Math.max(a, b)) : 0; },
  MEDIAN: ({ args }) => { const l = sorted(figures(args)); const m = l.length >> 1; return l.length === 0 ? wrong('#NUM!') : l.length % 2 ? l[m] : (l[m - 1] + l[m]) / 2; },
  LARGE: ({ args, n }) => sorted(figures(args.slice(0, 1))).reverse()[Math.ceil(n(1)) - 1] ?? wrong('#NUM!'), SMALL: ({ args, n }) => sorted(figures(args.slice(0, 1)))[Math.ceil(n(1)) - 1] ?? wrong('#NUM!'),
  STDEV: ({ args }) => { const l = figures(args); return l.length < 2 ? wrong('#DIV/0!') : Math.sqrt(spread(l) / (l.length - 1)); }, STDEVP: ({ args }) => { const l = figures(args); return Math.sqrt(spread(l) / l.length); },
  VAR: ({ args }) => { const l = figures(args); return l.length < 2 ? wrong('#DIV/0!') : spread(l) / (l.length - 1); },
  COUNT: ({ args }) => args.reduce((n, a) => n + (a.cells ? a.cells.flat().filter((v) => typeof v === 'number').length : typeof a.v === 'number' ? 1 : 0), 0), COUNTA: ({ args }) => flat(args).filter((v) => !isBlank(v)).length, COUNTBLANK: ({ args }) => flat(args).filter((v) => isBlank(v) || v === '').length,
  SUMIF: ({ args }) => { const g = grid(args[0]); return total(picked(args[2] ? grid(args[2]) : g, chosen(args.slice(0, 2)))); }, COUNTIF: ({ args }) => chosen(args.slice(0, 2)).length, AVERAGEIF: ({ args }) => { const g = grid(args[0]); return mean(picked(args[2] ? grid(args[2]) : g, chosen(args.slice(0, 2)))); },
  SUMIFS: ({ args }) => { const g = grid(args[0]); return total(picked(g, chosen(args.slice(1), g))); }, COUNTIFS: ({ args }) => chosen(args).length, AVERAGEIFS: ({ args }) => { const g = grid(args[0]); return mean(picked(g, chosen(args.slice(1), g))); },
  SUMPRODUCT: ({ args }) => { const all = args.map(grid); all.forEach((g) => same(all[0], g)); return total(all[0].flatMap((row, r) => row.map((_, c) => all.reduce((p, g) => { const v = bare(g[r][c]); return p * (typeof v === 'number' ? v : 0); }, 1)))); },
  IF: ({ lazy, args }) => (yes(lazy(0)) ? lazy(1) : args.length > 2 ? lazy(2) : false), IFERROR: ({ lazy }) => { try { return lazy(0); } catch (e) { if (e instanceof Wrong) return lazy(1); throw e; } }, IFNA: ({ lazy }) => { try { return lazy(0); } catch (e) { if (e instanceof Wrong && e.code === '#N/A') return lazy(1); throw e; } },
  IFS: ({ lazy, args }) => { for (let i = 0; i + 1 < args.length; i += 2) if (yes(lazy(i))) return lazy(i + 1); return wrong('#N/A'); },
  AND: ({ args }) => flat(args).filter((v) => !isBlank(v) && !(typeof v === 'string')).every((v) => yes(bare(v))), OR: ({ args }) => flat(args).filter((v) => !isBlank(v) && !(typeof v === 'string')).some((v) => yes(bare(v))), NOT: ({ v }) => !yes(v(0)),
  ROUND: ({ n }) => round(n(0), n(1, 0)), ROUNDUP: ({ n }) => up(n(0), n(1, 0)), ROUNDDOWN: ({ n }) => down(n(0), n(1, 0)), TRUNC: ({ n }) => down(n(0), n(1, 0)), INT: ({ n }) => Math.floor(Number(n(0).toPrecision(15))), ABS: ({ n }) => Math.abs(n(0)), SIGN: ({ n }) => Math.sign(n(0)),
  SQRT: ({ n }) => (n(0) < 0 ? wrong('#NUM!') : Math.sqrt(n(0))), POWER: ({ n }) => power(n(0), n(1)), EXP: ({ n }) => Math.exp(n(0)), LN: ({ n }) => (n(0) <= 0 ? wrong('#NUM!') : Math.log(n(0))), LOG10: ({ n }) => (n(0) <= 0 ? wrong('#NUM!') : Math.log10(n(0))), PI: () => Math.PI,
  MOD: ({ n }) => { const [a, b] = [n(0), n(1)]; return b === 0 ? wrong('#DIV/0!') : Number((a - b * Math.floor(Number((a / b).toPrecision(15)))).toPrecision(15)); },
  LEN: ({ v }) => text(v(0)).length, UPPER: ({ v }) => text(v(0)).toUpperCase(), LOWER: ({ v }) => text(v(0)).toLowerCase(), TRIM: ({ v }) => text(v(0)).replace(/ +/g, ' ').replace(/^ | $/g, ''),
  LEFT: ({ v, n }) => text(v(0)).slice(0, some(n(1, 1))), RIGHT: ({ v, n }) => { const c = some(n(1, 1)); return c === 0 ? '' : text(v(0)).slice(-c); }, MID: ({ v, n }) => (n(1) < 1 ? wrong('#VALUE!') : text(v(0)).slice(Math.trunc(n(1)) - 1, Math.trunc(n(1)) - 1 + some(n(2)))),
  CONCATENATE: ({ args, v }) => args.map((_, i) => text(v(i))).join(''), CONCAT: ({ args }) => flat(args).map((x) => text(bare(x))).join(''), VALUE: ({ v }) => num(v(0)), ISBLANK: ({ v }) => isBlank(v(0)), ISNUMBER: ({ v }) => typeof v(0) === 'number', ISTEXT: ({ v }) => typeof v(0) === 'string',
  DATE: ({ n }) => serial(Math.trunc(n(0)), Math.trunc(n(1)), Math.trunc(n(2))), YEAR: ({ v }) => parts(v(0)).y, MONTH: ({ v }) => parts(v(0)).m, DAY: ({ v }) => parts(v(0)).d, DAYS: ({ n }) => n(0) - n(1), WEEKDAY: ({ n }) => { const d = (Math.floor(n(0)) + 6) % 7; return { 1: d + 1, 2: ((d + 6) % 7) + 1, 3: (d + 6) % 7 }[n(1, 1)] ?? wrong('#NUM!'); },
  EDATE: ({ v, n }) => { const [y, m, d] = months(v(0), n(1)); return serial(y, m, Math.min(d, last(y, m))); }, EOMONTH: ({ v, n }) => { const [y, m] = months(v(0), n(1)); return serial(y, m, last(y, m)); }, TODAY: ({ today }) => today,
  VLOOKUP: ({ args, v, n }) => { const g = grid(args[1]); const c = Math.trunc(n(2)) - 1; const at = found(g.map((r) => r[0]), v(0), args.length > 3 && !yes(v(3))); return at < 0 ? wrong('#N/A') : c < 0 ? wrong('#VALUE!') : c >= g[0].length ? wrong('#REF!') : bare(g[at][c]); },
  HLOOKUP: ({ args, v, n }) => { const g = grid(args[1]); const r = Math.trunc(n(2)) - 1; const at = found(g[0], v(0), args.length > 3 && !yes(v(3))); return at < 0 ? wrong('#N/A') : r < 0 ? wrong('#VALUE!') : r >= g.length ? wrong('#REF!') : bare(g[r][at]); },
  XLOOKUP: ({ args, lazy, v }) => { if (args.length > 4) throw new Unknown(); const [keys, values] = [grid(args[1]).flat(), grid(args[2]).flat()]; const at = found(keys, v(0), true); return at >= 0 ? bare(values[at] ?? null) : args.length > 3 ? lazy(3) : wrong('#N/A'); },
  MATCH: ({ args, v, n }) => { const how = n(2, 1); if (how < 0) throw new Unknown(); const at = found(grid(args[1]).flat(), v(0), how === 0); return at < 0 ? wrong('#N/A') : at + 1; },
  INDEX: ({ args, n }) => { const g = grid(args[0]); let [r, c] = [n(1, 0), n(2, 0)].map(Math.trunc); if (g.length === 1 && args.length < 3) [r, c] = [1, r]; if (r === 0 || (c === 0 && g[0].length > 1)) throw new Unknown(); return bare((g[r - 1] ?? wrong('#REF!'))[Math.max(0, c - 1)] ?? (c > g[0].length ? wrong('#REF!') : null)); },
  PMT: ({ n }) => { const [rate, times, now, then, start] = [n(0), n(1), n(2), n(3, 0), n(4, 0)]; if (times === 0) wrong('#NUM!'); if (rate === 0) return -(now + then) / times; const g = (1 + rate) ** times; return -(rate * (now * g + then)) / ((g - 1) * (start ? 1 + rate : 1)); },
  NPV: ({ args, n }) => total(figures(args.slice(1)).map((x, i) => x / (1 + n(0)) ** (i + 1))),
};
const some = (n) => (n < 0 ? wrong('#VALUE!') : Math.trunc(n));
const power = (a, b) => (a === 0 && b === 0 ? 1 : a === 0 && b < 0 ? wrong('#DIV/0!') : finite(a ** b));
export const KNOWN = Object.keys(FUNCTIONS).sort();

// `book`: { sheets } → { at(sheet, row, column) }, the value of a cell: a figure, a text, a boolean, null, or { error } — "?" for
// what is not counted here. `row` 0 is the line of the headers.
export const counting = (book, { today = Math.floor(Date.now() / 86_400_000) + 25_569 } = {}) => {
  const sheets = book.sheets.map((s) => ({ name: String(s.name ?? '').toLowerCase(), columns: s.columns, lines: linesOf(s), rows: s.rows.length })); const known = new Map(); const busy = new Set();
  const held = (s, r, c) => { const col = s.columns[c]; if (!col || r > s.lines.length) return null; if (r === 0) return String(col.header ?? ''); const v = s.lines[r - 1][c]; if (isBlank(v) || v === '') return null; if (isFormula(v)) return { formula: v }; if (typeof v === 'number') return (col.type ?? 'text') === 'text' ? String(v) : v; return col.type === 'date' ? dayOf(v) ?? String(v) : typeof v === 'boolean' ? v : String(v); };
  // An error stays in its cell, and goes to whoever reads it.
  const cell = (i, r, c) => {
    const key = `${i} ${r} ${c}`; if (known.has(key)) return known.get(key); const v = held(sheets[i], r, c); if (v === null || typeof v !== 'object') return v;
    if (busy.has(key)) return new Wrong('#CIRC!'); busy.add(key); let got;
    try { const x = single(run(tree(read(v.formula.slice(1))), i, r, c), r, c); got = typeof x === 'number' ? finite(x) : x ?? 0; } catch (e) { if (!(e instanceof Wrong || e instanceof Unknown)) { if (!(e instanceof RangeError)) throw e; got = new Unknown(); } else got = e; } finally { busy.delete(key); }
    known.set(key, got); return got;
  };
  const reach = ({ sheet, c, r, c2, r2 }, i) => {
    const at = sheet === null ? i : sheets.findIndex((s) => s.name === sheet.toLowerCase()); if (at < 0) wrong('#REF!'); if (c2 === undefined) return { v: cell(at, r, c), ref: true };
    const [a, b] = [Math.min(r, r2), Math.min(Math.max(r, r2), sheets[at].lines.length)]; const [p, q] = [Math.min(c, c2), Math.max(c, c2)]; if ((Math.max(r, r2) - a + 1) * (q - p + 1) > 2_000_000) throw new Unknown();
    return { cells: Array.from({ length: Math.max(1, b - a + 1) }, (_, y) => Array.from({ length: q - p + 1 }, (_x, x) => cell(at, a + y, p + x))), ref: true };
  };
  // A range where one value is wanted is not counted here: programs do not agree on it.
  const single = (a) => { if (a.cells) { if (a.cells.length === 1 && a.cells[0].length === 1) return bare(a.cells[0][0]); throw new Unknown(); } return bare(a.v); };
  const run = (t, i, r, c) => {
    const go = (x) => run(x, i, r, c); const value = (x) => single(go(x)); if (t.none) return { v: null, none: true };
    if (t.lost) wrong('#REF!'); if (t.n !== undefined) return { v: t.n }; if (t.t !== undefined) return { v: t.t }; if (t.bool !== undefined) return { v: t.bool }; if (t.ref) return reach(t.ref, i); if (t.percent) return { v: num(value(t.percent)) / 100 };
    if (t.sign) { const v = value(t.a); return { v: t.sign === '-' ? -num(v) : v }; }
    if (t.op) {
      const [a, b] = [value(t.a), value(t.b)]; if (t.op === '&') return { v: text(a) + text(b) };
      if ('+-*/^'.includes(t.op)) { const [x, y] = [num(a), num(b)]; if (t.op === '/' && y === 0) wrong('#DIV/0!'); if (t.op === '^') return { v: power(x, y) }; const n = { '+': x + y, '-': x - y, '*': x * y, '/': x / y }[t.op]; return { v: '+-'.includes(t.op) && Math.abs(n) < Math.max(Math.abs(x), Math.abs(y)) * 2 ** -48 ? 0 : finite(n) }; }
      const o = order(a, b); return { v: { '=': o === 0, '<>': o !== 0, '<': o < 0, '>': o > 0, '<=': o <= 0, '>=': o >= 0 }[t.op] };
    }
    const f = Object.hasOwn(FUNCTIONS, t.call) ? FUNCTIONS[t.call] : null; if (!f) throw new Unknown();
    const lazy = (k) => { if (!t.args[k]) wrong('#VALUE!'); return value(t.args[k]); }; const eager = !['IF', 'IFERROR', 'IFNA', 'IFS'].includes(t.call); const args = eager ? t.args.map((x, k) => (t.call === 'XLOOKUP' && k === 3 ? {} : go(x))) : t.args;
    if (eager && !['COUNT', 'COUNTA', 'COUNTBLANK', 'COUNTIF', 'COUNTIFS'].includes(t.call)) args.forEach((a) => { if (!a.cells) bare(a.v); });
    const v = (k) => (args[k] ? single(args[k]) : wrong('#VALUE!')); return { v: f({ args, lazy, v, today, n: (k, otherwise) => (args[k] === undefined || (args[k].none && otherwise !== undefined) ? otherwise ?? wrong('#VALUE!') : num(v(k))) }) };
  };
  return { at: (i, r, c) => { const v = cell(i, r, c); return v instanceof Unknown ? { error: '?' } : v instanceof Wrong ? { error: v.code } : v; } };
};

// One sheet as what it shows: no formula is left, for a file that holds values only. → { sheet }, or { unknown }, the cells that
// are not counted here.
export const valuesOf = (book, i, more) => {
  const { at } = counting(book, more); const s = book.sheets[i]; const unknown = [];
  const value = (r, c) => { const v = at(i, r, c); if (v !== null && typeof v === 'object') { if (v.error === '?') unknown.push(`${letterOf(c)}${r + 1}`); return v.error; } return typeof v === 'boolean' ? (v ? 'TRUE' : 'FALSE') : typeof v !== 'number' ? v : (s.columns[c].type === 'date' && dateOf(v)) || Number(v.toPrecision(15)); };
  const rows = linesOf(s).map((_, r) => s.columns.map((_c, c) => value(r + 1, c))); return unknown.length > 0 ? { unknown } : { sheet: { name: s.name, columns: s.columns.map(({ formula, ...c }) => c), rows } };
};

// --- as it is shown, and as it is typed ---------------------------------------------------------------
const formats = new Map(); const format = (language, more) => { const key = JSON.stringify([language, more]); if (!formats.has(key)) formats.set(key, new Intl.NumberFormat(language, more)); return formats.get(key); };
export const shownAs = (v, column = {}, language = 'en') => {
  if (isBlank(v)) return ''; if (typeof v === 'object') return v.error; if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE'; if (typeof v !== 'number') return v;
  const two = { minimumFractionDigits: 2, maximumFractionDigits: 2 };
  return { number: () => format(language, two).format(v), integer: () => format(language, { maximumFractionDigits: 0 }).format(v), money: () => `${format(language, two).format(v)} ${column.currency ?? 'EUR'}`, percent: () => format(language, { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(v), date: () => dateOf(v) ?? String(v) }[column.type]?.() ?? String(Number(v.toPrecision(15)));
};
// What somebody typed, as the column holds it: "1 234,50 €" is a figure in a column of money. → a value, null when it is empty;
// words that do not fit stay words, and the checks say so.
export const typed = (words, column = {}) => {
  const t = words.trim(); if (t === '') return null; if (t.startsWith('=')) return t; const type = column.type ?? 'text'; if (type === 'text') return words;
  if (type === 'date') { const [, d, m, y] = t.match(/^(\d{1,2})[/.](\d{1,2})[/.](\d{4})$/) ?? []; const two = (x) => x.padStart(2, '0'); const iso = y ? `${y}-${two(m)}-${two(d)}` : t; return dayOf(iso) !== null ? iso : t; }
  const percent = t.endsWith('%'); let n = t.replace(/%$/, '').replace(/^\((.*)\)$/, '-$1').replace(/[\s\u00a0\u202f'’]|[€$£¥]|\b[A-Z]{3}\b/g, ''); const comma = n.lastIndexOf(','); const dot = n.lastIndexOf('.');
  if (comma >= 0 && dot >= 0) n = comma > dot ? n.replaceAll('.', '').replace(',', '.') : n.replaceAll(',', ''); else if (comma >= 0) n = /^-?[1-9]\d{0,2}(,\d{3})+$/.test(n) && (n.match(/,/g).length > 1) ? n.replaceAll(',', '') : n.replace(',', '.');
  if (n === '' || !Number.isFinite(Number(n))) return t; return percent ? Number(shifted(Number(n), -2).toPrecision(15)) : Number(n);
};
