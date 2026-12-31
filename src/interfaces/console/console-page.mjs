// THE CONSOLE'S PAGE: the files a browser is given, and the rules it is given them with.
//
// Nothing is built and nothing comes from elsewhere: every file is in templates/dashboard, and is named here. A name that
// is not in this list is not served, whatever is in that folder.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { APP } from '../../host.mjs';

const PAGE = join(APP, 'templates/dashboard');
const NAMES = {
  'text/css': ['colors.css', 'app.css', 'parts.css', 'places.css', 'papers.css', 'files.css', 'machine.css', 'sonde-inside.css'],
  'text/javascript': ['app.js', 'key.js', 'store.js', 'words.js', 'shelf.js', 'dom.js', 'icons.js', 'pieces.js', 'boxes.js', 'gate.js', 'palette.js', 'sessions.js', 'compose.js', 'talk.js', 'fleet.js', 'instance.js', 'sonde.js', 'terminal.js', 'screen.js', 'graph.js', 'way.js', 'phases.js', 'admin.js', 'papers.js', 'paper.js', 'file.js', 'leads.js', 'attach.js', 'ask.js', 'rich.js', 'saving.js', 'bar.js', 'write-text.js', 'write-slides.js', 'write-sheet.js'],
  'image/svg+xml': ['icon.svg'],
};
// What the page shares with the backend: it reads a text, moves in it, draws a slide and counts a workbook with the same files.
const SHARED = ['blocks.mjs', 'lines.mjs', 'slides.mjs', 'cells.mjs', 'grid.mjs'];
// Inside Peer's page, the view of a machine is Sonde's own, file by file, at /sonde/. Only the way it reaches the machine is Peer's.
const SONDE = { 'text/css': ['style.css', 'parts.css', 'places.css', 'explore.css'], 'text/javascript': ['app.js', 'atlas-icons.js', 'atlas-view.js', 'atlas-walk.js', 'atlas-words.js', 'devices.js', 'dom.js', 'explore.js', 'find.js', 'icons.js', 'palette.js', 'parts.js', 'places.js', 'plan.js', 'rows.js', 'services.js', 'sheet.js', 'shell.js', 'store.js', 'territory.js', 'trail.js', 'watch.js', 'words.js'], 'image/svg+xml': ['icon.svg'] };
const each = (list, at, folder) => Object.fromEntries(Object.entries(list).flatMap(([type, names]) => names.map((n) => [`${at}${n}`, [join(folder, n), type]])));
export const FILES = {
  '/': ['index.html', 'text/html'], ...each(NAMES, '/', ''), ...each({ 'text/javascript': SHARED }, '/', '../../src/office'),
  '/sonde/': ['../../examples/sonde/web/index.html', 'text/html'], ...each(SONDE, '/sonde/', '../../examples/sonde/web'), '/sonde/wire.js': ['sonde-wire.js', 'text/javascript'],
};

// No inline script or style, no HTML built from text, nothing asked of another server.
const POLICY = "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; require-trusted-types-for 'script'; trusted-types 'none'";
export const HEADERS = {
  'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'cross-origin-resource-policy': 'same-origin', 'cross-origin-opener-policy': 'same-origin',
  'content-security-policy': POLICY,
};
// Two documents have one more word each: Peer's page may hold a frame of its own server, and Sonde's may be held by a page of
// its own server. Everything else is in no frame, and holds none.
const FRAMES = { '/': `${POLICY}; frame-src 'self'`, '/sonde/': POLICY.replace("frame-ancestors 'none'", "frame-ancestors 'self'") };

// → { type, bytes, headers } for a file of the page, null for any other address.
export const pageFile = (pathname, { folder = PAGE, files = FILES } = {}) => {
  if (!Object.hasOwn(files, pathname)) return null;
  const [file, type] = files[pathname];
  return { type, bytes: readFileSync(join(folder, file)), headers: Object.hasOwn(FRAMES, pathname) ? { 'content-security-policy': FRAMES[pathname] } : {} };
};
