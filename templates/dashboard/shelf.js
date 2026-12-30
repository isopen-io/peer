// What the page works out of the documents: those written here, the files that were sent and what the sessions made, as one
// list. No screen here and no request, so each rule is tested without a browser.
import { hashOf, many } from './words.js';

// What is written here.
export const PAPER_KINDS = {
  document: { label: 'Document', many: 'Texts', icon: 'doc', hint: 'A report, an offer, a guide: a Word file', example: 'Offer for the new shop' }, slides: { label: 'Presentation', many: 'Slides', icon: 'slides', hint: 'Slides and their notes: a PowerPoint file', example: 'What we learned' },
  sheet: { label: 'Workbook', many: 'Workbooks', icon: 'sheet', hint: 'Tables that count: an Excel or CSV file', example: 'What it costs' },
};
export const FILE_WORDS = { docx: 'Word (.docx)', pptx: 'PowerPoint (.pptx)', xlsx: 'Excel (.xlsx)', csv: 'This sheet, in values (.csv)', pdf: 'PDF (.pdf)', md: 'Its text (.md)', yaml: 'Its text (.yaml)' };
// What a file may be besides, when it was sent or when a session made it.
const LOOKS = {
  ...PAPER_KINDS, text: { label: 'Plain text', many: 'Plain texts', icon: 'doc' }, image: { label: 'Picture', many: 'Pictures', icon: 'image' }, diagram: { label: 'Diagram', many: 'Diagrams', icon: 'diagram' }, design: { label: 'Design', many: 'Designs', icon: 'image' },
  sound: { label: 'Sound', many: 'Sounds', icon: 'music' }, voice: { label: 'Voice', many: 'Voices', icon: 'music' }, music: { label: 'Music', many: 'Music', icon: 'music' }, video: { label: 'Video', many: 'Videos', icon: 'film' }, '3d': { label: '3D model', many: '3D models', icon: 'box' },
};
export const lookOf = (kind) => (Object.hasOwn(LOOKS, kind) ? LOOKS[kind] : { label: 'File', many: 'Other files', icon: 'doc' });

// --- who may do what ---------------------------------------------------------------------------------
export const isOwn = (by, me) => Boolean(by) && (by.person ? by.person === me.as.person : Boolean(by.owner) && Boolean(me.as.owner));
// Writing, sending and giving take "talk", as a session does. One that is somebody else's is changed by who reads everything.
export const mayWrite = (me) => me.write && me.may.includes('talk');
export const mayChange = (me, it) => mayWrite(me) && (me.may.includes('read') || isOwn(it.owner, me));
const nameOf = (by, me) => (isOwn(by, me) ? 'you' : by?.person ?? (by?.owner ? 'the owner' : 'Peer'));
// Who wrote a version of it, last.
export const writtenBy = ({ by, ai }, me) => `${nameOf(by, me)}${ai ? ', with the model' : ''}`;

// --- one list ----------------------------------------------------------------------------------------
// `from`: written, sent or made. `sessions`: those it was given to, or the one that made it.
export const shelfOf = (read) => [
  ...(read?.papers ?? []).map((p) => ({ ...p, from: 'written' })),
  ...(read?.files ?? []).map((f) => ({ ...f, from: 'sent', title: f.name })),
  ...(read?.made ?? []).map((m) => ({ ...m, from: 'made', title: m.name, gone: false, sessions: m.session ? [m.session] : [] })),
].map((it) => ({ ...it, key: `${it.project}/${it.id}`, to: hashOf('papers', it.project, it.id) })).sort((a, b) => b.at - a.at);
const TASK = (it) => it.session ?? `#${it.number}`;
export const lineOf = (it, me) => [lookOf(it.kind).label, it.repo, { written: () => writtenBy(it, me), sent: () => `sent by ${nameOf(it.owner, me)}`, made: () => `made in ${TASK(it)}` }[it.from](), it.gone && 'removed'].filter(Boolean).join(' · ');

export const FROM = { written: 'Written here', sent: 'Sent', made: 'Made by Peer' };
// `what`: "all", a `from` or a kind. `project` and `session`: what the address of the page says.
export const shelfFound = (all, { text = '', what = 'all', whose = 'all', project, session, gone = false }, me) => {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  return all.filter((it) => (gone || !it.gone) && (what === 'all' || (Object.hasOwn(FROM, what) ? it.from === what : it.kind === what)) && (whose === 'all' || isOwn(it.owner, me)) && (!project || it.project === project) && (!session || it.sessions.includes(session))
    && words.every((w) => `${it.title} ${it.repo} ${it.project} ${it.id} ${lookOf(it.kind).label} ${FROM[it.from]} ${it.words ?? ''} ${it.sessions.join(' ')} ${it.by?.person ?? ''} ${it.owner?.person ?? ''}`.toLowerCase().includes(w)));
};
// What can be chosen: each project with something in it, and its sessions that have a document. The one that is asked for is
// always there, even with nothing in it. `titles(project, id)` → what a session is called.
export const wheres = (all, { project, session } = {}, titles = () => null) => {
  const found = new Map(); const at = (it) => { if (!found.has(it.project)) found.set(it.project, { project: it.project, repo: it.repo ?? it.project, sessions: new Set() }); return found.get(it.project); };
  for (const it of all) { const one = at(it); it.sessions.forEach((s) => one.sessions.add(s)); } if (project) { const one = at({ project }); if (session) one.sessions.add(session); }
  const number = (id) => Number(id.replace(/^r/, '')); return [...found.values()].sort((a, b) => (a.repo < b.repo ? -1 : 1)).map((o) => ({ ...o, sessions: [...o.sessions].sort((a, b) => number(b) - number(a)).map((id) => ({ id, title: titles(o.project, id) ?? '' })) }));
};
export const sizeLine = (n) => (n === null || n === undefined ? '' : n < 1024 ? many(n, 'byte') : n < 1024 ** 2 ? `${Math.round(n / 1024)} KB` : `${(n / 1024 ** 2).toFixed(1)} MB`);

// --- giving ------------------------------------------------------------------------------------------
export const GIVEN = 8; export const LARGEST = 20 * 1024 ** 2;
const ENDS = { document: /\.(docx|pdf)$/i, slides: /\.pptx$/i, sheet: /\.(xlsx|csv|tsv)$/i, image: /\.(png|jpe?g|webp)$/i };
// What a file of this computer looks like before Peer has read it: a name, and no more.
export const kindByName = (name) => Object.keys(ENDS).find((k) => ENDS[k].test(name)) ?? 'text';
// Why one cannot be given, before it is sent; Peer looks inside once it has it.
export const tooMuch = ({ name, size }) => (size === 0 ? `${name} is empty` : size > LARGEST ? `${name} weighs ${sizeLine(size)}, 20 MB at most` : null);
// What a conversation says of what it was given. → what it is, for its picture
export const kindOfGiven = ({ id, name, format }) => (/^d\d/.test(id) ? format : kindByName(name));

// --- saving ------------------------------------------------------------------------------------------
// What the top of a document says of its saving. → { tone, icon, text }
export const savedLine = ({ state, why }, { auto = true } = {}) => ({
  saved: { tone: 'calm', icon: 'check', text: 'Saved' }, waits: { tone: 'calm', icon: 'dots', text: auto ? 'Writing' : 'Not saved yet' }, saving: { tone: 'calm', icon: 'dots', text: 'Saving' }, away: { tone: 'bad', icon: 'silent', text: 'Not saved: Peer does not answer. This page tries again' },
  conflict: { tone: 'you', icon: 'alert', text: 'Not saved: somebody else changed it' }, refused: { tone: 'bad', icon: 'alert', text: `Not saved: ${why}` },
}[state]);
