// IDENTITY AND WHAT GUARDS A MAC. One thing is set here, the firewall; the others are chosen in System Settings, or when
// the Mac starts.

import { fact, group, look } from '../../facts.mjs';
import { FILEVAULT, GATEKEEPER, SIP } from '../asks.mjs';
import { hardwareOf, sysctlsOf } from '../scan.mjs';

const word = (yes, no) => (text) => (yes.test(text) ? true : no.test(text) ? false : null);
const sipIn = word(/status: enabled/i, /status: disabled/i); const vaultIn = word(/FileVault is On/i, /FileVault is Off/i); const keeperIn = word(/assessments enabled/i, /assessments disabled/i);
const onOff = (id, name, on, off) => (on === null ? null : fact(id, name, on ? 'on' : 'off', { kind: 'state', state: on ? 'good' : 'warn', detail: on ? null : off }));
const wallOf = (all) => ({ id: 'identity.firewall', name: 'Firewall', help: 'It asks before a program here answers other machines.', kind: 'toggle', values: [false, true], on: 'on', off: 'off', files: ['firewall/state'], source: 'socketfilterfw --setglobalstate', lowers: (value, now) => now === true && value === false, loses: 'other machines may reach every program here that listens', keep: { itself: true, never: 'macOS keeps it by itself' }, run: (text) => ['socketfilterfw', '--setglobalstate', text],
  // Switched off and on again, it would no longer block everything.
  stuck: all ? 'it blocks all that comes in, and only System Settings can bring that back' : null });

export default {
  id: 'identity', order: 80, sets: true, name: 'Identity and safety', summary: 'Its name, its model, and what guards it',
  read: ({ m, scanned }) => {
    const x = scanned().machine; const [hw] = hardwareOf(m).Hardware ?? []; const s = sysctlsOf(m); const [sip, vault, keeper] = [m.say(SIP, sipIn), m.say(FILEVAULT, vaultIn), m.say(GATEKEEPER, keeperIn)]; const wall = m.shown('firewall/state');
    return {
      groups: [
        group('name', 'This Mac', [fact('host', 'Name', x.name), fact('zone', 'Time zone', Intl.DateTimeFormat().resolvedOptions().timeZone), fact('model', 'Model', x.model), fact('processor', 'Processor', x.processor, { detail: [s.get('hw.physicalcpu') && `${s.get('hw.physicalcpu')} cores`, s.get('hw.perflevel0.physicalcpu') && s.get('hw.perflevel1.physicalcpu') && `${s.get('hw.perflevel0.physicalcpu')} fast and ${s.get('hw.perflevel1.physicalcpu')} thrifty`].filter(Boolean).join(', ') || null }), fact('firmware', 'Firmware', hw?.boot_rom_version ?? null)]),
        group('safety', 'What guards it', [onOff('sip', 'System Integrity Protection', sip, 'Programs that are root may change macOS itself.'), onOff('filevault', 'FileVault', vault, 'Whoever takes this Mac or its disk may read it.'), onOff('gatekeeper', 'Gatekeeper', keeper, 'Programs open without Apple knowing who made them.')], [wallOf(m.shown('firewall/all') === 'on')]),
      ],
      attention: [...(sip === false ? [look('System Integrity Protection is off: programs that are root may change macOS itself')] : []), ...(vault === false ? [look('FileVault is off: whoever takes this Mac or its disk may read it')] : []), ...(keeper === false ? [look('Gatekeeper is off: programs open without a check')] : []), ...(wall === 'off' ? [look('The firewall is off', 'identity.firewall')] : [])],
    };
  },
};
