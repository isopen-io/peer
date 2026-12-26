// BIND AND UNBIND: what would be written, why it is refused, and what was done.
//
// The kernel takes one identifier in one file, sys/bus/<bus>/drivers/<driver>/{bind,unbind}, and acts at once. So the
// identifier must have the exact form of its bus, name a device that is there, and the file must be that very file.
// Nothing is written that was not first noted in the actions file.

import { randomUUID } from 'node:crypto';
import { appendFileSync, closeSync, constants, mkdirSync, openSync, writeSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { BUSES, devicesOf, driversOf } from './scan.mjs';

export const VERBS = ['bind', 'unbind'];
export const JOURNAL = 'var/lib/sonde/actions.jsonl';
const other = { bind: 'unbind', unbind: 'bind' };
const refuse = (...reasons) => ({ refused: reasons });

// The driver a device would get when none is named: the only one here that says it can take it.
const driverFor = (device, drivers, asked) => {
  const here = drivers.filter((d) => d.bus === device.bus);
  if (asked !== undefined) return here.some((d) => d.name === asked) ? { name: asked } : { refused: `no driver "${asked}" on the ${device.bus} bus: "sonde drivers" lists them` };
  const could = here.filter((d) => d.could.includes(device.id)).map((d) => d.name);
  if (could.length === 1) return { name: could[0] };
  if (could.length > 1) return { refused: `several drivers could take it: name one of ${could.join(', ')}` };
  return { refused: device.takers.length > 0 ? `its driver is not in memory: as root, modprobe ${device.takers[0]}` : 'no driver here says it can take this device: name one, if you know it can' };
};

// → { refused: [reasons] } or { write: { file, text }, … }. It reads, and changes nothing.
export const plan = (m, { verb, bus, id, driver, knows }) => {
  if (!VERBS.includes(verb)) return refuse(`"${verb}" is neither bind nor unbind`);
  if (!Object.hasOwn(BUSES, bus ?? '')) return refuse(`"${bus}" is not one of ${Object.keys(BUSES).join(', ')}`);
  if (typeof id !== 'string' || !BUSES[bus].test(id)) return refuse(`${JSON.stringify(id ?? '')} is not the name of a ${bus} device`);
  const devices = devicesOf(m); const device = devices.find((d) => d.bus === bus && d.id === id);
  if (!device) return refuse(`no device ${id} on the ${bus} bus`);
  if (knows !== undefined && knows !== id) return refuse(`you confirmed ${JSON.stringify(knows)}, and the device is ${id}`);
  const drivers = driversOf(m, devices); const reasons = [];
  if (verb === 'bind' && device.driver) reasons.push(`${device.driver} already holds it: unbind it first`);
  if (verb === 'unbind' && !device.driver) reasons.push('no driver holds it');
  if (verb === 'unbind' && driver !== undefined && device.driver && driver !== device.driver) reasons.push(`${device.driver} holds it, not ${driver}`);
  if (reasons.length > 0) return { refused: reasons, device };
  const found = verb === 'unbind' ? { name: device.driver } : driverFor(device, drivers, driver);
  if (found.refused) return { refused: [found.refused], device };
  const file = `sys/bus/${bus}/drivers/${found.name}/${verb}`; const really = m.real(file);
  if (really === null) return { refused: [`the driver ${found.name} lets nobody ${verb} a device by hand`], device };
  if (really !== file) return { refused: [`${file} leads elsewhere, to ${really}`], device };
  if (device.keeps.length > 0 && knows !== id) return { refused: device.keeps.map((k) => `it holds ${k}`), risky: true, device, driver: found.name };
  return { verb, device, driver: found.name, write: { file: join(m.base, file), text: id }, risks: device.keeps };
};

// --- the actions file: one line before the write, one after -------------------------------------------
const note = (m, entry) => { const file = join(m.base, JOURNAL); mkdirSync(dirname(file), { recursive: true }); appendFileSync(file, `${JSON.stringify({ at: new Date().toISOString(), ...entry })}\n`, { mode: 0o644 }); };
export const actionsOf = (m) => {
  const all = new Map();
  for (const line of m.lines(JOURNAL)) {
    let e; try { e = JSON.parse(line); } catch { continue; }
    if (e.end) { const a = all.get(e.end); if (a) Object.assign(a, { state: e.state, ...(e.why ? { why: e.why } : {}) }); } else if (VERBS.includes(e.verb)) all.set(e.id, { ...e, state: 'interrupted' });
  }
  const list = [...all.values()]; const undone = new Set(list.filter((a) => a.undoes && a.state !== 'failed').map((a) => a.undoes));
  return list.map((a) => ({ ...a, undone: undone.has(a.id) }));
};

const WHY = { ENODEV: 'the driver does not take this device', EACCES: 'only root may do this: sudo', EPERM: 'only root may do this: sudo', EBUSY: 'the device is busy', EROFS: 'this system is read-only' };
// `played` stands for the kernel on a machine that is only files.
export const apply = (m, asked, { undoes, played } = {}) => {
  const p = plan(m, asked);
  if (p.refused) return p;
  const id = randomUUID(); const { bus, id: name } = p.device;
  try { note(m, { id, verb: p.verb, bus, device: name, driver: p.driver, ...(p.risks.length > 0 ? { risks: p.risks } : {}), ...(undoes ? { undoes } : {}) }); } catch (e) { return { refused: [`the action cannot be noted, so nothing is done: ${WHY[e.code] ?? e.message}`], device: p.device }; }
  let failed;
  try {
    // Neither created nor followed: it is the kernel's file, or it is nothing.
    const f = openSync(p.write.file, constants.O_WRONLY | constants.O_NOFOLLOW);
    try { writeSync(f, p.write.text); } finally { closeSync(f); }
    played?.(p);
  } catch (e) { failed = WHY[e.code] ?? e.message; }
  note(m, { end: id, state: failed ? 'failed' : 'done', ...(failed ? { why: failed } : {}) });
  if (failed) return { refused: [`the kernel refused: ${failed}`], device: p.device };
  return { ...p, action: id, now: m.linked(`sys/bus/${bus}/devices/${name}/driver`) };
};

// The last action that still stands, backwards. An undo is not undone: ask for the action itself again.
export const lastAction = (m) => actionsOf(m).findLast((a) => a.state !== 'failed' && !a.undoes && !a.undone) ?? null;
export const reverse = (m, { knows } = {}) => { const a = lastAction(m); return a ? { undoes: a.id, asked: { verb: other[a.verb], bus: a.bus, id: a.device, driver: a.driver, knows } } : null; };
