#!/usr/bin/env node
// THE SCREEN, as the model sees it: one command, one answer.
// Every target speaks the same small language over a local port: `browser.mjs` for the web, a remote control
// inside the app's own UI tests for a simulator. One line in, text out, ended by <<END>>.
import net from 'node:net';
import { pathToFileURL } from 'node:url';

export const VERBS = {
  read: ['tree', 'what the screen shows: role, text, identifier, centre'],
  tap: ['tap', '<text or identifier>'], tapc: ['tapc', '<part of a text>'], xy: ['xy', '<x> <y>'],
  press: ['press', '<x> <y> <seconds>'], drag: ['drag', '<x1> <y1> <x2> <y2>'], type: ['type', '<text>'], key: ['key', '<key name>'],
  open: ['url', '<address>'], wait: ['sleep', '<seconds>'], shot: ['shot', 'takes a picture, and says which file to open'],
};
export const END = '\n<<END>>\n';

export const send = (port, line) => new Promise((ok, ko) => {
  let read = '';
  const c = net.connect(Number(port), '127.0.0.1', () => c.write(`${line}\n`));
  c.setTimeout(120_000, () => c.destroy(new Error('the screen does not answer')));
  c.setEncoding('utf8');
  c.on('data', (b) => { read += b; if (read.endsWith(END)) c.end(); });
  c.on('close', () => ok(read.replace(END, '')));
  c.on('error', ko);
});

// XCUITest describes every layer: keep what has a name or a value, and is on screen.
export const summarise = (tree) => {
  if (!/^Attributes:/m.test(tree)) return tree;
  const useful = tree.split('Path to element:')[0];
  const [, width = 402, height = 874] = (useful.match(/Window[^\n]*\{\{0\.0, 0\.0\}, \{([\d.]+), ([\d.]+)/) ?? []).map(Number);
  const seen = new Set();
  return useful.split('\n').flatMap((l) => {
    const m = l.match(/^\s*→?\s*([A-Za-z]+), 0x[0-9a-f]+, (?:.*?)\{\{(-?[\d.]+), (-?[\d.]+)\}, \{([\d.]+), ([\d.]+)\}\}(.*)$/);
    if (!m) return [];
    const [, role, x, y, w, h, details] = m;
    const get = (key) => details.match(new RegExp(`${key}: '?(.*?)'?(?=, (?:identifier|label|value|placeholderValue|title|Selected|Disabled|Keyboard|traits):?|, Selected|, Disabled|$)`))?.[1];
    const [name, id, value, hint] = [get('label'), get('identifier'), get('value'), get('placeholderValue')];
    const [cx, cy] = [Number(x) + w / 2, Number(y) + h / 2];
    if (!(name || id || value || hint) || cx < 0 || cy < 0 || cx > width || cy > height) return [];
    const line = [`${role} (${Math.round(cx)},${Math.round(cy)})`, name && `"${name}"`, id && id !== name && `[${id}]`, value && `= ${value}`, hint && `hint "${hint}"`,
      /Selected/.test(details) && 'selected', /Disabled/.test(details) && 'disabled'].filter(Boolean).join(' ');
    if (seen.has(line)) return [];
    seen.add(line);
    return [line];
  }).join('\n') || 'no named element on screen';
};

export const screen = async (port, verb, ...rest) => {
  const words = [VERBS[verb][0], ...rest, ...(verb === 'drag' && rest.length === 4 ? ['0.05'] : [])];
  const answer = await send(port, words.join(' ')).catch((e) => `absent: ${e.message}`);
  return { ok: !/^(absent|unknown|commande inconnue|lien|adresse|address)/.test(answer), text: verb === 'read' ? summarise(answer).slice(0, 20_000) : answer };
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [port, verb, ...rest] = process.argv.slice(2);
  if (!Object.hasOwn(VERBS, verb ?? '')) { console.error(Object.entries(VERBS).map(([v, [, help]]) => `${v.padEnd(6)} ${help}`).join('\n')); process.exit(2); }
  const { ok, text } = await screen(port, verb, ...rest);
  console.log(text);
  process.exit(ok ? 0 : 1);
}
