// The page's own drawings: lines on a square of 24. They never say anything alone: a word is beside them.
import { ATLAS_ICONS } from './atlas-icons.js';
import { h } from './dom.js';

const DRAW = {
  ...ATLAS_ICONS,
  overview: 'M4.5 18a9 9 0 1 1 15 0M12 14l4-5M12 14.2v.1', 
  kernel: 'M12 3.5 4 7.7l8 4.2 8-4.2zM4 12.1l8 4.2 8-4.2M4 16.4l8 4.1 8-4.1', power: 'M13 3 5.5 13.5h6L11 21l7.5-10.5h-6z',
  services: 'M4 5h16v5.5H4zM4 13.5h16V19H4zM7.5 7.8v.1M7.5 16.2v.1M11 7.8h5.5M11 16.2h5.5',
  identity: 'M3.5 5.5h17v13h-17zM8.8 12.2a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM6 15.8c.4-1.3 1.5-1.9 2.8-1.9s2.4.6 2.8 1.9M14.5 9.5H18M14.5 13H18', history: 'M4 12a8 8 0 1 0 2.6-5.9L4 8.5M4 4v4.5h4.5M12 7.5V12l3 2',
  down: 'M6 9.5l6 6 6-6', close: 'M6 6l12 12M18 6 6 18', undo: 'M8.5 5 4 9.5 8.5 14M4 9.5h10a5.5 5.5 0 0 1 0 11h-3',
  good: 'M5 12.5l4.5 4.5L19 7.5', warn: 'M12 4 2.8 19.5h18.4zM12 10v4.5M12 17v.1', bad: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 7.8v5M12 16v.1', note: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 11.5V16M12 8v.1',
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3', open: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 6.8-1.2', kept: 'M9 3.5h6l-.8 6 3.3 3.5H6.5l3.3-3.5zM12 13v7.5', until: 'M12 3.5v8M7.2 6.3a8 8 0 1 0 9.6 0',
  command: 'M3.5 5h17v14h-17zM7 9.5l3 2.5-3 2.5M12.5 15H17', leans: 'M12 3.5 4.5 6.5v5c0 4.5 3.2 7.8 7.5 9 4.3-1.2 7.5-4.5 7.5-9v-5z',
  start: 'M8 5.5v13l10.5-6.5z', stop: 'M7 7h10v10H7z', restart: 'M20 12a8 8 0 1 1-2.6-5.9L20 8.5M20 4v4.5h-4.5', clock: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 7.5V12l3 2', wait: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM8 12h8',
  list: 'M4 6.5h16M4 12h16M4 17.5h16', light: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2.5v2m0 15v2M2.5 12h2m15 0h2M5.3 5.3l1.4 1.4m10.6 10.6 1.4 1.4M18.7 5.3l-1.4 1.4M6.7 17.3l-1.4 1.4', dark: 'M19.5 14A8 8 0 0 1 10 4.5a8 8 0 1 0 9.5 9.5z', system: 'M3.5 5h17v11h-17zM9 20h6M12 16v4', person: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM5 20c.8-3.3 3.5-5 7-5s6.2 1.7 7 5',
};
export const icon = (name, more = {}) => h('svg', { viewBox: '0 0 24 24', class: 'icon', 'aria-hidden': 'true', ...more }, h('path', { d: DRAW[name] ?? DRAW.note }));
