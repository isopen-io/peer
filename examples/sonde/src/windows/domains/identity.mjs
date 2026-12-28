// IDENTITY, STARTUP AND WHAT GUARDS A WINDOWS MACHINE. It only reads.

import { fact, group, look } from '../../facts.mjs';
import { dateIn, parts, SAFETY } from '../asks.mjs';
import { systemOf, tidy } from '../scan.mjs';

const safetyIn = (text) => parts(text); const onOff = (id, name, on, detail = null) => (on === null || on === undefined ? null : fact(id, name, on ? 'on' : 'off', { kind: 'state', state: on ? 'good' : 'warn', detail }));
// The middle two of its six figures: 10 and 11 say that it guards now.
const guards = (state) => ['10', '11'].includes((Number(state) || 0).toString(16).padStart(6, '0').slice(2, 4));
const letter = (l) => (/^[A-Z]:$/i.test(l ?? '') ? l.toUpperCase() : null);

export default {
  id: 'identity', order: 80, name: 'Identity and safety', summary: 'Its name, its maker, how it starts, and what guards it',
  read: ({ m, scanned }) => {
    const { cs, bios, secure } = systemOf(m); const x = scanned().machine; const s = m.say(SAFETY, safetyIn); const on = secure?.[0]?.UEFISecureBootEnabled; const c = cs?.[0]; const b = bios?.[0];
    const walls = (s.firewall ?? []).filter((f) => f.Name); const down = walls.filter((f) => Number(f.Enabled) !== 1).map((f) => f.Name); const products = (s.products ?? []).filter((p) => p.displayName);
    const defender = s.defender?.[0]; const guarded = products.length > 0 ? products.some((p) => guards(p.productState)) : defender ? defender.RealTimeProtectionEnabled === true : null;
    const locks = (s.locks ?? []).filter((l) => letter(l.DriveLetter));
    return {
      groups: [
        group('name', 'This machine', [
          fact('host', 'Name', x.name), fact('group', c?.PartOfDomain ? 'Domain' : 'Workgroup', tidy(c?.Domain)), fact('zone', 'Time zone', Intl.DateTimeFormat().resolvedOptions().timeZone),
          fact('maker', 'Maker', tidy(c?.Manufacturer)), fact('model', 'Model', tidy(c?.Model), { detail: c?.HypervisorPresent && /virtual/i.test(c?.Model ?? '') ? 'a virtual machine' : null }),
        ]),
        group('startup', 'Startup', [
          fact('firmware', 'Firmware', [tidy(b?.Manufacturer), tidy(b?.SMBIOSBIOSVersion)].filter(Boolean).join(' '), { detail: dateIn(b?.ReleaseDate)?.toISOString().slice(0, 10) ?? null }),
          onOff('secure_boot', 'Secure Boot', on === undefined || on === null ? null : on === 1, on === 0 ? 'The firmware starts any system, signed or not.' : null),
        ]),
        group('safety', 'What guards it', [
          ...walls.map((f) => onOff(`firewall.${f.Name}`, `Firewall, ${{ Domain: 'network of a company', Private: 'private networks', Public: 'public networks' }[f.Name] ?? f.Name}`, Number(f.Enabled) === 1)),
          onOff('antivirus', 'Protection against viruses', guarded, products.map((p) => tidy(p.displayName)).join(', ') || (defender ? 'Microsoft Defender' : null)),
          // 2 is a drive that is locked now, or that Windows does not tell.
          ...locks.map((l) => ([0, 1].includes(l.ProtectionStatus) ? onOff(`bitlocker.${letter(l.DriveLetter)}`, `BitLocker on ${letter(l.DriveLetter)}`, l.ProtectionStatus === 1, l.ProtectionStatus === 1 ? null : 'Whoever takes the disk can read it.') : fact(`bitlocker.${letter(l.DriveLetter)}`, `BitLocker on ${letter(l.DriveLetter)}`, 'not known', { kind: 'state' }))),
        ]),
      ],
      attention: [
        ...(down.length > 0 ? [look(`The firewall is off for these networks: ${down.join(', ').toLowerCase()}`)] : []), ...(guarded === false ? [look('Nothing guards this machine against viruses just now')] : []),
        ...(on === 0 ? [look('Secure Boot is off: this machine starts any system that is put in it')] : []),
      ],
    };
  },
};
