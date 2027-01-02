// The icons, drawn as lines on a square of 24. Each one goes with a word: none says anything alone.
import { h } from './dom.js';

const RING = 'M12 3.5a8.5 8.5 0 1 0 0 17a8.5 8.5 0 0 0 0-17';
const LINES = {
  chat: 'M4 5.5h16v11H9.5L5.5 20v-3.5H4z', fleet: 'M4 4h6.5v6.5H4zM13.5 4H20v6.5h-6.5zM4 13.5h6.5V20H4zM13.5 13.5H20V20h-6.5z',
  terminal: 'M3.5 5h17v14h-17zM7 9.5l3 2.5-3 2.5M12.5 15H17',
  team: 'M9 4.5a3.5 3.5 0 1 0 0 7a3.5 3.5 0 0 0 0-7M2.5 19.5c.7-3.3 3.3-5 6.5-5s5.8 1.7 6.5 5M15.5 4.9a3.5 3.5 0 0 1 0 6.2M17.5 14.9c2 .7 3.4 2.2 4 4.6',
  machine: 'M3.5 5h17v11h-17zM8.5 20h7M12 16v4', admin: 'M4 7.5h8.5M17.5 7.5H20M4 16.5h2.5M11.5 16.5H20M15 5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 0 0 0-5M9 14a2.5 2.5 0 1 0 0 5a2.5 2.5 0 0 0 0-5',
  search: 'M11 4.5a6.5 6.5 0 1 0 0 13a6.5 6.5 0 0 0 0-13M15.8 15.8L20 20', plus: 'M12 5v14M5 12h14', pause: 'M9 5.5v13M15 5.5v13', play: 'M8 5l10.5 7L8 19z',
  check: 'M5 12.5l4.5 4.5L19 7.5', close: 'M6 6l12 12M18 6L6 18', back: 'M14.5 5.5L8 12l6.5 6.5', next: 'M9.5 5.5L16 12l-6.5 6.5',
  alert: 'M12 4L2.8 19.5h18.4zM12 10v4.5M12 17v.1', question: `${RING}M9.6 9.6a2.4 2.4 0 1 1 3.3 2.3c-.6.3-.9.8-.9 1.6M12 16.4v.1`, clock: `${RING}M12 7.5V12l3 2`, done: `${RING}M8 12.3l2.8 2.7L16 9.5`,
  stopped: `${RING}M9 9l6 6M15 9l-6 6`, doc: 'M6.5 3.5h7l4 4v13h-11zM13.5 3.5v4h4M9.2 12h5.6M9.2 15.5h5.6', bolt: 'M13 3L5 13.5h6L10.5 21 19 10.5h-6z', dots: 'M6 12v.1M12 12v.1M18 12v.1',
  moon: 'M19.5 14.2A8 8 0 1 1 9.8 4.5a6.4 6.4 0 0 0 9.7 9.7z', link: 'M9.5 14.5l5-5M8 11l-2.5 2.5a3.5 3.5 0 0 0 5 5L13 16M16 13l2.5-2.5a3.5 3.5 0 0 0-5-5L11 8',
  silent: 'M12 19v.1M8.6 15.6a5 5 0 0 1 6.8 0M5 12a10 10 0 0 1 4.6-2.6M19 12a10 10 0 0 0-3.8-2.4M4 4l16 16', out: 'M14 4.5h5.5V10M19.5 4.5L11 13M18 14v5.5H4.5V6H10',
  pull: 'M7 8.5v7M7 3.5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 0 0 0-5M7 15.5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 0 0 0-5M17 15.5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 0 0 0-5M17 15.5V9a3 3 0 0 0-3-3h-2.5M14 3.5L11.5 6 14 8.5',
  send: 'M12 19V5.5M6 11l6-6 6 6', person: 'M12 4a4 4 0 1 0 0 8a4 4 0 0 0 0-8M4.5 20c.8-3.6 3.8-5.5 7.5-5.5s6.7 1.9 7.5 5.5', copy: 'M9 9h11v11H9zM5.5 15H4V4h11v1.5', retry: 'M19.5 12a7.5 7.5 0 1 1-2.2-5.3L19.5 9M19.5 4.5V9H15',
  trash: 'M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13', film: 'M4 5h16v14H4zM8.5 5v14M15.5 5v14M4 12h4.5M15.5 12H20', music: 'M9 17.5V6l10-2v11.5M6.5 15a2.5 2.5 0 1 0 0 5a2.5 2.5 0 0 0 0-5M16.5 13a2.5 2.5 0 1 0 0 5a2.5 2.5 0 0 0 0-5',
  box: 'M5 5h14v14H5z', code: 'M8.5 7l-5 5 5 5M15.5 7l5 5-5 5', lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3', hold: `${RING}M10 9v6M14 9v6`, choose: 'M12 3.5l1.9 5.6 5.6 1.9-5.6 1.9L12 18.5l-1.9-5.6L4.5 11l5.6-1.9zM19 16.5v4M17 18.5h4',
  clip: 'M19 11.5l-7.6 7.6a4.2 4.2 0 0 1-6-6l8.2-8.2a2.9 2.9 0 0 1 4.1 4.1l-8.1 8.1a1.5 1.5 0 0 1-2.1-2.1l7-7', image: 'M4 5h16v14H4zM4 16.5l4.5-4.5 4 4 2.5-2.5 5 4.5M15 9v.1', diagram: 'M9 4h6v5H9zM3.5 15.5h6v4.5h-6zM14.5 15.5h6v4.5h-6zM12 9v3.2M6.5 15.5v-3.3h11v3.3',
  bold: 'M7.5 5h5.2a3.4 3.4 0 0 1 0 6.8H7.5zM7.5 11.8h6a3.6 3.6 0 0 1 0 7.2h-6z', italic: 'M10 5h7M7 19h7M14 5l-4 14', strike: 'M4.5 12h15M16.5 7.6C16 6 14.3 5 12 5 9.5 5 7.7 6.3 7.7 8.3c0 1 .5 1.8 1.3 2.4M7.3 15.8C7.8 17.8 9.6 19 12.1 19c2.6 0 4.5-1.3 4.5-3.4 0-.5-.1-1-.4-1.4',
  bullets: 'M9.5 6.5H20M9.5 12H20M9.5 17.5H20M5 6.5v.1M5 12v.1M5 17.5v.1', numbers: 'M10 6.5h10M10 12h10M10 17.5h10M4.3 5.2L5.5 4.5V9M4.2 15.3c.3-.8 2.3-.9 2.3.4 0 1-2.3 1.9-2.3 3.3h2.5', quote: 'M5 5v14M9 7.5h11M9 12h11M9 16.5h7',
  table: 'M4 5.5h16v13H4zM4 10h16M10 5.5v13', newpage: 'M4 12h2.5M9 12h2.5M12.5 12H15M17.5 12H20M6.5 8.5v-5h11v5M6.5 15.5v5h11v-5', undo: 'M8.5 5L4.5 9l4 4M4.5 9H14a5 5 0 0 1 0 10h-3.5', redo: 'M15.5 5l4 4-4 4M19.5 9H10a5 5 0 0 0 0 10h3.5',
  deeper: 'M11 6.5h9M11 12h9M11 17.5h9M4 8.5l3.5 3.5L4 15.5', higher: 'M11 6.5h9M11 12h9M11 17.5h9M7.5 8.5L4 12l3.5 3.5', left: 'M4 6.5h16M4 12h10M4 17.5h13', center: 'M4 6.5h16M7 12h10M5.5 17.5h13', right: 'M4 6.5h16M10 12h10M7 17.5h13',
  down: 'M12 4v11M7 10.5l5 5 5-5M4.5 19.5h15', slides: 'M3.5 5h17v11h-17zM8 20l4-4 4 4', sheet: 'M4 4.5h16v15H4zM4 9.5h16M4 14.5h16M9.5 4.5v15', sum: 'M17.5 7V5H6.5l6 7-6 7h11v-2', columns: 'M4 5h7v14H4zM13 5h7v14h-7z', up: 'M6 14.5l6-6 6 6', below: 'M6 9.5l6 6 6-6',
};
export const NAMES = Object.keys(LINES);
export const icon = (name, more = {}) => h('svg', { viewBox: '0 0 24 24', class: `icon ${more.class ?? ''}`.trim(), 'aria-hidden': 'true', focusable: 'false' }, h('path', { d: LINES[name] }));
export const mark = () => h('svg', { viewBox: '0 0 32 32', class: 'mark', 'aria-hidden': 'true', focusable: 'false' }, h('rect', { width: 32, height: 32, rx: 9 }), h('path', { d: 'M11 24V9h6.2a4.8 4.8 0 0 1 0 9.6H11' }));
