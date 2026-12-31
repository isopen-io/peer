// IDENTITY AND STARTUP: who this machine is and how it starts. It only reads.

import { boardOf, partsOf } from '../board.mjs';
import { fact, group, look } from '../facts.mjs';

const BOOT = 'sys/firmware/efi/efivars/SecureBoot-8be4df61-93ca-11d2-aa0d-00e098032b8c';
const secureBoot = (m) => { const raw = m.raw(BOOT); return raw === null ? null : raw.length >= 5 && raw.charCodeAt(raw.length - 1) === 1; };
const system = (m) => { const line = [...m.lines('etc/os-release'), ...m.lines('usr/lib/os-release')].find((l) => l.startsWith('PRETTY_NAME=')); return line?.slice(12).replace(/^["']|["']$/g, '') ?? null; };

export default {
  id: 'identity', order: 80, name: 'Identity and startup', summary: 'Its name, its maker, and how it starts',
  read: ({ m }) => {
    const id = (f) => m.shown(`sys/class/dmi/id/${f}`); const efi = m.there('sys/firmware/efi'); const secure = secureBoot(m);
    return {
      groups: [
        group('name', 'This machine', [
          fact('host', 'Host name', m.shown('proc/sys/kernel/hostname')), fact('system', 'System', system(m)),
          fact('zone', 'Time zone', m.points('etc/localtime')?.match(/zoneinfo\/(.+)$/)?.[1] ?? m.shown('etc/timezone')),
          fact('maker', 'Maker', id('sys_vendor')), fact('model', 'Model', id('product_name') ?? m.shown('proc/device-tree/model'), { detail: id('product_version') }),
        ]),
        boardOf(m), partsOf(m),
        group('startup', 'Startup', [
          fact('firmware', 'Firmware', [efi ? 'UEFI' : m.there('sys/firmware') ? 'not UEFI' : null, id('bios_vendor'), id('bios_version')].filter(Boolean).join(' '), { detail: id('bios_date') }),
          secure !== null && fact('secure_boot', 'Secure Boot', secure ? 'on' : 'off', { kind: 'state', state: secure ? 'good' : 'warn', detail: secure ? null : 'The firmware starts any system, signed or not.' }),
          fact('command_line', 'Boot command line', m.shown('proc/cmdline')),
        ]),
      ],
      attention: secure === false ? [look('Secure Boot is off: this machine starts any system that is put in it')] : [],
    };
  },
};
