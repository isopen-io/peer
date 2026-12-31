// BIND AND UNBIND: what would be written, why it is refused, and what was done.
//
// The kernel takes one identifier in one file, sys/bus/<bus>/drivers/<driver>/{bind,unbind}, and acts at once. So the
// identifier must have the exact form of its bus, name a device that is there, and the file must be that very file.
// Nothing is written that was not first noted in the actions file (src/journal.mjs).

import { join } from 'node:path';
import { carry, lastAction, writeIn } from './journal.mjs';
import { BUSES, devicesOf, driversOf } from './scan.mjs';

export const VERBS = ['bind', 'unbind'];
export { actionsOf, JOURNAL, lastAction } from './journal.mjs';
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
// `was` is the device an action was made on: going back is for that one, not for another that took its name.
export const plan = (m, { verb, bus, id, driver, knows, was }) => {
  if (!VERBS.includes(verb)) return refuse(`"${verb}" is neither bind nor unbind`);
  if (!Object.hasOwn(BUSES, bus ?? '')) return refuse(`"${bus}" is not one of ${Object.keys(BUSES).join(', ')}`);
  if (typeof id !== 'string' || !BUSES[bus].test(id)) return refuse(`${JSON.stringify(id ?? '')} is not the name of a ${bus} device`);
  const devices = devicesOf(m); const device = devices.find((d) => d.bus === bus && d.id === id);
  if (!device) return refuse(`no device ${id} on the ${bus} bus`);
  if (was?.path && was.numbers !== device.numbers) return refuse(`${id} was ${was.numbers}, and is ${device.numbers} now: another device has its name`);
  if (was?.path && was.path !== device.path) return refuse(`${id} is somewhere else in the machine now: another device has its name`);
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
  return { verb, device, driver: found.name, write: { file: `/${file}`, text: id }, risks: device.keeps };
};

// What the actions file says of it, and the write itself. `played` stands for the kernel on a machine that is only files.
export const entryOf = (p) => ({ verb: p.verb, domain: 'devices', bus: p.device.bus, device: p.device.id, numbers: p.device.numbers, path: p.device.path, driver: p.driver, ...(p.risks.length > 0 ? { risks: p.risks } : {}) });
export const play = (m, p, played) => { writeIn(join(m.base, p.write.file), p.write.text); played?.(p); };
export const holder = (m, { bus, id }) => m.linked(`sys/bus/${bus}/devices/${id}/driver`);

export const apply = (m, asked, { undoes, played } = {}) => {
  const p = plan(m, asked);
  if (p.refused) return p;
  const done = carry(m, { ...entryOf(p), ...(undoes ? { undoes } : {}) }, () => play(m, p, played));
  return done.refused ? { refused: done.refused, device: p.device } : { ...p, action: done.action, now: holder(m, p.device) };
};

export const backwards = (a, knows) => ({ verb: other[a.verb], bus: a.bus, id: a.device, driver: a.driver, knows, was: { numbers: a.numbers ?? null, path: a.path ?? null } });
export const reverse = (m, { knows } = {}) => { const a = lastAction(m, VERBS); return a ? { undoes: a.id, asked: backwards(a, knows) } : null; };
