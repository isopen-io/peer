// THE MACHINE, read as files under one root: "/" for this one, any folder for a test or a copy.
//
// A file that is missing or refused is null: a kernel offers what it can, and no page breaks for the rest.
// Nothing read here is trusted: a USB key chooses the name it shows.

import { lstatSync, readdirSync, readFileSync, readlinkSync, realpathSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

export const clean = (text) => text.replace(/[\p{C}\p{Zl}\p{Zp}]+/gu, ' ').trim();

export const machineAt = (root = '/', kept = null) => {
  const base = realpathSync(root);
  const quietly = (read) => { try { return read(); } catch { return null; } };
  const read = (path) => quietly(() => readFileSync(join(base, path), 'utf8'));
  const raw = (path) => { if (!kept) return read(path); if (!kept.has(path)) kept.set(path, read(path)); return kept.get(path); };
  // Where a path really is, as seen from the root; null when it is missing or leads out of the root.
  const real = (path) => quietly(() => { const found = relative(base, realpathSync(join(base, path))); return found === '..' || found.startsWith(`..${sep}`) ? null : found; });
  const text = (path) => { const t = raw(path); return t === null ? null : clean(t); };
  // What only root reads is never shown, whoever Sonde runs as: the file's mode decides, and two secrets by their name.
  const secret = (path) => /(^|\/)(stable_secret|tcp_fastopen_key)$/.test(path) || !((quietly(() => statSync(join(base, path)).mode) ?? 0) & 0o004);
  return {
    base, raw, real, text,
    // The same machine for one look at it: each file is read once.
    still: () => machineAt(root, new Map()),
    shown: (path) => (secret(path) ? null : text(path)),
    there: (path) => quietly(() => statSync(join(base, path))) !== null,
    folder: (path) => quietly(() => lstatSync(join(base, path)).isDirectory()) === true,
    // As root, every file seems writable: the mode says what the kernel takes.
    takes: (path) => ((quietly(() => statSync(join(base, path)).mode) ?? 0) & 0o222) !== 0,
    // Where a link says it leads, there or not.
    points: (path) => quietly(() => readlinkSync(join(base, path))),
    lines: (path) => (raw(path) ?? '').split('\n').map((l) => l.trim()).filter(Boolean),
    number: (path) => { const t = text(path); return t !== null && /^-?\d+$/.test(t) ? Number(t) : null; },
    list: (path) => (quietly(() => readdirSync(join(base, path))) ?? []).sort((a, b) => a.localeCompare(b, 'en', { numeric: !path.startsWith('sys/bus/pci') })),
    linked: (path) => { const to = real(path); return to === null ? null : to.split(sep).at(-1); },
  };
};
