// THE CONSOLE'S PAGE: the files a browser is given, and the rules it is given them with.
//
// Nothing is built and nothing comes from elsewhere: every file is in templates/dashboard, and is named here. A name that
// is not in this list is not served, whatever is in that folder.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { APP } from '../../host.mjs';

const PAGE = join(APP, 'templates/dashboard');
const NAMES = {
  'text/css': ['app.css', 'parts.css', 'places.css', 'papers.css', 'machine.css'],
  'text/javascript': ['app.js', 'key.js', 'store.js', 'words.js', 'dom.js', 'icons.js', 'pieces.js', 'boxes.js', 'gate.js', 'palette.js', 'sessions.js', 'compose.js', 'talk.js', 'fleet.js', 'instance.js', 'machine.js', 'terminal.js', 'screen.js', 'graph.js', 'way.js', 'phases.js', 'admin.js', 'papers.js', 'paper.js', 'rich.js', 'saving.js', 'bar.js', 'write-text.js', 'write-slides.js', 'write-sheet.js'],
  'image/svg+xml': ['icon.svg'],
};
// What the page shares with the backend: it reads a text, moves in it, draws a slide and counts a workbook with the same files.
const SHARED = ['blocks.mjs', 'lines.mjs', 'slides.mjs', 'cells.mjs', 'grid.mjs'];
// The inside of a machine is drawn as Sonde draws it, with its own files.
const ATLAS = { 'text/css': ['explore.css'], 'text/javascript': ['atlas-icons.js', 'atlas-view.js', 'atlas-walk.js', 'atlas-words.js', 'territory.js', 'trail.js'] };
export const FILES = { '/': ['index.html', 'text/html'], ...Object.fromEntries(Object.entries(NAMES).flatMap(([type, names]) => names.map((n) => [`/${n}`, [n, type]]))), ...Object.fromEntries(SHARED.map((n) => [`/${n}`, [join('../../src/office', n), 'text/javascript']])), ...Object.fromEntries(Object.entries(ATLAS).flatMap(([type, names]) => names.map((n) => [`/${n}`, [join('../../examples/sonde/web', n), type]]))) };

// No inline script or style, no HTML built from text, nothing asked of another server.
export const HEADERS = {
  'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'cross-origin-resource-policy': 'same-origin', 'cross-origin-opener-policy': 'same-origin',
  'content-security-policy': "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; require-trusted-types-for 'script'; trusted-types 'none'",
};

// → { type, bytes } for a file of the page, null for any other address.
export const pageFile = (pathname, { folder = PAGE, files = FILES } = {}) => {
  if (!Object.hasOwn(files, pathname)) return null;
  const [file, type] = files[pathname];
  return { type, bytes: readFileSync(join(folder, file)) };
};
