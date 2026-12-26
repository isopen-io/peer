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
  run: ['run', '<command line>, in a terminal'], request: ['request', '<METHOD> <path> [json], to a service'], header: ['header', '<name> <value>, sent with every request that follows'],
};
export const END = '\n<<END>>\n';
// How a driver ends when the program it opens is at fault, and not this machine.
export const ENDED = 3;
const REFUSED = /^(absent|unknown|commande inconnue|lien|adresse|address)/;
// A line of that language that made the program say something: a refusal, a wait or an empty screen is not that.
export const isAnswer = (line, text) => /^(run|url|request|tree)\b/.test(line) && !REFUSED.test(text) && !/^(a terminal, )?nothing was (run|asked) yet/.test(text);

export const send = (port, line) => new Promise((ok, ko) => {
  let read = '';
  const c = net.connect(Number(port), '127.0.0.1', () => c.write(`${line}\n`));
  c.setTimeout(120_000, () => c.destroy(new Error('the screen does not answer')));
  c.setEncoding('utf8');
  c.on('data', (b) => { read += b; if (read.endsWith(END)) c.end(); });
  c.on('close', () => ok(read.replace(END, '')));
  c.on('error', ko);
});

// The other end of that language, for the drivers that have no more to say than their verbs. One command at a time.
export const answer = (port, actions, word) => {
  let queue = Promise.resolve();
  const server = net.createServer((c) => {
    c.setEncoding('utf8');
    c.on('error', () => {});
    let line = '';
    c.on('data', (d) => {
      if (line === null) return;
      line += d;
      if (!line.includes('\n') && line.length < 200_000) return;
      const said = line.split('\n')[0].trim(); line = null;
      const at = said.indexOf(' '); const verb = at < 0 ? said : said.slice(0, at); const rest = at < 0 ? '' : said.slice(at + 1);
      const act = Object.hasOwn(actions, verb) ? actions[verb] : () => `unknown command: ${verb}`;
      queue = queue.then(async () => { let text; try { text = await act(rest); } catch (e) { text = `absent: ${String(e?.message ?? e).split('\n')[0]}`; } c.end(`${text}${END}`); });
    });
  });
  server.on('error', (e) => { console.error(e.message); process.exit(1); });
  server.listen(port, '127.0.0.1', () => console.log(word));
  return server;
};
export const rest = (seconds) => new Promise((ok) => { setTimeout(ok, Math.min(Number(seconds) >= 0 && seconds !== '' ? Number(seconds) : 1, 30) * 1000); });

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
  return { ok: !REFUSED.test(answer), text: verb === 'read' ? summarise(answer).slice(0, 20_000) : answer };
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [port, verb, ...rest] = process.argv.slice(2);
  if (!Object.hasOwn(VERBS, verb ?? '')) { console.error(Object.entries(VERBS).map(([v, [, help]]) => `${v.padEnd(6)} ${help}`).join('\n')); process.exit(2); }
  const { ok, text } = await screen(port, verb, ...rest);
  console.log(text);
  process.exit(ok ? 0 : 1);
}
