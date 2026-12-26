// THE MACHINE, read as files under one root: "/" for this one, any folder for a test or a copy.
//
// A file that is missing or refused is null: a kernel offers what it can, and no page breaks for the rest.
// Nothing read here is trusted: a USB key chooses the name it shows.

import { readdirSync, readFileSync, realpathSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

export const clean = (text) => text.replace(/[\p{C}\p{Zl}\p{Zp}]+/gu, ' ').trim();

export const machineAt = (root = '/') => {
  const base = realpathSync(root);
  const quietly = (read) => { try { return read(); } catch { return null; } };
  const raw = (path) => quietly(() => readFileSync(join(base, path), 'utf8'));
  // Where a path really is, as seen from the root; null when it is missing or leads out of the root.
  const real = (path) => quietly(() => { const found = relative(base, realpathSync(join(base, path))); return found === '..' || found.startsWith(`..${sep}`) ? null : found; });
  const text = (path) => { const t = raw(path); return t === null ? null : clean(t); };
  return {
    base, raw, real, text,
    lines: (path) => (raw(path) ?? '').split('\n').map((l) => l.trim()).filter(Boolean),
    number: (path) => { const t = text(path); return t !== null && /^-?\d+$/.test(t) ? Number(t) : null; },
    list: (path) => (quietly(() => readdirSync(join(base, path))) ?? []).sort((a, b) => a.localeCompare(b, 'en', { numeric: !path.startsWith('sys/bus/pci') })),
    linked: (path) => { const to = real(path); return to === null ? null : to.split(sep).at(-1); },
  };
};
