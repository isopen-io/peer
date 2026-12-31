// AN OFFICE FILE is a zip of XML parts. Written here with what Node holds, so that a document needs no program installed.
// The same parts always give the same bytes: no date, no random name.

import { crc32, deflateRawSync, inflateRawSync } from 'node:zlib';

// XML forbids most control characters, even escaped: one of them, and Word calls the file broken.
export const xml = (s) => String(s).replace(/[^\t\n\r\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
export const NS = { r: REL, a: 'http://schemas.openxmlformats.org/drawingml/2006/main', pic: 'http://schemas.openxmlformats.org/drawingml/2006/picture' };
// `list`: [id, kind of part, target, 'External' for an address].
export const relations = (list) => `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list.map(([id, type, target, mode]) => `<Relationship Id="${id}" Type="${type.startsWith('http') ? type : `${REL}/${type}`}" Target="${xml(target)}"${mode ? ` TargetMode="${mode}"` : ''}/>`).join('')}</Relationships>`;

// 1 January 1980, the first day a zip knows.
const DAY = 0x21;
export const zip = (parts) => {
  const all = Object.entries(parts).map(([name, content]) => { const data = Buffer.isBuffer(content) ? content : Buffer.from(content); return { name: Buffer.from(name), data, small: deflateRawSync(data), crc: crc32(data) }; });
  const same = ({ name, data, small, crc }) => { const b = Buffer.alloc(26); b.writeUInt16LE(20, 0); b.writeUInt16LE(0x800, 2); b.writeUInt16LE(8, 4); b.writeUInt16LE(DAY, 8); b.writeUInt32LE(crc, 10); b.writeUInt32LE(small.length, 14); b.writeUInt32LE(data.length, 18); b.writeUInt16LE(name.length, 22); return b; };
  let at = 0; const files = []; const directory = [];
  for (const f of all) {
    const local = Buffer.concat([Buffer.from('PK\x03\x04', 'latin1'), same(f), f.name, f.small]);
    const more = Buffer.alloc(14); more.writeUInt32LE(at, 10);
    directory.push(Buffer.concat([Buffer.from('PK\x01\x02\x14\x00', 'latin1'), same(f), more, f.name])); files.push(local); at += local.length;
  }
  const listed = Buffer.concat(directory); const end = Buffer.alloc(22); end.write('PK\x05\x06', 0, 'latin1');
  end.writeUInt16LE(all.length, 8); end.writeUInt16LE(all.length, 10); end.writeUInt32LE(listed.length, 12); end.writeUInt32LE(at, 16);
  return Buffer.concat([...files, listed, end]);
};

// What every office file says of itself. `ai`: a model wrote its text, and whoever opens the file can read so.
export const core = ({ title, author, language, ai }) => `${HEAD}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${xml(title ?? '')}</dc:title><dc:creator>${xml(author ?? '')}</dc:creator>${ai ? '<cp:keywords>AI-generated</cp:keywords><dc:description>The text of this file was written by an AI model, with Peer.</dc:description>' : ''}${language ? `<dc:language>${xml(language)}</dc:language>` : ''}</cp:coreProperties>`;
export const office = ({ main, type, parts, types, title, author, language, ai }) => zip({
  '[Content_Types].xml': `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpg" ContentType="image/jpeg"/>${[[main, type], ...types, ['docProps/core.xml', 'application/vnd.openxmlformats-package.core-properties+xml']].map(([part, t]) => `<Override PartName="/${part}" ContentType="${t}"/>`).join('')}</Types>`,
  '_rels/.rels': relations([['rId1', 'officeDocument', main], ['rId2', 'http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties', 'docProps/core.xml']]),
  'docProps/core.xml': core({ title, author, language: language ?? 'en', ai }),
  ...parts,
});

// The size of a picture, in points of the screen, from its first bytes. Null when it is neither a png nor a jpg.
export const sizeOf = (b) => {
  if (b.length > 24 && b.toString('latin1', 1, 4) === 'PNG') return { type: 'png', width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  for (let i = 2; i + 9 < b.length && b[i] === 0xff;) { const mark = b[i + 1]; if (mark >= 0xc0 && mark <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(mark)) return { type: 'jpg', width: b.readUInt16BE(i + 7), height: b.readUInt16BE(i + 5) }; i += 2 + b.readUInt16BE(i + 2); }
  return null;
};
export const within = ({ width, height }, most) => { const k = Math.min(most.width / width, most.height / height); return { width: Math.round(width * k), height: Math.round(height * k) }; };
export const pictureXml = (id, rel, alt, { width, height }, ns = 'pic', at = { x: 0, y: 0 }) => `<${ns}:pic${ns === 'pic' ? ` xmlns:pic="${NS.pic}"` : ''}><${ns}:nvPicPr><${ns}:cNvPr id="${id}" name="Picture ${id}" descr="${xml(alt)}"/><${ns}:cNvPicPr><a:picLocks noChangeAspect="1"/></${ns}:cNvPicPr>${ns === 'p' ? '<p:nvPr/>' : ''}</${ns}:nvPicPr><${ns}:blipFill><a:blip r:embed="${rel}"/><a:stretch><a:fillRect/></a:stretch></${ns}:blipFill><${ns}:spPr><a:xfrm><a:off x="${at.x}" y="${at.y}"/><a:ext cx="${width}" cy="${height}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></${ns}:spPr></${ns}:pic>`;

// --- reading ----------------------------------------------------------------------------------------
// A file that a script made is as hostile as its author: its sizes are checked before anything is unpacked.
const LARGE = 300 * 1024 ** 2;
export const unzip = (b, most = LARGE) => {
  const cannot = (why) => { throw new Error(`it is not an office file: ${why}`); };
  let end = -1; for (let i = b.length - 22; i >= Math.max(0, b.length - 65_557); i -= 1) if (b.readUInt32LE(i) === 0x06054b50) { end = i; break; } if (end < 0) cannot('no zip directory');
  const count = b.readUInt16LE(end + 10); let at = b.readUInt32LE(end + 16); const parts = {}; let all = 0; if (count > 5000) cannot(`${count} parts`);
  for (let i = 0; i < count; i += 1) {
    if (at + 46 > b.length || b.readUInt32LE(at) !== 0x02014b50) cannot('its directory is broken');
    const [flags, method, small, size, n, m, k, from] = [b.readUInt16LE(at + 8), b.readUInt16LE(at + 10), b.readUInt32LE(at + 20), b.readUInt32LE(at + 24), b.readUInt16LE(at + 28), b.readUInt16LE(at + 30), b.readUInt16LE(at + 32), b.readUInt32LE(at + 42)];
    const name = b.toString('utf8', at + 46, at + 46 + n); at += 46 + n + m + k; all += size;
    if (flags & 1) cannot('it is encrypted'); if (![0, 8].includes(method)) cannot(`compression ${method}`); if (all > most) cannot(`more than ${most / 1024 ** 2} MB once unpacked`); if (name.endsWith('/')) continue;
    if (from + 30 > b.length || b.readUInt32LE(from) !== 0x04034b50) cannot(`${name} is missing`); if (Object.hasOwn(parts, name) || name.split('/').includes('..') || name.startsWith('/')) cannot(`the name ${name}`);
    const start = from + 30 + b.readUInt16LE(from + 26) + b.readUInt16LE(from + 28); const packed = b.subarray(start, start + small); let data; try { data = method === 0 ? Buffer.from(packed) : inflateRawSync(packed, { maxOutputLength: Math.max(1, size) }); } catch { cannot(`${name} does not unpack`); }
    if (data.length !== size) cannot(`${name} is cut`); parts[name] = data;
  }
  return parts;
};
