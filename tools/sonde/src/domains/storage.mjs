// STORAGE: disks, partitions, what is mounted and how full. Never a mount, a format or a partition.

import { flashOf } from '../board.mjs';
import { choices, fact, group, look, placeOf, plain, size, words } from '../facts.mjs';
import { disksOf } from '../scan.mjs';

const unquote = (s) => s.replace(/\\([0-7]{3})/g, (_, n) => String.fromCharCode(parseInt(n, 8)));
// How full it is, for what stands on a disk here: asking a folder of another machine could wait for it without end.
const LOCAL = new Set(['bcachefs', 'btrfs', 'exfat', 'ext2', 'ext3', 'ext4', 'f2fs', 'jfs', 'ntfs3', 'reiserfs', 'vfat', 'xfs', 'zfs']);
const mountsOf = (m) => {
  const all = m.lines('proc/self/mountinfo').map((l) => { const f = words(l); const dash = f.indexOf('-', 6); return { place: unquote(f[4] ?? ''), type: f[dash + 1], from: unquote(f[dash + 2] ?? ''), inside: unquote(f[3] ?? '/'), reads: (f[5] ?? '').split(',').includes('ro') }; });
  const seen = new Set(); return all.filter((x) => LOCAL.has(x.type) && x.place.startsWith('/') && !seen.has(x.place) && seen.add(x.place));
};

const scheduler = (d, m) => {
  const file = `sys/block/${d}/queue/scheduler`; const values = choices(m.shown(file));
  return { id: `storage.scheduler.${d}`, name: `${d}: scheduler`, help: 'Who chooses the order of reads and writes. "none" suits fast disks, "bfq" keeps a slow one answering.', kind: 'choice', listed: true, values, files: [`${placeOf(m, `sys/block/${d}`)}/queue/scheduler`], source: `/${file}`, stuck: values.length === 1 ? 'the kernel offers only one for this disk' : null, keep: { tmpfiles: [file], udev: 'queue/scheduler' }, setBy: ['tlp.service', 'tuned.service'] };
};
const ahead = (d, m) => ({ id: `storage.read_ahead.${d}`, name: `${d}: read ahead`, help: 'How much is read before it is asked for. More helps long files on a slow disk.', kind: 'number', values: { min: 0, max: 65_536, step: 4, unit: 'kB' }, files: [`${placeOf(m, `sys/block/${d}`)}/queue/read_ahead_kb`], source: `/sys/block/${d}/queue/read_ahead_kb`, keep: { tmpfiles: [`sys/block/${d}/queue/read_ahead_kb`], udev: 'read_ahead_kb' }, setBy: ['tuned.service'] });

export default {
  id: 'storage', order: 50, sets: true, name: 'Storage', summary: 'Disks, what is mounted, and how full it is',
  read: ({ m, room }) => {
    const disks = disksOf(m); const mounts = mountsOf(m).map((x) => ({ ...x, room: room(x.place) }));
    // What cannot be written, such as an image, is full by nature.
    const full = (x) => (x.room && !x.reads ? Math.round((x.room.used / (x.room.used + x.room.free)) * 100) : null);
    return {
      groups: [
        group('mounts', 'Mounted', mounts.map((x) => { const part = full(x); return part === null || Number.isNaN(part)
          ? fact(`mount.${x.place}`, x.place, x.type, { detail: `${x.from}${x.reads ? ', read-only' : ''}` })
          : fact(`mount.${x.place}`, x.place, part, { unit: '%', kind: 'bar', max: 100, state: part >= 95 ? 'bad' : part >= 90 ? 'warn' : 'good', detail: `${size(x.room.free)} free of ${size(x.room.total)}, ${x.type} on ${x.from}` }); })),
        ...disks.map((d) => group(`disk.${d.id}`, d.id, [
          fact(`disk.${d.id}.size`, 'Size', size(d.bytes), { detail: [d.name, d.turns && 'spinning disk', d.driver && `driver ${d.driver}`].filter(Boolean).join(', ') || null }),
          fact(`disk.${d.id}.parts`, 'Partitions', m.list(`sys/block/${d.id}`).filter((p) => m.list(`sys/block/${d.id}/${p}`).includes('partition')).map((p) => `${p} (${size((m.number(`sys/block/${d.id}/${p}/size`) ?? 0) * 512)})`), { kind: 'list' }),
        ], plain(d.id) ? [scheduler(d.id, m), ahead(d.id, m)] : [])),
        flashOf(m),
      ],
      attention: mounts.filter((x) => full(x) >= 90).map((x) => look(`${x.place} is ${full(x)} % full: ${size(x.room.free)} left`)),
    };
  },
};
