// THE TAGS OF AN XML PART, as the programs that open the file read them: either kind of quote, any prefix, a character by its
// number, a CDATA section, a comment in the middle of a word. Whoever looks for something forbidden has to see the same file
// as they do. One pass from the first tag to the last: nothing in a part makes it longer than the part.

const NAMED = { lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' };
export const unxml = (s) => (s.includes('&') ? s.replace(/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|(lt|gt|quot|apos|amp));/gi, (all, x, d, name) => { if (name) return NAMED[name.toLowerCase()]; const c = parseInt(x ?? d, x ? 16 : 10); return c > 0 && c < 0x110000 ? String.fromCodePoint(c) : ' '; }) : s);
const escaped = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// Without its comments, and with its CDATA written as any other text.
const bare = (xml) => {
  let out = ''; let at = 0;
  for (;;) {
    const next = xml.indexOf('<!', at); if (next < 0) return out + xml.slice(at); out += xml.slice(at, next); const kind = xml.startsWith('<!--', next) ? ['<!--', '-->'] : xml.startsWith('<![CDATA[', next) ? ['<![CDATA[', ']]>'] : ['<!', '>'];
    const end = xml.indexOf(kind[1], next + kind[0].length); const inside = xml.slice(next + kind[0].length, end < 0 ? undefined : end); if (kind[1] === ']]>') out += escaped(inside); if (end < 0) return out; at = end + kind[1].length;
  }
};
// → each tag of these names, whatever its prefix: { name, closes, alone, more: its attributes as they are written, text: what follows it }
export const tags = function* tags(xml, ...names) {
  const all = new RegExp(`<(/?)(?:[\\w.-]+:)?(${names.join('|')})(?=[\\s/>])((?:[^<>"']|"[^"<]*"|'[^'<]*')*)>([^<]*)`, 'g');
  for (const [, slash, name, more, text] of bare(xml).matchAll(all)) yield { name, closes: slash === '/', alone: more.endsWith('/'), more, text: unxml(text) };
};
// One attribute, whatever its prefix. → undefined when it has none
export const attribute = ({ more }, name) => { const m = new RegExp(`(?:^|\\s)(?:[\\w.-]+:)?${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`).exec(more); return m ? unxml(m[1] ?? m[2]) : undefined; };
// Why a part is not read as the text it seems to be, or null. No program of the trade writes one of these.
export const unread = (bytes) => {
  if (bytes.includes(0) || (bytes[0] === 0xff && bytes[1] === 0xfe) || (bytes[0] === 0xfe && bytes[1] === 0xff)) return 'is not written in UTF-8';
  const head = bytes.toString('latin1', 0, 200); const said = /^(?:\xef\xbb\xbf)?\s*<\?xml\b[^>]*?\bencoding\s*=\s*["']([^"']*)/.exec(head)?.[1]; if (said !== undefined && !/^(utf-8|us-ascii)$/i.test(said)) return 'is not written in UTF-8';
  return bytes.includes('<!DOCTYPE') || bytes.includes('<!ENTITY') ? 'declares words of its own' : null;
};
