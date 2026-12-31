// WHERE SONDE IS DRAWN: a root of its own inside the page of Peer. What is looked for by its name is looked for there, and
// nothing of the page around it is ever touched.
let root = null;
export const drawnIn = (r) => { root = r; };
export const $ = (id) => root?.getElementById(id) ?? null;
export const find = (selector) => root?.querySelector(selector) ?? null;
export const focused = () => root?.activeElement ?? null;
