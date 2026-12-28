#!/usr/bin/env node
// Started by Sonde itself with a change that waits for "Keep it?" (src/hold.mjs): minute.mjs <root> <action>
import { note } from '../src/journal.mjs';
import { minute } from '../src/minute.mjs';
import { contextOf } from '../src/settings.mjs';
import { here } from '../src/systems.mjs';

const [root, action] = process.argv.slice(2);
// The terminal that started it may go away: that is when it is needed.
process.on('SIGHUP', () => {});
const found = root && action ? here(root) : null;
if (found) { const { m, ...more } = found; await minute(contextOf(m, more), action, { sign: () => note(m, { guard: action, pid: process.pid }) }); }
