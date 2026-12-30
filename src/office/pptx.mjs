// A PRESENTATION from its text: real titles and lists in the places of a master, so that a person changes the look of all
// the slides at once. The size of the words follows how many there are, and what cannot fit is refused before.

import { HEAD, NS, office, pictureXml, relations, sizeOf, within, xml } from './package.mjs';
import { address, blockProblems, blocksOf, inline, plainOf } from './markdown.mjs';

const P = 'http://schemas.openxmlformats.org/presentationml/2006/main'; const TYPE = 'application/vnd.openxmlformats-officedocument';
const WIDE = 12_192_000; const HIGH = 6_858_000; const EDGE = 640_000; const PT = 12_700;
const BODY = { x: EDGE, y: 1_650_000, width: WIDE - 2 * EDGE, height: 4_450_000 }; const GAP = 400_000; const HALF = Math.floor((BODY.width - GAP) / 2);

// --- the slides -------------------------------------------------------------------------------------
// "---" between two slides, "# " for the title, "||" alone on a line between two columns, "Notes:" for what is only said.
export const slidesOf = (body) => {
  const parts = ['']; let code = false;
  for (const l of body.split('\n')) { if (/^(```|~~~)/.test(l)) code = !code; if (!code && /^-{3,}\s*$/.test(l)) parts.push(''); else parts[parts.length - 1] += `${l}\n`; }
  return parts.map((text) => {
    const [shown, ...said] = text.split(/^Notes?\s*:[ \t]*/mi); const [left, ...right] = shown.split(/^\|\|\s*$/m);
    const [first, ...rest] = blocksOf(left); const titled = first?.type === 'heading';
    return { title: titled ? first.text : '', columns: [titled ? rest : [first, ...rest].filter(Boolean), ...right.map(blocksOf)], notes: said.join('\n').trim(), empty: text.trim() === '' };
  }).filter((s) => !s.empty);
};
// How a slide is laid out follows from what it holds.
const layoutOf = (s, i) => (s.columns.length > 1 ? 'columns' : s.columns[0].every((b) => b.type === 'text') && s.columns[0].length <= 1 ? (i === 0 ? 'title' : 'section') : 'content');

// Lines of text that a box takes at a size. The width of a letter is that of a common font: a rough measure, on the safe side.
const linesAt = (text, size, width) => Math.max(1, Math.ceil((plainOf(text).length * size * 0.52 * PT) / width));
const wordsIn = (blocks) => blocks.flatMap((b) => (b.type === 'list' ? b.items.map((it) => ({ text: it.text, level: it.level, bullet: true, ordered: it.ordered })) : ['text', 'quote', 'heading'].includes(b.type) ? [{ text: b.text, level: 0, quote: b.type === 'quote', strong: b.type === 'heading' }] : b.type === 'code' ? b.text.split('\n').map((text) => ({ text, level: 0, code: true })) : []));
const heightOf = (words, size, width) => words.reduce((h, w) => { const at = size - w.level * 2; return h + (w.code ? 1 : linesAt(w.text, at, width - (w.level + 1) * 340_000)) * at * 1.2 * PT + (w.code ? 0 : 6 * PT); }, 0);
const SIZES = [24, 22, 20, 18, 16, 14];
const fit = (words, box) => SIZES.find((size) => heightOf(words, size, box.width) <= box.height);
const LINES = ['L', 'R', 'T'].map((e) => `<a:ln${e} w="0"><a:noFill/></a:ln${e}>`).join('') + '<a:lnB w="9525"><a:solidFill><a:srgbClr val="BFBFBF"/></a:solidFill></a:lnB>';
const tableSize = (t, box) => [18, 16, 14, 12, 11].find((size) => { const wide = widthsOf(t, box.width); return [t.head, ...t.rows].reduce((h, r) => h + Math.max(...r.map((c, i) => linesAt(c, size, (wide[i] ?? wide[0]) - 180_000))) * size * 1.2 * PT + 100_000, 0) <= box.height; });
const widthsOf = (t, width) => { const long = t.head.map((h, i) => Math.min(40, Math.max(6, ...[h, ...t.rows.map((r) => r[i] ?? '')].map((c) => plainOf(c).length)))); const all = long.reduce((a, b) => a + b, 0); return long.map((n) => Math.floor((n / all) * width)); };
// One column holds words, or one table, or one picture, or words above one of the two.
const split = (blocks) => { const thing = blocks.find((b) => ['table', 'picture'].includes(b.type)); return { thing, words: wordsIn(blocks) }; };
const boxesFor = (blocks, box) => {
  const { thing, words } = split(blocks); if (!thing) return { words, wordsBox: box };
  if (words.length === 0) return { words, thing, thingBox: box };
  const used = Math.min(box.height * 0.45, heightOf(words, 18, box.width) + 80_000); return { words, wordsBox: { ...box, height: Math.round(used) }, thing, thingBox: { ...box, y: Math.round(box.y + used), height: Math.round(box.height - used) } };
};
const boxesOf = (s) => (s.columns.length > 1 ? s.columns.map((_, i) => ({ ...BODY, x: BODY.x + i * (HALF + GAP), width: HALF })) : [BODY]);

export const slideProblems = (body, { picture } = {}) => {
  const slides = slidesOf(body); if (slides.length === 0) return ['it holds no slide'];
  return [...(slides.length > 60 ? [`${slides.length} slides, 60 at most`] : []), ...slides.flatMap((s, i) => {
    const wrong = [];
    if (s.title === '') wrong.push('it needs a title: its first line is "# " and what the slide says');
    if (plainOf(s.title).length > 90) wrong.push(`its title has ${plainOf(s.title).length} characters, 90 at most`);
    if (s.columns.length > 2) wrong.push('two columns at most');
    s.columns.forEach((blocks, c) => {
      const things = blocks.filter((b) => ['table', 'picture'].includes(b.type)); if (things.length > 1) { wrong.push('one table or one picture for each column: put the other on another slide'); return; }
      wrong.push(...blockProblems(blocks, { picture })); const box = boxesOf(s)[c] ?? BODY; const { words, wordsBox, thing, thingBox } = boxesFor(blocks, box);
      if (words.length > 0 && !fit(words, wordsBox)) wrong.push('it holds more words than it can show: say less, or make two slides of it');
      if (thing?.type === 'table' && thing.rows.every((r) => r.length === thing.head.length) && !tableSize(thing, thingBox)) wrong.push('its table is too large to be read: keep what matters, or make two slides of it');
    });
    return wrong.map((w) => `slide ${i + 1}: ${w}`);
  })];
};

// --- the file ---------------------------------------------------------------------------------------
const position = ({ x, y, width, height }, ns = 'a') => `<${ns}:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${width}" cy="${height}"/></${ns}:xfrm>`;
const GROUP = '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';
const shape = ({ id, name, ph, box, text, body = '', fill }) => `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${name}"/><p:cNvSpPr>${ph ? '<a:spLocks noGrp="1"/>' : ''}</p:cNvSpPr><p:nvPr${ph || !fill ? '' : ' userDrawn="1"'}>${ph ? `<p:ph ${ph}/>` : ''}</p:nvPr></p:nvSpPr><p:spPr>${box ? position(box) : ''}${fill ? `<a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:solidFill><a:schemeClr val="${fill}"/></a:solidFill><a:ln><a:noFill/></a:ln>` : ''}</p:spPr><p:txBody><a:bodyPr${body}/><a:lstStyle/>${text ?? '<a:p><a:endParaRPr/></a:p>'}</p:txBody></p:sp>`;
const root = (tag, inside) => `${HEAD}<p:${tag} xmlns:a="${NS.a}" xmlns:r="${NS.r}" xmlns:p="${P}"${inside.more ?? ''}>${inside.xml}</p:${tag}>`;
const LAYOUTS = { title: 'title', section: 'secHead', content: 'obj', columns: 'twoObj' }; const ORDER = Object.keys(LAYOUTS);
const BIG = { x: 1_000_000, y: 2_000_000, width: WIDE - 2_000_000, height: 1_700_000 }; const UNDER = { ...BIG, y: 3_800_000, height: 1_100_000 };
const TITLE = { x: EDGE, y: 420_000, width: WIDE - 2 * EDGE, height: 1_000_000 };
const theme = (name, accent, font) => `${HEAD}<a:theme xmlns:a="${NS.a}" name="${name}"><a:themeElements><a:clrScheme name="${name}"><a:dk1><a:srgbClr val="1F1F1F"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="${accent}"/></a:dk2><a:lt2><a:srgbClr val="F2F2F2"/></a:lt2>${[accent, '2E8B57', 'C55A11', '7F6000', '6A3D9A', '595959'].map((c, i) => `<a:accent${i + 1}><a:srgbClr val="${c}"/></a:accent${i + 1}>`).join('')}<a:hlink><a:srgbClr val="0563C1"/></a:hlink><a:folHlink><a:srgbClr val="954F72"/></a:folHlink></a:clrScheme><a:fontScheme name="${name}">${['majorFont', 'minorFont'].map((f) => `<a:${f}><a:latin typeface="${xml(font)}"/><a:ea typeface=""/><a:cs typeface=""/></a:${f}>`).join('')}</a:fontScheme><a:fmtScheme name="${name}"><a:fillStyleLst>${'<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>'.repeat(3)}</a:fillStyleLst><a:lnStyleLst>${'<a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln>'.repeat(3)}</a:lnStyleLst><a:effectStyleLst>${'<a:effectStyle><a:effectLst/></a:effectStyle>'.repeat(3)}</a:effectStyleLst><a:bgFillStyleLst>${'<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>'.repeat(3)}</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`;
const COLORS = '<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>';

export const pptx = ({ settings: s, body, picture, ai }) => {
  const accent = s.accent.slice(1).toUpperCase(); const slides = slidesOf(body); const media = {}; const parts = {}; const types = []; const lang = xml(s.language);
  const file = (path) => { const bytes = picture(path); const { type } = sizeOf(bytes); const known = Object.entries(media).find(([, b]) => b.equals(bytes)); if (known) return known[0]; const name = `picture${Object.keys(media).length + 1}.${type}`; media[name] = bytes; return name; };
  slides.forEach((slide, i) => {
    const kind = layoutOf(slide, i); const rels = [['rId1', 'slideLayout', `../slideLayouts/slideLayout${ORDER.indexOf(kind) + 1}.xml`]]; let id = 1; const next = () => { id += 1; return id; };
    const rel = (type, target, mode) => { rels.push([`rId${rels.length + 1}`, type, target, mode].filter(Boolean)); return `rId${rels.length}`; };
    const runs = (text, { size, bold, code, color, font } = {}) => inline(text).map((r) => `<a:r><a:rPr lang="${lang}"${size ? ` sz="${size * 100}"` : ''}${bold || r.bold ? ' b="1"' : ''}${r.italic ? ' i="1"' : ''}${r.strike ? ' strike="sngStrike"' : ''}>${color ? `<a:solidFill><a:schemeClr val="${color}"/></a:solidFill>` : ''}${code || r.code ? '<a:latin typeface="Consolas"/>' : font ? `<a:latin typeface="${font}"/>` : ''}${address(r.link) ? `<a:hlinkClick r:id="${rel('hyperlink', r.link, 'External')}"/>` : ''}</a:rPr><a:t>${xml(r.text)}</a:t></a:r>`).join('');
    const said = (words, size) => words.map((w) => { const at = size - w.level * 2; const mark = w.bullet ? (w.ordered ? '<a:buFont typeface="+mj-lt"/><a:buAutoNum type="arabicPeriod"/>' : '') : '<a:buNone/>'; return `<a:p><a:pPr${w.bullet ? ` lvl="${w.level}"` : ' marL="0" indent="0"'}>${w.code ? '<a:spcBef><a:spcPts val="0"/></a:spcBef>' : ''}${mark}</a:pPr>${w.code ? `<a:r><a:rPr lang="${lang}" sz="${at * 100}"><a:latin typeface="Consolas"/></a:rPr><a:t>${xml(w.text)}</a:t></a:r>` : runs(w.quote ? `*${w.text.replace(/\n/g, ' ')}*` : w.text, { size: at, bold: w.strong, color: w.quote ? 'tx2' : undefined })}</a:p>`; }).join('');
    const tableOf = (t, box) => {
      const size = tableSize(t, box); const wide = widthsOf(t, box.width); const cell = (c, k, head, odd) => `<a:tc><a:txBody><a:bodyPr/><a:lstStyle/><a:p><a:pPr algn="${{ right: 'r', center: 'ctr' }[t.align[k]] ?? 'l'}"/>${runs(c, { size, bold: head, color: head ? 'bg1' : 'tx1', font: '+mn-lt' }) || `<a:endParaRPr lang="${lang}" sz="${size * 100}"/>`}</a:p></a:txBody><a:tcPr anchor="ctr">${LINES}${head ? '<a:solidFill><a:schemeClr val="accent1"/></a:solidFill>' : odd ? '<a:solidFill><a:schemeClr val="bg2"/></a:solidFill>' : '<a:noFill/>'}</a:tcPr></a:tc>`;
      return `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="${next()}" name="Table ${id}"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr>${position({ ...box, height: (t.rows.length + 1) * (size * 1.2 * PT + 100_000) | 0 }, 'p')}<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr firstRow="1" bandRow="1"/><a:tblGrid>${wide.map((w) => `<a:gridCol w="${w}"/>`).join('')}</a:tblGrid>${[t.head, ...t.rows].map((r, k) => `<a:tr h="${(size * 1.2 * PT + 100_000) | 0}">${t.head.map((_, c) => cell(r[c] ?? '', c, k === 0, k % 2 === 0)).join('')}</a:tr>`).join('')}</a:tbl></a:graphicData></a:graphic></p:graphicFrame>`;
    };
    const pictureOf = (b, box) => { const size = within(sizeOf(picture(b.path)), box); return pictureXml(next(), rel('image', `../media/${file(b.path)}`), b.alt, size, 'p', { x: Math.round(box.x + (box.width - size.width) / 2), y: Math.round(box.y + (box.height - size.height) / 2) }); };
    const column = (blocks, box, idx) => { const { words, wordsBox, thing, thingBox } = boxesFor(blocks, box); return `${words.length > 0 ? shape({ id: next(), name: `Content ${id}`, ph: `idx="${idx}"${kind === 'columns' ? ' sz="half"' : ''}`, box: thing ? wordsBox : undefined, text: said(words, fit(words, wordsBox)) }) : ''}${thing ? (thing.type === 'table' ? tableOf : pictureOf)(thing, thingBox) : ''}`; };
    const large = ['title', 'section'].includes(kind);
    const title = shape({ id: next(), name: 'Title', ph: kind === 'title' ? 'type="ctrTitle"' : 'type="title"', text: `<a:p>${runs(slide.title)}</a:p>` });
    const under = [plainOf(slide.columns[0][0]?.text ?? ''), i === 0 ? [s.author, s.date].filter(Boolean).join(' · ') : ''].filter(Boolean);
    const rest = large ? (under.length > 0 ? shape({ id: next(), name: 'Subtitle', ph: kind === 'title' ? 'type="subTitle" idx="1"' : 'type="body" idx="1"', text: under.map((u) => `<a:p>${runs(u.replace(/([\\`*_[\]~])/g, '\\$1'))}</a:p>`).join('') }) : '') : slide.columns.map((blocks, c) => column(blocks, boxesOf(slide)[c], c + 1)).join('');
    const number = large ? '' : shape({ id: next(), name: 'Slide Number', ph: 'type="sldNum" sz="quarter" idx="12"', text: `<a:p><a:fld id="{00000000-0000-4000-8000-000000000001}" type="slidenum"><a:rPr lang="${lang}"/><a:t>${i + 1}</a:t></a:fld></a:p>` });
    parts[`ppt/slides/slide${i + 1}.xml`] = root('sld', { xml: `<p:cSld><p:spTree>${GROUP}${title}${rest}${number}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>` }); types.push([`ppt/slides/slide${i + 1}.xml`, `${TYPE}.presentationml.slide+xml`]);
    if (slide.notes) {
      parts[`ppt/notesSlides/notesSlide${i + 1}.xml`] = root('notes', { xml: `<p:cSld><p:spTree>${GROUP}<p:sp><p:nvSpPr><p:cNvPr id="2" name="Slide"/><p:cNvSpPr><a:spLocks noGrp="1" noRot="1" noChangeAspect="1"/></p:cNvSpPr><p:nvPr><p:ph type="sldImg"/></p:nvPr></p:nvSpPr><p:spPr/></p:sp>${shape({ id: 3, name: 'Notes', ph: 'type="body" idx="1"', text: slide.notes.split(/\n+/).map((l) => `<a:p><a:r><a:rPr lang="${lang}"/><a:t>${xml(plainOf(l))}</a:t></a:r></a:p>`).join('') })}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>` });
      parts[`ppt/notesSlides/_rels/notesSlide${i + 1}.xml.rels`] = relations([['rId1', 'notesMaster', '../notesMasters/notesMaster1.xml'], ['rId2', 'slide', `../slides/slide${i + 1}.xml`]]); types.push([`ppt/notesSlides/notesSlide${i + 1}.xml`, `${TYPE}.presentationml.notesSlide+xml`]); rel('notesSlide', `../notesSlides/notesSlide${i + 1}.xml`);
    }
    parts[`ppt/slides/_rels/slide${i + 1}.xml.rels`] = relations(rels);
  });
  const dark = '<p:bg><p:bgPr><a:solidFill><a:schemeClr val="tx2"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>'; const white = (size, bold) => ` anchor="b"><a:normAutofit/></a:bodyPr><a:lstStyle><a:lvl1pPr algn="l" marL="0" indent="0"><a:buNone/><a:defRPr sz="${size * 100}"${bold ? ' b="1"' : ''}><a:solidFill><a:schemeClr val="bg1"/></a:solidFill></a:defRPr></a:lvl1pPr></a:lstStyle>`;
  const onDark = (sp, size, bold) => sp.replace(/<a:bodyPr\/><a:lstStyle\/>/, `<a:bodyPr${white(size, bold)}`);
  ORDER.forEach((kind, i) => {
    const large = ['title', 'section'].includes(kind);
    const inside = large ? `${onDark(shape({ id: 2, name: 'Title', ph: kind === 'title' ? 'type="ctrTitle"' : 'type="title"', box: BIG }), kind === 'title' ? 44 : 38, true)}${onDark(shape({ id: 3, name: 'Subtitle', ph: kind === 'title' ? 'type="subTitle" idx="1"' : 'type="body" idx="1"', box: UNDER }), 22).replace('anchor="b"', 'anchor="t"')}`
      : `${shape({ id: 2, name: 'Title', ph: 'type="title"' })}${(kind === 'columns' ? [0, 1] : [0]).map((c) => shape({ id: 3 + c, name: `Content ${c + 1}`, ph: `idx="${c + 1}"${kind === 'columns' ? ' sz="half"' : ''}`, box: kind === 'columns' ? { ...BODY, x: BODY.x + c * (HALF + GAP), width: HALF } : BODY })).join('')}${shape({ id: 9, name: 'Slide Number', ph: 'type="sldNum" sz="quarter" idx="12"' })}`;
    parts[`ppt/slideLayouts/slideLayout${i + 1}.xml`] = root('sldLayout', { more: ` type="${LAYOUTS[kind]}" preserve="1"${large ? ' showMasterSp="0"' : ''}`, xml: `<p:cSld name="${kind[0].toUpperCase()}${kind.slice(1)}">${large ? dark : ''}<p:spTree>${GROUP}${inside}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>` });
    parts[`ppt/slideLayouts/_rels/slideLayout${i + 1}.xml.rels`] = relations([['rId1', 'slideMaster', '../slideMasters/slideMaster1.xml']]); types.push([`ppt/slideLayouts/slideLayout${i + 1}.xml`, `${TYPE}.presentationml.slideLayout+xml`]);
  });
  const level = (n) => `<a:lvl${n + 1}pPr marL="${300_000 * (n + 1)}" indent="-300000"><a:spcBef><a:spcPts val="600"/></a:spcBef><a:buClr><a:schemeClr val="accent1"/></a:buClr><a:buFont typeface="Arial"/><a:buChar char="${n % 2 ? '–' : '•'}"/><a:defRPr sz="${(22 - n * 2) * 100}"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="+mn-lt"/></a:defRPr></a:lvl${n + 1}pPr>`;
  const master = `<p:cSld><p:bg><p:bgPr><a:solidFill><a:schemeClr val="bg1"/></a:solidFill><a:effectLst/></p:bgPr></p:bg><p:spTree>${GROUP}${shape({ id: 7, name: 'Band', box: { x: 0, y: 0, width: WIDE, height: 110_000 }, fill: 'accent1' })}${shape({ id: 2, name: 'Title', ph: 'type="title"', box: TITLE, body: ' anchor="b"' })}${shape({ id: 3, name: 'Text', ph: 'type="body" idx="1"', box: BODY })}${shape({ id: 4, name: 'Slide Number', ph: 'type="sldNum" sz="quarter" idx="4"', box: { x: WIDE - EDGE - 900_000, y: HIGH - 480_000, width: 900_000, height: 300_000 } }).replace('<a:lstStyle/>', '<a:lstStyle><a:lvl1pPr algn="r"><a:defRPr sz="1200"><a:solidFill><a:schemeClr val="accent6"/></a:solidFill></a:defRPr></a:lvl1pPr></a:lstStyle>')}</p:spTree></p:cSld>`;
  const noted = slides.some((x) => x.notes);
  parts['ppt/slideMasters/slideMaster1.xml'] = root('sldMaster', { xml: `${master}${COLORS}<p:sldLayoutIdLst>${ORDER.map((_, i) => `<p:sldLayoutId id="${2_147_483_649 + i}" r:id="rId${i + 1}"/>`).join('')}</p:sldLayoutIdLst><p:txStyles><p:titleStyle><a:lvl1pPr algn="l"><a:lnSpc><a:spcPct val="90000"/></a:lnSpc><a:buNone/><a:defRPr sz="3000" b="1"><a:solidFill><a:schemeClr val="tx2"/></a:solidFill><a:latin typeface="+mj-lt"/></a:defRPr></a:lvl1pPr></p:titleStyle><p:bodyStyle>${[0, 1, 2, 3].map(level).join('')}</p:bodyStyle><p:otherStyle><a:lvl1pPr><a:defRPr sz="1800"/></a:lvl1pPr></p:otherStyle></p:txStyles>` });
  parts['ppt/slideMasters/_rels/slideMaster1.xml.rels'] = relations([...ORDER.map((_, i) => [`rId${i + 1}`, 'slideLayout', `../slideLayouts/slideLayout${i + 1}.xml`]), [`rId${ORDER.length + 1}`, 'theme', '../theme/theme1.xml']]);
  parts['ppt/theme/theme1.xml'] = theme('Peer', accent, s.font); types.push(['ppt/slideMasters/slideMaster1.xml', `${TYPE}.presentationml.slideMaster+xml`], ['ppt/theme/theme1.xml', `${TYPE}.theme+xml`]);
  if (noted) {
    parts['ppt/notesMasters/notesMaster1.xml'] = root('notesMaster', { xml: `<p:cSld><p:bg><p:bgPr><a:solidFill><a:schemeClr val="bg1"/></a:solidFill><a:effectLst/></p:bgPr></p:bg><p:spTree>${GROUP}<p:sp><p:nvSpPr><p:cNvPr id="2" name="Slide"/><p:cNvSpPr><a:spLocks noGrp="1" noRot="1" noChangeAspect="1"/></p:cNvSpPr><p:nvPr><p:ph type="sldImg" idx="2"/></p:nvPr></p:nvSpPr><p:spPr>${position({ x: 685_800, y: 1_143_000, width: 5_486_400, height: 3_086_100 })}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:sp>${shape({ id: 3, name: 'Notes', ph: 'type="body" sz="quarter" idx="3"', box: { x: 685_800, y: 4_400_550, width: 5_486_400, height: 3_600_450 } })}</p:spTree></p:cSld>${COLORS}` });
    parts['ppt/notesMasters/_rels/notesMaster1.xml.rels'] = relations([['rId1', 'theme', '../theme/theme2.xml']]); parts['ppt/theme/theme2.xml'] = theme('Notes', accent, s.font); types.push(['ppt/notesMasters/notesMaster1.xml', `${TYPE}.presentationml.notesMaster+xml`], ['ppt/theme/theme2.xml', `${TYPE}.theme+xml`]);
  }
  const first = slides.length + 2;
  parts['ppt/presentation.xml'] = root('presentation', { xml: `<p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>${noted ? `<p:notesMasterIdLst><p:notesMasterId r:id="rId${first}"/></p:notesMasterIdLst>` : ''}<p:sldIdLst>${slides.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 2}"/>`).join('')}</p:sldIdLst><p:sldSz cx="${WIDE}" cy="${HIGH}"/><p:notesSz cx="6858000" cy="9144000"/>` });
  parts['ppt/_rels/presentation.xml.rels'] = relations([['rId1', 'slideMaster', 'slideMasters/slideMaster1.xml'], ...slides.map((_, i) => [`rId${i + 2}`, 'slide', `slides/slide${i + 1}.xml`]), ...(noted ? [[`rId${first}`, 'notesMaster', 'notesMasters/notesMaster1.xml']] : []), [`rId${first + 1}`, 'theme', 'theme/theme1.xml']]);
  Object.entries(media).forEach(([name, bytes]) => { parts[`ppt/media/${name}`] = bytes; });
  return office({ main: 'ppt/presentation.xml', type: `${TYPE}.presentationml.presentation.main+xml`, types, parts, title: s.title ?? plainOf(slides[0].title), author: s.author, language: s.language, ai });
};
