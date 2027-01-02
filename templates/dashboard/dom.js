// The page is described again at each refresh, and only what differs is changed on the screen: an element keeps its place,
// its focus, its scroll and the words being typed in it for as long as its key is there. Text only ever becomes text.
const SVG = 'http:' + '//www.w3.org/2000/svg';

export const h = (tag, props, ...children) => ({
  tag, props: props ?? {}, key: props?.key, children: children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false && c !== '').map((c) => (typeof c === 'object' ? c : { text: String(c) })),
});

const drawn = new WeakMap(); // an element → what was described inside it, and the nodes made of it
const AS_PROPERTY = new Set(['checked', 'selected', 'disabled', 'indeterminate', 'open']);
const setProp = (node, name, value, before) => {
  if (name === 'key' || name === 'born' || value === before) return;
  if (name.startsWith('on')) { node[name] = value ?? null; return; }
  if (name === 'value') { if (before === undefined) node.value = value; return; } // what a person typed since is theirs
  if (name === 'vars') { for (const [k, v] of Object.entries(value ?? {})) if (v !== before?.[k]) node.style.setProperty(`--${k}`, v); return; }
  if (AS_PROPERTY.has(name)) { node[name] = Boolean(value); return; }
  if (value === undefined || value === null || value === false) node.removeAttribute(name); else node.setAttribute(name, value === true ? '' : value);
};
const make = (v, inSvg) => {
  if (v.text !== undefined) return document.createTextNode(v.text);
  const svg = inSvg || v.tag === 'svg'; const node = svg ? document.createElementNS(SVG, v.tag) : document.createElement(v.tag);
  patch(node, v.children, svg); // a <select> takes its value once its options are there
  for (const [k, x] of Object.entries(v.props)) setProp(node, k, x);
  v.props.born?.(node);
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
  const list = [wanted].flat(Infinity).filter(Boolean); const before = drawn.get(parent) ?? [];
  const left = new Map(); for (const b of before) { const n = nameOf(b.v); if (!left.has(n)) left.set(n, []); left.get(n).push(b); }
  const now = list.map((v) => { const b = left.get(nameOf(v))?.shift(); if (b && b.v !== v) update(b.node, v, b.v, inSvg); return { v, node: b?.node ?? make(v, inSvg) }; });
  for (const rest of left.values()) for (const { node } of rest) node.remove();
  const focus = parent.contains(document.activeElement) ? document.activeElement : null;
  now.forEach(({ node }, i) => { const there = parent.childNodes[i]; if (there !== node) parent.insertBefore(node, there ?? null); });
  // An element that changed place among its neighbours lost the focus on the way.
  if (focus && focus !== document.activeElement && focus.isConnected) focus.focus({ preventScroll: true });
  drawn.set(parent, now);
};

// Only this page's own links and those of GitHub's kind: never another scheme.
// A pull request that Peer keeps itself opens in this page, for who may see it.
let kept = () => null; export const keptBy = (find) => { kept = find; };
const KEPT = /^peer:\/\/([a-z0-9-]+)\/pull\/(\d+)$/;
export const out = (url, ...children) => (KEPT.test(url ?? '') ? ((to) => (to ? h('a', { href: to, class: 'out' }, ...children) : h('span', {}, ...children)))(kept(...KEPT.exec(url).slice(1))) : /^https:\/\//.test(url ?? '') ? h('a', { href: url, target: '_blank', rel: 'noopener noreferrer', class: 'out' }, ...children) : h('span', {}, ...children));

// Up and down go from one entry of a list to the next.
export const arrows = (event, selector = '[data-entry]') => {
  const step = { ArrowDown: 1, ArrowUp: -1, Home: -Infinity, End: Infinity }[event.key];
  if (step === undefined || /^(TEXTAREA|SELECT)$/.test(event.target.tagName)) return;
  const all = [...event.currentTarget.querySelectorAll(selector)]; const at = all.indexOf(document.activeElement);
  if (at < 0) return;
  event.preventDefault(); all[Math.min(all.length - 1, Math.max(0, at + step))].focus();
};
