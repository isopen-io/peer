// AN OBJECT of the atlas: whatever a system is made of, said in one form. A page then needs to know one thing only.
//
// `parts` is what it is made of, each with its weight: they fill the territory. `doors` lead out of it, to objects of
// any other kind: this is how one goes from a file to the process that holds it, and from there to a device.

export const MOST = 300; export const SOME = 60;
const heavy = (measure) => (a, b) => (b.weights[measure] ?? 0) - (a.weights[measure] ?? 0) || a.name.localeCompare(b.name, 'en', { numeric: true });

export const part = (key, name, kind, weights, about = null, more = {}) => ({ key, name, kind, weights, about, ...more });
export const thing = (key, name, kind, about = null) => ({ key, name, kind, about });
// The same thing named twice is one, with how many times it was.
export const door = (name, items, why = null) => {
  const all = new Map(); for (const i of items) { const had = all.get(i.key); if (had) had.times += 1; else all.set(i.key, { ...i, times: 1 }); }
  const list = [...all.values()]; return { name, why, count: list.length, items: list.slice(0, SOME) };
};
export const known = (id, name, value, unit = null, more = {}) => (value === null || value === undefined || Number.isNaN(value) ? null : { id, name, value, unit, ...more });

// `ordered` keeps the parts as they come; otherwise the biggest is first.
export const object = ({ key, name, kind, what, road = [], measures = [], parts = [], doors = [], facts = [], notes = [], counting = false, live = false, ordered = false }) => {
  const first = measures[0]?.id; const shown = new Set(); for (const m of measures) for (const p of [...parts].sort(heavy(m.id)).slice(0, MOST)) shown.add(p);
  const left = parts.filter((p) => !shown.has(p)); const rest = left.length > 0 ? { count: left.length, weights: Object.fromEntries(measures.map((m) => [m.id, left.reduce((s, p) => s + (p.weights[m.id] ?? 0), 0)])) } : null;
  return { key, name, kind, what, road, measures, parts: ordered ? parts : [...shown].sort(heavy(first)), rest, count: parts.length, doors: doors.filter((d) => d.count > 0), facts: facts.filter(Boolean), notes: notes.filter(Boolean), counting, live };
};
// Memory is counted by 1024, as macOS counts it; the room of a disk by 1000, as the Finder does.
export const BYTES = { id: 'bytes', name: 'Memory', unit: 'memory' }; export const CPU = { id: 'cpu', name: 'Processor', unit: '%' }; export const COUNT = (name) => ({ id: 'count', name, unit: 'count' }); export const SPACE = { id: 'bytes', name: 'Space', unit: 'bytes' };
export const sum = (list, f) => list.reduce((s, x) => s + (f(x) ?? 0), 0);
export const countOf = (n, one, many = `${one}s`) => `${n.toLocaleString('en')} ${n === 1 ? one : many}`;
export const nothing = (key, why) => object({ key, name: 'It is not there', kind: 'none', what: why });
// A name may hold an address or a serial number: what looks like one is never shown.
export const masked = (text) => text.replace(/\b(?:[0-9a-f]{2}[-:]){5}[0-9a-f]{2}\b/gi, '•••').replace(/\b(?=[A-Z0-9]*\d[A-Z0-9]*\d[A-Z0-9]*\d)(?=[A-Z0-9]*[A-Z])[A-Z0-9]{10,}\b/g, '•••').replace(/[0-9a-f]{16,}/gi, '•••');
