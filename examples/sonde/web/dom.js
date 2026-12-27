// Each refresh describes the page again, and only what differs is changed on the screen: an element keeps its place, its
// focus and its scroll for as long as its key is there. What the hardware says only ever becomes text.
const SVG = 'http://www.w3.org/2000/svg';
const flat = (list) => list.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false && c !== '').map((c) => (typeof c === 'object' ? c : { text: String(c) }));

export const h = (tag, props, ...children) => ({ tag, props: props ?? {}, key: props?.key, children: flat(children) });

const seen = new WeakMap(); // an element → what was described inside it, and the nodes made of it
const setProp = (node, name, value, before) => {
  if (name === 'key') return;
  // What a control shows is what the page says it is: a person's own choice is in there as a draft.
  if (name === 'value') { const text = String(value ?? ''); if (node.value !== text) node.value = text; return; }
  if (name === 'vars') { for (const [k, v] of Object.entries(value ?? {})) if (v !== before?.[k]) node.style.setProperty(`--${k}`, v); return; }
  if (value === before) return;
  if (name.startsWith('on')) { node[name] = value ?? null; return; }
  if (name === 'disabled') { node.disabled = Boolean(value); return; }
  if (value === undefined || value === null || value === false) node.removeAttribute(name); else node.setAttribute(name, value === true ? '' : value);
};
const make = (v, inSvg) => {
  if (v.text !== undefined) return document.createTextNode(v.text);
  const svg = inSvg || v.tag === 'svg'; const node = svg ? document.createElementNS(SVG, v.tag) : document.createElement(v.tag);
  patch(node, v.children, svg);
  // The ends of a range come before its value, and a list has its options by now.
  const { value, ...rest } = v.props; for (const [k, x] of Object.entries(rest)) setProp(node, k, x);
  if ('value' in v.props) setProp(node, 'value', value);
  return node;
};
const update = (node, v, before, inSvg) => {
  if (v.text !== undefined) { if (v.text !== before.text) node.data = v.text; return; }
  patch(node, v.children, inSvg || v.tag === 'svg');
  for (const k of Object.keys(before.props)) if (!(k in v.props)) setProp(node, k, undefined, before.props[k]);
  for (const [k, x] of Object.entries(v.props)) setProp(node, k, x, before.props[k]);
};
const nameOf = (v) => (v.text !== undefined ? 'text' : `${v.tag} ${v.key ?? ''}`);

export const patch = (parent, wanted, inSvg = false) => {
  const left = new Map(); for (const b of seen.get(parent) ?? []) { const n = nameOf(b.v); if (!left.has(n)) left.set(n, []); left.get(n).push(b); }
  const now = flat([wanted]).map((v) => { const b = left.get(nameOf(v))?.shift(); if (b) update(b.node, v, b.v, inSvg); return { v, node: b?.node ?? make(v, inSvg) }; });
  for (const rest of left.values()) for (const { node } of rest) node.remove();
  const focus = parent.contains(document.activeElement) ? document.activeElement : null;
  now.forEach(({ node }, i) => { const there = parent.childNodes[i]; if (there !== node) parent.insertBefore(node, there ?? null); });
  // An element that changed place among its neighbours lost the focus on the way.
  if (focus && focus !== document.activeElement && focus.isConnected) focus.focus({ preventScroll: true });
  seen.set(parent, now);
};

// The arrows go from one entry of a list to the next, whichever way it is laid out.
const STEPS = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1, Home: -Infinity, End: Infinity };
export const arrows = (event, selector = 'a, button') => {
  const step = STEPS[event.key]; if (step === undefined || event.altKey || event.metaKey || event.ctrlKey) return;
  const all = [...event.currentTarget.querySelectorAll(selector)]; const at = all.indexOf(event.target.closest(selector)); if (at < 0) return;
  event.preventDefault(); all[Math.min(all.length - 1, Math.max(0, at + step))].focus();
};
