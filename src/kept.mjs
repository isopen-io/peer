// WHAT PEOPLE LEAVE HERE, one folder each: their documents (papers.mjs) and the files they send (files.mjs).
//
//   projects/<project>/<place>/<id>/<name>
//
// A name is taken by creating it, and what it holds is never rewritten: two programs that write at once cannot both succeed,
// and nobody reads half a file.

import { existsSync, linkSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';
import { HOME } from './config.mjs';

export const onDisk = (place) => {
  const folder = (project) => join(HOME, 'projects', project, place); const at = (project, id, ...name) => join(folder(project), id, ...name);
  // The whole file or nothing, and never in place of another one: → whether it was taken.
  const put = (project, id, name, bytes) => {
    const file = at(project, id, name); const part = `${file}.${randomBytes(4).toString('hex')}.new`; writeFileSync(part, bytes);
    try { linkSync(part, file); return true; } catch (e) { if (e.code === 'EEXIST') return false; throw e; } finally { rmSync(part, { force: true }); }
  };
  return {
    ids: (project) => (existsSync(folder(project)) ? readdirSync(folder(project)) : []),
    // Creating the folder takes the id.
    open: (project, id) => { mkdirSync(folder(project), { recursive: true }); try { mkdirSync(at(project, id)); return true; } catch (e) { if (e.code === 'EEXIST') return false; throw e; } },
    names: (project, id) => (existsSync(at(project, id)) ? readdirSync(at(project, id)) : []),
    read: (project, id, name) => JSON.parse(readFileSync(at(project, id, name), 'utf8')), bytes: (project, id, name) => readFileSync(at(project, id, name)),
    take: (project, id, name, value) => put(project, id, name, `${JSON.stringify(value)}\n`), put, drop: (project, id, name) => rmSync(at(project, id, name), { force: true }),
    where: at,
  };
};
// The same, for an invented fleet: nothing is written on this computer.
export const inMemory = () => {
  const all = new Map(); const of = (project) => { if (!all.has(project)) all.set(project, new Map()); return all.get(project); };
  const put = (project, id, name, value) => !of(project).get(id).has(name) && Boolean(of(project).get(id).set(name, value));
  return {
    ids: (project) => [...of(project).keys()], open: (project, id) => !of(project).has(id) && Boolean(of(project).set(id, new Map())), names: (project, id) => [...of(project).get(id)?.keys() ?? []],
    read: (project, id, name) => structuredClone(of(project).get(id).get(name)), bytes: (project, id, name) => Buffer.from(of(project).get(id).get(name)),
    take: (project, id, name, value) => put(project, id, name, structuredClone(value)), put: (project, id, name, bytes) => put(project, id, name, Buffer.from(bytes)), drop: (project, id, name) => { of(project).get(id).delete(name); },
    where: () => null,
  };
};
