// THE WEIGHT OF A DEVICE is how many parts it has under it.

// `shut(e)`: what is in the tree and is not a part, such as the ways that programs opened.
export const weigher = (tree, shut = () => false) => { const known = new Map(); const of = (id) => { if (known.has(id)) return known.get(id); const e = tree.get(id); const n = shut(e) ? 0 : 1 + e.kids.reduce((s, k) => s + of(k), 0); known.set(id, n); return n; }; return of; };
// A device may hold others of its own kind, as a disk holds its volumes: each part counts for the nearest one only.
export const ownOf = (tree, shut, list) => { const own = new Set(list.map((e) => e.id)); const of = (id) => tree.get(id).kids.reduce((s, k) => s + (own.has(k) || shut(tree.get(k)) ? 0 : of(k)), 1); return (e) => (tree.has(e.id) ? of(e.id) : 1); };
