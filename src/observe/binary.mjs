// A PROGRAM AT REST: what its file says of it, without starting it. Its format, its machine, the libraries it needs, what it takes from
// them, and the words it holds: addresses, paths, settings. Linux (ELF), macOS (Mach-O), Windows (PE), WebAssembly, and the packages
// that are archives: jar, apk, ipa.
//
// The file is hostile until proven otherwise: nothing of it runs, every place it names is checked against its length, and every list
// has an end. A word in it may be false, or written for whoever reads: it is a clue, never a proof and never an order.

import { unzip } from '../office/package.mjs';
import { hide } from './hide.mjs';

const MOST = 400; const LONG = 200; const SCAN = 64 * 1024 ** 2;
const only = (list, most = MOST) => [...new Set(list)].slice(0, most);
// A reader that never leaves the file: beyond it, zero.
const eyeOn = (b, little = true) => {
  const num = (at, n) => { if (!(at >= 0) || at + n > b.length) return 0; return n === 1 ? b[at] : n === 2 ? (little ? b.readUInt16LE(at) : b.readUInt16BE(at)) : n === 4 ? (little ? b.readUInt32LE(at) : b.readUInt32BE(at)) : Number(little ? b.readBigUInt64LE(at) : b.readBigUInt64BE(at)); };
  const word = (at, most = LONG) => { if (!(at >= 0) || at >= b.length) return ''; const end = b.indexOf(0, at); return b.toString('latin1', at, Math.min(end < 0 ? b.length : end, at + most)).replace(/[^\x20-\x7e]/g, ''); };
  return { num, word };
};

// --- each format ------------------------------------------------------------------------------------
const ELF_FOR = { 3: 'x86', 8: 'mips', 20: 'powerpc', 21: 'powerpc64', 22: 's390', 40: 'arm', 62: 'x86-64', 183: 'arm64', 243: 'risc-v', 258: 'loongarch' };
const elf = (b) => {
  const wide = b[4] === 2; const { num, word } = eyeOn(b, b[5] !== 2); const big = wide ? 8 : 4; const type = num(16, 2);
  const [from, each, count, names] = wide ? [num(40, 8), num(58, 2), num(60, 2), num(62, 2)] : [num(32, 4), num(46, 2), num(48, 2), num(50, 2)];
  const sections = Array.from({ length: Math.min(count, 2000) }, (_, i) => { const s = from + i * each; return wide ? { name: num(s, 4), type: num(s + 4, 4), at: num(s + 24, 8), size: num(s + 32, 8), link: num(s + 40, 4), each: num(s + 56, 8) } : { name: num(s, 4), type: num(s + 4, 4), at: num(s + 16, 4), size: num(s + 20, 4), link: num(s + 24, 4), each: num(s + 36, 4) }; });
  const title = (s) => word((sections[names]?.at ?? b.length) + s.name); const imports = []; const exports = []; const libraries = []; let soname = null;
  for (const s of sections.filter((x) => x.type === 11)) {
    const text = sections[s.link]; if (!text || s.each < 16) continue;
    for (let i = 1; i < Math.min(s.size / s.each, 50_000); i += 1) { const at = s.at + i * s.each; const info = num(at + (wide ? 4 : 12), 1); const where = num(at + (wide ? 6 : 14), 2); const name = word(text.at + num(at, 4)); if (name && info >> 4 !== 0) (where === 0 ? imports : exports).push(name); }
  }
  for (const s of sections.filter((x) => x.type === 6)) {
    const text = sections[s.link]; if (!text) continue;
    for (let at = s.at; at < s.at + Math.min(s.size, 65_536); at += 2 * big) { const tag = num(at, big); const value = word(text.at + num(at + big, big)); if (tag === 1) libraries.push(value); else if (tag === 14) soname = value; else if (tag === 0) break; }
  }
  const named = sections.map(title); const interpreter = sections.find((s) => title(s) === '.interp');
  return {
    format: 'ELF (Linux and other Unix)', machines: [ELF_FOR[num(18, 2)] ?? `machine ${num(18, 2)}`], what: type === 3 && !interpreter ? 'a library' : [2, 3].includes(type) ? 'a program' : type === 1 ? 'a piece to link' : type === 4 ? 'the memory of a program that fell' : 'a file', libraries, imports, exports,
    facts: [soname && `it calls itself ${soname}`, interpreter && `started by ${word(interpreter.at)}`, libraries.length === 0 && [2, 3].includes(type) && 'it needs no library: linked statically, or its tables were taken away', named.length > 0 && !named.includes('.symtab') && 'the names of its own functions were taken away (stripped)', named.some((n) => n.startsWith('.debug')) && 'it holds its debugging notes', named.includes('.go.buildinfo') && 'written in Go', named.includes('.note.go.buildid') && !named.includes('.go.buildinfo') && 'written in Go'],
  };
};

const MACH_FOR = { 7: 'x86', 0x01000007: 'x86-64', 12: 'arm', 0x0100000c: 'arm64', 18: 'powerpc' }; const MACH_IS = { 1: 'a piece to link', 2: 'a program', 6: 'a library', 8: 'a bundle', 9: 'a library' };
const mach = (b) => {
  const first = b.readUInt32BE(0);
  // Several machines in one file: each has its own program.
  if (first === 0xcafebabe || first === 0xcafebabf) {
    const { num } = eyeOn(b, false); const wide = first === 0xcafebabf; const count = num(4, 4); if (count === 0 || count > 12) return null;
    const all = Array.from({ length: count }, (_, i) => { const at = 8 + i * (wide ? 32 : 20); const [from, size] = wide ? [num(at + 8, 8), num(at + 16, 8)] : [num(at + 8, 4), num(at + 12, 4)]; const part = b.subarray(from, from + size); return part.length >= 28 && MACH.includes(part.readUInt32BE(0)) && part.readUInt32BE(0) !== first ? mach(part) : null; }).filter(Boolean);
    return all.length === 0 ? null : { ...all[0], machines: only(all.flatMap((x) => x.machines)) };
  }
  const little = first === 0xcffaedfe || first === 0xcefaedfe; const wide = first === 0xcffaedfe || first === 0xfeedfacf; const { num, word } = eyeOn(b, little); const libraries = []; const imports = []; const exports = []; const facts = []; let at = wide ? 32 : 28;
  for (let i = 0; i < Math.min(num(16, 4), 1000); i += 1) {
    const [kind, size] = [num(at, 4), num(at + 4, 4)]; if (size < 8) break;
    if ([0xc, 0x80000018, 0x8000001f, 0x80000023].includes(kind)) libraries.push(word(at + num(at + 8, 4)));
    if (kind === 0xd) facts.push(`it calls itself ${word(at + num(at + 8, 4))}`);
    if (kind === 0x1d) facts.push('it is signed'); if ([0x21, 0x2c].includes(kind) && num(at + 16, 4) !== 0) facts.push('part of it is encrypted, and cannot be read at rest');
    if (kind === 2) { const [table, count, text] = [num(at + 8, 4), num(at + 12, 4), num(at + 16, 4)]; for (let n = 0; n < Math.min(count, 50_000); n += 1) { const s = table + n * (wide ? 16 : 12); const type = num(s + 4, 1); if (type & 0xe0 || !(type & 1)) continue; const name = word(text + num(s, 4)); if (name) ((type & 0x0e) === 0 ? imports : exports).push(name); } }
    at += size;
  }
  return { format: 'Mach-O (macOS, iOS)', machines: [MACH_FOR[num(4, 4)] ?? `machine ${num(4, 4)}`], what: MACH_IS[num(12, 4)] ?? 'a file', libraries, imports, exports, facts };
};
const MACH = [0xfeedface, 0xfeedfacf, 0xcefaedfe, 0xcffaedfe, 0xcafebabe, 0xcafebabf];

const PE_FOR = { 0x14c: 'x86', 0x8664: 'x86-64', 0xaa64: 'arm64', 0x1c4: 'arm' };
const pe = (b) => {
  const { num, word } = eyeOn(b); const at = num(60, 4); if (word(at, 2) !== 'PE') return null; const own = at + 24; const wide = num(own, 2) === 0x20b; const count = Math.min(num(at + 6, 2), 96); const table = own + num(at + 20, 2); const place = own + (wide ? 112 : 96);
  const sections = Array.from({ length: count }, (_, i) => { const s = table + i * 40; return { name: word(s, 8), size: Math.max(num(s + 8, 4), num(s + 16, 4)), rva: num(s + 12, 4), at: num(s + 20, 4) }; });
  const where = (rva) => { const s = sections.find((x) => rva >= x.rva && rva < x.rva + x.size); return s ? rva - s.rva + s.at : -1; };
  const libraries = []; const imports = []; const exports = []; const taken = where(num(place + 8, 4));
  for (let i = 0; taken >= 0 && i < 500; i += 1) {
    const d = taken + i * 20; const name = num(d + 12, 4); if (!name) break; libraries.push(word(where(name))); const list = where(num(d, 4) || num(d + 16, 4)); if (list < 0) continue;
    for (let n = 0; n < 5000; n += 1) { const e = list + n * (wide ? 8 : 4); const rva = num(e, 4); if (!rva) break; if (num(e + (wide ? 4 : 0), 4) >>> 31) continue; const w = where(rva); if (w >= 0) imports.push(word(w + 2)); }
  }
  const given = where(num(place, 4)); if (given >= 0 && num(place, 4)) { const list = where(num(given + 32, 4)); for (let n = 0; list >= 0 && n < Math.min(num(given + 24, 4), 20_000); n += 1) { const w = where(num(list + n * 4, 4)); if (w >= 0) exports.push(word(w)); } }
  const names = sections.map((s) => s.name);
  return { format: 'PE (Windows)', machines: [PE_FOR[num(at + 4, 2)] ?? `machine ${num(at + 4, 2)}`], what: num(at + 22, 2) & 0x2000 ? 'a library' : 'a program', libraries, imports, exports, facts: [num(place + 14 * 8, 4) > 0 && 'made for .NET: most of its names are in its own tables', num(place + 4 * 8, 4) > 0 && 'it is signed', names.some((n) => /^(UPX|\.aspack|\.themida|\.vmp)/i.test(n)) && 'it was packed: what it holds is only readable once it runs'] };
};

const wasm = (b) => {
  let at = 8; const imports = []; const exports = []; const libraries = []; const num = () => { let v = 0; for (let k = 0; k < 5; k += 1) { const x = b[at]; at += 1; if (x === undefined) return 0; v += (x & 127) * 2 ** (7 * k); if (x < 128) break; } return v; };
  const word = () => { const n = num(); const w = b.toString('utf8', at, Math.min(at + n, at + LONG, b.length)).replace(/[^\x20-\x7e]/g, ''); at += n; return w; }; const limits = () => { const f = num(); num(); if (f & 1) num(); };
  while (at < b.length) {
    const id = b[at]; at += 1; const end = num() + at; if (end > b.length) break;
    if (id === 2) for (let n = Math.min(num(), 5000); n > 0 && at < end; n -= 1) { const from = word(); const name = word(); libraries.push(from); imports.push(`${from}.${name}`); const kind = b[at]; at += 1; if (kind === 0) num(); else if (kind === 1) { at += 1; limits(); } else if (kind === 2) limits(); else at += 2; }
    if (id === 7) for (let n = Math.min(num(), 5000); n > 0 && at < end; n -= 1) { exports.push(word()); at += 1; num(); }
    at = end;
  }
  return { format: 'WebAssembly', machines: ['any'], what: 'a module', libraries, imports, exports, facts: [] };
};

const ARCHIVES = [['AndroidManifest.xml', 'apk (Android)'], ['META-INF/MANIFEST.MF', 'jar (Java)']];
const archive = (b) => {
  let parts; try { parts = unzip(b, SCAN * 4); } catch { return null; } const names = Object.keys(parts); const kind = ARCHIVES.find(([n]) => Object.hasOwn(parts, n))?.[1] ?? (names.some((n) => /^Payload\/[^/]+\.app\//.test(n)) ? 'ipa (iOS)' : null); if (!kind) return null;
  const inside = Object.entries(parts).map(([name, bytes]) => ({ name, bytes, it: formatIn(bytes) })); const programs = inside.filter((x) => x.it).slice(0, 40).map((x) => ({ name: x.name, ...x.it(x.bytes) })).filter((x) => x.format);
  const manifest = parts['META-INF/MANIFEST.MF']?.toString('utf8').split(/\r?\n/).filter((l) => /^(Main-Class|Implementation-|Bundle-|Created-By|Build-Jdk|Automatic-Module-Name)/.test(l)).slice(0, 12) ?? [];
  return { format: kind, machines: only(programs.flatMap((p) => p.machines)), what: 'a package', libraries: only(programs.flatMap((p) => p.libraries)), imports: only(programs.flatMap((p) => p.imports)), exports: only(programs.flatMap((p) => p.exports)), facts: [...manifest, ...programs.map((p) => `holds ${p.name}: ${p.what}, ${p.format}, ${p.machines.join(', ')}`)], files: names, held: inside.map((x) => x.bytes) };
};

const formatIn = (b) => (b.length < 8 ? null : b.readUInt32BE(0) === 0x7f454c46 && b.length > 52 ? elf : MACH.includes(b.readUInt32BE(0)) && b.length > 28 ? mach : b.readUInt32BE(0) === 0x0061736d ? wasm : b[0] === 0x4d && b[1] === 0x5a && b.length > 64 ? pe : null);
const archived = (b) => b.length > 30 && b.readUInt32BE(0) === 0x504b0304;
export const isProgram = (b) => { try { const how = formatIn(b) ?? (archived(b) ? archive : null); return how !== null && how(b) !== null; } catch { return false; } };

// --- the words it holds -----------------------------------------------------------------------------
const wordsIn = function* (b) {
  for (const code of ['latin1', 'utf16']) {
    const text = code === 'latin1' ? b.toString('latin1', 0, Math.min(b.length, SCAN)) : null; if (text !== null) { for (const m of text.matchAll(/[\x20-\x7e\t]{5,2000}/g)) yield m[0]; continue; }
    // Windows writes many of its words on two bytes.
    for (const m of b.toString('latin1', 0, Math.min(b.length, SCAN)).matchAll(/(?:[\x20-\x7e]\0){6,1000}/g)) yield m[0].replaceAll('\0', '');
  }
};
const KINDS = [
  ['addresses', /\b(?:https?|wss?|ftp|mqtts?|amqps?|redis|postgres(?:ql)?|mysql|mongodb|grpc|unix|tcp|udp):\/\/[^\s"'<>\\^`{|}]{2,300}/gi], ['hosts', /\b(?:[a-z0-9](?:[a-z0-9-]{0,40}[a-z0-9])?\.){1,5}(?:com|net|org|io|dev|app|ai|cloud|local|internal|fr|eu|de|uk|cn|jp|co|me|tv|gov|edu)\b(?!\/|\.[a-z]|\()/g], ['numbers', /\b(?:25[0-5]|2[0-4]\d|1?\d?\d)(?:\.(?:25[0-5]|2[0-4]\d|1?\d?\d)){3}(?::\d{2,5})?\b/g],
  ['routes', /(?<![\w./:-])\/(?:api|v\d+|rest|graphql|rpc|auth|oauth2?|login|ws|health)(?:\/[\w{}:.%-]{1,60}){0,8}\b/g], ['paths', /(?<![\w./:])(?:\/(?:etc|usr|var|opt|home|tmp|dev|proc|sys|run|Library|Applications|System)\/[\w.@%+-]+(?:\/[\w.@%+-]+){0,10}|[A-Z]:\\[\w .\\-]{3,160}|~\/[\w./-]{2,160})/g],
  ['variables', /\b[A-Z][A-Z0-9]{1,30}(?:_[A-Z0-9]{1,30}){1,6}\b/g], ['commands', /\b(?:SELECT .{1,80} FROM |INSERT INTO |UPDATE .{1,40} SET |CREATE TABLE )[^\0]{1,160}/g],
];
const wordsOf = (pieces) => {
  const found = Object.fromEntries(KINDS.map(([k]) => [k, new Set()])); let hidden = 0;
  for (const b of pieces) for (const text of wordsIn(b)) { const said = hide(text); hidden += said.hidden; for (const [kind, r] of KINDS) if (found[kind].size < MOST) for (const m of said.text.matchAll(r)) found[kind].add(m[0].slice(0, LONG)); }
  return { words: Object.fromEntries(Object.entries(found).filter(([, s]) => s.size > 0).map(([k, s]) => [k, [...s].slice(0, MOST)])), hidden };
};

// → what the file says of itself, or null when it is no program
export const readProgram = (b) => {
  const how = formatIn(b) ?? (archived(b) ? archive : null); let read; try { read = how?.(b) ?? null; } catch { return null; } if (!read) return null;
  const { held = [b], ...rest } = read; const { words, hidden } = wordsOf(held);
  return { kind: 'program', ...rest, size: b.length, libraries: only(rest.libraries.filter(Boolean)), imports: only(rest.imports), exports: only(rest.exports), of: { imports: new Set(rest.imports).size, exports: new Set(rest.exports).size }, facts: rest.facts.filter(Boolean), words, hidden };
};
