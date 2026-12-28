// STORAGE of a Mac: disks, what is mounted, and how full it is. It only reads.

import { fact, group, look, size } from '../../facts.mjs';
import { MOUNTS, mountsIn } from '../asks.mjs';
import { disksOf, failing, storageOf } from '../scan.mjs';

// The volumes of the system itself share the room of "/", and macOS hides them. A folder of another machine is not
// asked how full it is: it could make this wait without end.
const mountsOf = (m) => m.say(MOUNTS, mountsIn).filter((x) => x.how.includes('local') && !x.how.includes('nobrowse') && x.type !== 'devfs');

export default {
  id: 'storage', order: 50, name: 'Storage', summary: 'Disks, what is mounted, and how full it is',
  read: ({ m, room }) => {
    const names = new Map((storageOf(m).Storage ?? []).map((v) => [v.mount_point, v])); const disks = disksOf(m);
    const mounts = mountsOf(m).map((x) => { const r = room(x.place); const image = /disk image/i.test(names.get(x.place)?.physical_drive?.protocol ?? ''); return { ...x, room: r, image, name: names.get(x.place)?._name ?? null, part: r && !image && x.how.includes('read-only') === false || (r && x.place === '/') ? Math.round((r.used / (r.used + r.free)) * 100) : null }; });
    return {
      groups: [
        group('mounts', 'Mounted', mounts.map((x) => (x.part === null || Number.isNaN(x.part)
          ? fact(`mount.${x.place}`, x.name ?? x.place, x.type, { detail: [x.place, x.how.includes('read-only') && 'read-only', x.image && 'a disk image'].filter(Boolean).join(', ') })
          : fact(`mount.${x.place}`, x.name ?? x.place, x.part, { unit: '%', kind: 'bar', max: 100, state: x.part >= 95 ? 'bad' : x.part >= 90 ? 'warn' : 'good', detail: `${size(x.room.free)} free of ${size(x.room.total)}, ${x.type} on ${x.place}` })))),
        ...disks.map((d) => group(`disk.${d.id}`, d.id, [fact(`disk.${d.id}.size`, 'Size', size(d.bytes), { detail: [d.name, d.turns && 'spinning disk', d.road].filter(Boolean).join(', ') || null }), fact(`disk.${d.id}.health`, 'Health, as the disk says it', d.health && (d.health === 'Verified' ? 'good' : d.health.toLowerCase()), { kind: 'state', state: d.health === 'Verified' ? 'good' : failing(d) ? 'bad' : null })])),
      ],
      attention: [...disks.filter(failing).map((d) => look(`${d.id}${d.name ? ` (${d.name})` : ''} says that it is failing: copy what matters off it`)), ...mounts.filter((x) => x.part >= 90).map((x) => look(`${x.name ?? x.place} is ${x.part} % full: ${size(x.room.free)} left`))],
    };
  },
};
