// THE WHOLE STATE: what "sonde scan --json" writes and what the page reads. A saved one is shown the same way.

import { glance, survey } from './domains.mjs';
import { actionsOf } from './journal.mjs';
import { heldOf } from './settings.mjs';

// The page needs what was done, not the text of each file it was done in.
const brief = ({ texts, keptWas, boot, confirm, ...a }) => a;

export const stateOf = (ctx, { allow = [] } = {}) => {
  const g = glance(ctx); const { domains, settings, services } = survey(g, { may: (id) => allow.includes(id) });
  return { at: new Date(ctx.now()).toISOString(), ...g.scanned(), actions: actionsOf(ctx.m).slice(-50).reverse().map(brief), domains, settings, services, system: { id: ctx.system.id, ...ctx.system.words }, held: heldOf(ctx), may: allow.includes('devices'), demo: ctx.demo };
};

const LISTS = ['findings', 'devices', 'drivers', 'modules', 'temperatures', 'disks', 'networks', 'actions', 'domains', 'services'];
// The text of a file saved by "scan --json", on this machine or another → the state it holds, read-only. Throws words.
export const savedState = (text) => {
  let s; try { s = JSON.parse(text); } catch { throw new Error('it is not JSON'); }
  if (s === null || typeof s !== 'object' || Array.isArray(s) || s.machine === null || typeof s.machine !== 'object' || !Array.isArray(s.devices)) throw new Error('it was not saved by "sonde scan --json"');
  const lists = Object.fromEntries(LISTS.map((k) => [k, Array.isArray(s[k]) ? s[k] : []]));
  const settings = s.settings !== null && typeof s.settings === 'object' && !Array.isArray(s.settings) ? s.settings : {};
  const closed = Object.fromEntries(Object.entries(settings).filter(([, x]) => x !== null && typeof x === 'object').map(([k, x]) => [k, { ...x, writable: false, why: 'this is a saved state: change it on the machine itself' }]));
  return { at: typeof s.at === 'string' ? s.at : null, machine: s.machine, ...lists, domains: lists.domains.map((d) => ({ ...d, may: false })), services: lists.services.map((x) => ({ ...x, may: [] })), settings: closed, held: null, may: false, demo: s.demo === true, saved: true, ...(s.system !== null && typeof s.system === 'object' && !Array.isArray(s.system) ? { system: s.system } : {}) };
};
