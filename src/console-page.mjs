// THE CONSOLE'S PAGE: the files a browser is given, and the rules it is given them with.
//
// Nothing is built and nothing comes from elsewhere: every file is in templates/dashboard, and is named here. A name that
// is not in this list is not served, whatever is in that folder.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { APP } from './host.mjs';

const PAGE = join(APP, 'templates/dashboard');
const FILES = { '/': ['index.html', 'text/html'], '/app.css': ['app.css', 'text/css'], '/app.js': ['app.js', 'text/javascript'], '/key.js': ['key.js', 'text/javascript'] };

// No inline script or style, no HTML built from text, nothing asked of another server.
export const HEADERS = {
  'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'cross-origin-resource-policy': 'same-origin', 'cross-origin-opener-policy': 'same-origin',
  'content-security-policy': "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; require-trusted-types-for 'script'; trusted-types 'none'",
};

// → { type, bytes } for a file of the page, null for any other address.
export const pageFile = (pathname, { folder = PAGE, files = FILES } = {}) => {
  if (!Object.hasOwn(files, pathname)) return null;
  const [file, type] = files[pathname];
  return { type, bytes: readFileSync(join(folder, file)) };
};
