// SERVICES on Windows, as its service manager lists them. It only reads.

import { fact, group, look } from '../../facts.mjs';
import { parts, SERVICES } from '../asks.mjs';
import { tidy } from '../scan.mjs';

const RUNS = { Running: 'active', Stopped: 'inactive', 'Start Pending': 'activating', 'Stop Pending': 'deactivating', Paused: 'paused' };
const STARTS = { Auto: 'enabled', Manual: 'static', Disabled: 'masked' };
// 1077: it was not asked to start since the machine did. A service that starts late, or ends when it is done, is no failure.
const NEVER_ASKED = 1077;
const servicesIn = (text) => parts(text);
export const servicesOf = (m) => (m.say(SERVICES, servicesIn).all ?? []).map((s) => ({
  unit: s.Name, description: tidy(s.DisplayName) ?? '', runs: s.State === 'Stopped' && s.StartMode === 'Auto' && ![0, NEVER_ASKED].includes(s.ExitCode) ? 'failed' : RUNS[s.State] ?? 'unknown', starts: STARTS[s.StartMode] ?? 'unknown', code: s.ExitCode, leans: null, may: [],
})).sort((a, b) => (a.unit.toLowerCase() < b.unit.toLowerCase() ? -1 : 1));

export default {
  id: 'services', order: 70, name: 'Services', summary: 'What runs in the background, and what starts with the machine',
  read: ({ m }) => {
    const units = servicesOf(m); const failed = units.filter((u) => u.runs === 'failed');
    return {
      services: units,
      groups: [group('count', 'In this machine', units.length === 0 ? [fact('systemd', 'Windows', 'no answer', { kind: 'state', detail: 'it gave no list of its services' })] : [
        fact('running', 'Running', units.filter((u) => u.runs === 'active').length), fact('starting', 'Start with the machine', units.filter((u) => u.starts === 'enabled').length),
        fact('failed', 'Failed', failed.length, { kind: 'state', state: failed.length > 0 ? 'bad' : 'good' }),
      ])],
      attention: failed.map((u) => look(`${u.description || u.unit} should run and stopped with the error ${u.code}: the Event Viewer says more`, `service.${u.unit}.runs`)),
    };
  },
};
