// ALL THAT A MACHINE SAYS, in one answer: each part with its facts and its settings, then what runs, where the memory goes,
// the volumes, the devices and the network. It only reads. What it names is private: nothing is sent anywhere.

import { spoken } from './facts.mjs';
import { attentionText, scanText } from './print.mjs';
import { objectText } from './print-object.mjs';

const WORLDS = ['processes', 'memory', 'files', 'devices', 'network'];
// One after the other: a system that answers slowly is asked one thing at a time. What fails says why, and the rest goes on.
export const exploredBy = async (look) => { const all = {}; for (const w of WORLDS) try { all[w] = await look(w); } catch (e) { all[w] = { key: w, refused: e.message }; } return all; };

const line = (f) => { const v = Array.isArray(f.value) ? f.value.join(', ') : spoken(f.value); return `  ${f.name}: ${v}${f.unit ? ` ${f.unit}` : ''}${f.detail ? ` (${f.detail})` : ''}`; };
const partText = (s, d) => ['', d.name.toUpperCase(), ...d.groups.flatMap((g) => ['', g.name, ...g.facts.map(line), ...g.settings.map((id) => `  ${s.settings[id].name}: ${spoken(s.settings[id].value)}   (${id})`)])];
export const reportText = (s, explored, width) => [
  scanText(s, width), ...attentionText(s.domains, width), ...s.domains.filter((d) => !['overview', 'explore', 'history'].includes(d.id)).flatMap((d) => partText(s, d)),
  ...(explored ? Object.entries(explored).flatMap(([w, o]) => ['', w.toUpperCase(), o.refused ? `  It could not be read: ${o.refused}` : objectText({ ...o, road: [], doors: o.doors.map((x) => ({ ...x, items: x.items.slice(0, 8) })) }, width).replace(/\n+Go to one of them:.*$/, '')]) : []),
].join('\n');
