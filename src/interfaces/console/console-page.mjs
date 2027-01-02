// THE CONSOLE'S PAGE: the files a browser is given, and the rules it is given them with.
//
// Nothing is built and nothing comes from elsewhere: every file is in templates/dashboard, and is named here. A name that
// is not in this list is not served, whatever is in that folder.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { APP } from '../../host.mjs';

const PAGE = join(APP, 'templates/dashboard');
const NAMES = {
  'text/css': ['app.css', 'parts.css', 'places.css', 'papers.css', 'projects.css', 'files.css', 'machine.css', 'mind.css'],
  'text/javascript': ['app.js', 'key.js', 'store.js', 'words.js', 'mind-words.js', 'shelf.js', 'dom.js', 'icons.js', 'pieces.js', 'boxes.js', 'gate.js', 'palette.js', 'sessions.js', 'compose.js', 'talk.js', 'fleet.js', 'instance.js', 'sonde.js', 'terminal.js', 'screen.js', 'graph.js', 'way.js', 'phases.js', 'mind.js', 'models.js', 'team.js', 'admin.js', 'papers.js', 'projects.js', 'pull.js', 'paper.js', 'file.js', 'leads.js', 'attach.js', 'ask.js', 'rich.js', 'saving.js', 'bar.js', 'write-text.js', 'write-slides.js', 'write-sheet.js'],
  'image/svg+xml': ['icon.svg'],
};
// What the page shares with the backend: it reads a text, moves in it, draws a slide and counts a workbook with the same files.
const SHARED = ['blocks.mjs', 'lines.mjs', 'slides.mjs', 'cells.mjs', 'grid.mjs'];
// The machine under an instance: Sonde, as Peer shows it. It asks the tool of tools/sonde through this server, as the rest does.
const SONDE = { 'text/css': ['style.css', 'parts.css', 'places.css', 'explore.css'], 'text/javascript': ['view.js', 'root.js', 'wire.js', 'atlas-icons.js', 'atlas-view.js', 'atlas-walk.js', 'atlas-words.js', 'devices.js', 'dom.js', 'explore.js', 'find.js', 'icons.js', 'palette.js', 'parts.js', 'places.js', 'plan.js', 'rows.js', 'services.js', 'sheet.js', 'shell.js', 'store.js', 'territory.js', 'trail.js', 'watch.js', 'words.js'] };
const each = (list, at, folder) => Object.fromEntries(Object.entries(list).flatMap(([type, names]) => names.map((n) => [`${at}${n}`, [join(folder, n), type]])));
export const FILES = {
  '/': ['index.html', 'text/html'], ...each(NAMES, '/', ''), ...each({ 'text/javascript': SHARED }, '/', '../../src/office'),
  ...each(SONDE, '/sonde/', 'sonde'),
};

// No inline script or style, no HTML built from text, nothing asked of another server.
export const HEADERS = {
  'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'cross-origin-resource-policy': 'same-origin', 'cross-origin-opener-policy': 'same-origin',
  'content-security-policy': "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; require-trusted-types-for 'script'; trusted-types 'none'",
};
// Sonde had a page of its own here: its address leads to the same machine, inside this page. Null for any other address.
export const movedTo = (url) => (url.pathname === '/sonde/' ? `/#/fleet/${encodeURIComponent(url.searchParams.get('node') ?? '')}/sonde` : null);
// → { type, bytes } for a file of the page, null for any other address.
export const pageFile = (pathname, { folder = PAGE, files = FILES } = {}) => {
  if (!Object.hasOwn(files, pathname)) return null;
  const [file, type] = files[pathname];
  return { type, bytes: readFileSync(join(folder, file)) };
};
