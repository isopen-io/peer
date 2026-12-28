// STORAGE on Windows: disks, volumes, and how full they are. It only reads.

import { fact, group, look, size } from '../../facts.mjs';
import { disksOf, storageOf, tidy } from '../scan.mjs';

const FIXED = 3; const REMOVABLE = 2; const HEALTH = { 0: ['healthy', 'good'], 1: ['Windows warns about it', 'warn'], 2: ['failing', 'bad'] };
const health = (n) => HEALTH[n] ?? ['not known', null];
const volumesOf = (m) => (storageOf(m).volumes ?? []).filter((v) => [FIXED, REMOVABLE].includes(v.DriveType) && Number(v.Size) > 0).map((v) => { const total = Number(v.Size); const free = Number(v.SizeRemaining) || 0; const letter = v.DriveLetter ? `${typeof v.DriveLetter === 'number' ? String.fromCharCode(v.DriveLetter) : v.DriveLetter}:` : null; return { place: letter ?? (tidy(v.FileSystemLabel) || 'Without a letter'), letter, label: tidy(v.FileSystemLabel), type: v.FileSystem, total, free, part: Math.round(((total - free) / total) * 100), health: v.HealthStatus }; })
  .sort((a, b) => Number(Boolean(b.letter)) - Number(Boolean(a.letter)) || (a.place < b.place ? -1 : 1));

// As its own Explorer says it.
const nameOf = (v) => (v.letter && v.label ? `${v.label} (${v.letter})` : v.place);

export default {
  id: 'storage', order: 50, name: 'Storage', summary: 'Disks, volumes, and how full they are',
  read: ({ m }) => {
    const volumes = volumesOf(m); const disks = disksOf(m);
    return {
      groups: [
        // A volume without a letter is a part of the system that is meant to be nearly full.
        group('mounts', 'Volumes', volumes.map((v, i) => fact(v.letter ? `mount.${v.place}` : `hidden.${i}`, nameOf(v), v.part, { unit: '%', kind: 'bar', max: 100, state: !v.letter ? null : v.part >= 95 ? 'bad' : v.part >= 90 ? 'warn' : 'good', detail: `${size(v.free)} free of ${size(v.total)}${v.type ? `, ${v.type}` : ''}` }))),
        ...disks.map((d) => group(`disk.${d.id.replace(' ', '')}`, d.id, [fact(`${d.id}.size`, 'Size', size(d.bytes), { detail: [d.name, d.type, d.road].filter(Boolean).join(', ') || null }), fact(`${d.id}.health`, 'Health', health(d.health)[0], { kind: 'state', state: health(d.health)[1] })])),
      ],
      attention: [
        ...disks.filter((d) => [1, 2].includes(d.health)).map((d) => look(`${d.id}${d.name ? ` (${d.name})` : ''}: ${health(d.health)[0]}. Copy what matters off it`)),
        ...volumes.filter((v) => v.letter && v.part >= 90).map((v) => look(`${nameOf(v)} is ${v.part} % full: ${size(v.free)} left`)),
      ],
    };
  },
};
