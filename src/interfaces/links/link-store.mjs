// WHAT LINKS LEAVE ON THIS MACHINE: the links themselves, this instance's name, and the nonces already used.
//
// The page's server and the command line both write here: each change is made under a lock, on what is read again there,
// written beside and renamed. Nothing is kept in memory: a link removed in a terminal is gone at the next request.

import { chmodSync, closeSync, existsSync, linkSync, mkdirSync, openSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { hostname } from 'node:os';
import { join } from 'node:path';
import { HOME, machine, stop } from '../../config.mjs';
import { sleep } from '../../host.mjs';
import { areLinks, isName, nameFrom, NO_LINKS, NONCES_LAST, swept } from './link-rules.mjs';

const put = (file, text) => { writeFileSync(`${file}.new`, text, { mode: 0o600 }); renameSync(`${file}.new`, file); };
// What one Peer keeps, in its own folder. Another one of the same person, on this machine, has the same (link-here.mjs).
export const storeIn = (home) => {
  const ROOT = join(home, 'console'); const LINKS = join(ROOT, 'links.json'); const SELF = join(ROOT, 'self.json');
  const folder = () => { mkdirSync(ROOT, { recursive: true, mode: 0o700 }); if (process.platform !== 'win32') chmodSync(ROOT, 0o700); };
  const locked = async (name, work) => {
    const lock = join(ROOT, `${name}.lock`); folder();
    for (let i = 0; ; i += 1) {
      try { closeSync(openSync(lock, 'wx')); break; } catch (e) {
        if (e.code !== 'EEXIST') throw e;
        // It is held for an instant: an old one was left by a crash.
        try { if (Date.now() - statSync(lock).mtimeMs > 30_000) rmSync(lock, { force: true }); } catch { /* just given back */ }
        if (i > 800) stop(`${lock} stays held: delete it if Peer is not running`);
        await sleep(50);
      }
    }
    try { return work(); } finally { rmSync(lock, { force: true }); }
  };

  // It holds the keys. What cannot be read links nobody, and is never written over.
  const written = () => {
    if (!existsSync(LINKS)) return NO_LINKS;
    if (process.platform !== 'win32' && (statSync(LINKS).mode & 0o077) !== 0) stop(`${LINKS} can be read by others: chmod 600 it, end each link and make it again`);
    let read; try { read = JSON.parse(readFileSync(LINKS, 'utf8')); } catch { /* said below */ }
    return areLinks(read) ? read : stop(`${LINKS} cannot be read: delete it, and make the links again`);
  };
  const linksNow = ({ now = Date.now() } = {}) => {
    const kept = written(); const state = swept(kept, now);
    // An invitation past its time leaves the file too, with its secret. Whoever reads does not wait for it.
    if (Object.keys(state.invites).length < Object.keys(kept.invites).length) changeLinks((s) => ({ state: s }), { now }).catch(() => { /* the next one who reads tries again */ });
    return state;
  };
  // `work(state)` → { state, … }: the state is written, the rest is given back. What it refuses is not written.
  const changeLinks = (work, { now = Date.now() } = {}) => locked('links', () => { const { state, ...rest } = work(swept(written(), now)); put(LINKS, JSON.stringify(state)); return rest; });

  // Chosen once: a machine that changes its host name keeps the name others know.
  const selfName = () => {
    for (let i = 0; i < 2; i += 1) {
      if (existsSync(SELF)) { let read; try { read = JSON.parse(readFileSync(SELF, 'utf8')); } catch { /* said below */ } return isName(read?.name) ? read.name : stop(`${SELF} cannot be read: peer link name <name>`); }
      folder();
      // Two processes that start together agree on the first one's.
      const mine = `${SELF}.${process.pid}`; writeFileSync(mine, JSON.stringify({ name: nameFrom(machine().fleet?.name ?? hostname()) }), { mode: 0o600 });
      try { linkSync(mine, SELF); } catch (e) { if (e.code !== 'EEXIST') throw e; } finally { rmSync(mine, { force: true }); }
    }
    return stop(`${SELF} cannot be read: peer link name <name>`);
  };
  const rename = (name) => { folder(); put(SELF, JSON.stringify({ name })); };
  // Its name when it has one already: another Peer is not given one from here.
  const named = () => { try { const { name } = JSON.parse(readFileSync(SELF, 'utf8')); return isName(name) ? name : null; } catch { return null; } };
  return { linksNow, changeLinks, selfName, rename, named, locked };
};
const mine = storeIn(HOME); const { locked } = mine; const NONCES = join(HOME, 'console/nonces.jsonl');
export const { linksNow, changeLinks, selfName, rename } = mine;

// --- a request serves once --------------------------------------------------------------------------
const SEEN = { code: 409, words: 'this request was already made' };
const BLIND = { code: 503, words: 'the requests already made cannot be read (nonces.jsonl): changes through links wait three minutes' };
const linesOf = (text) => text.split('\n').filter(Boolean).map((l) => { const e = JSON.parse(l); if (typeof e?.at !== 'number' || typeof e.nonce !== 'string') throw new Error('not a nonce'); return e; });
// → `fresh(nonce, change)`: null the first time, then why not. A change is noted on disk before it is made, so that a
// restart does not forget it; a reading, which only says again what it said, in memory.
export const nonceKeeper = ({ clock = Date.now, file = NONCES } = {}) => {
  let read = new Map(); let blind = null;
  return async (nonce, change) => {
    const now = clock();
    read = new Map([...read].filter(([, at]) => now - at < NONCES_LAST));
    if (read.has(nonce)) return SEEN;
    if (!change) { read.set(nonce, now); return null; }
    return locked('nonces', () => {
      let kept = [];
      if (existsSync(file)) {
        try { kept = linesOf(readFileSync(file, 'utf8')); blind = null; } catch {
          // Whatever it held is too old to be made again once this long has passed.
          blind ??= now; if (now - blind < NONCES_LAST) return BLIND;
        }
      }
      if (kept.some((e) => e.nonce === nonce)) return SEEN;
      rmSync(`${file}.new`, { force: true });
      put(file, `${[...kept.filter((e) => now - e.at < NONCES_LAST), { at: now, nonce }].map((e) => JSON.stringify(e)).join('\n')}\n`);
      blind = null; return null;
    });
  };
};
