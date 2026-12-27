#!/usr/bin/env node
// Started by Sonde itself with a change that waits for "Keep it?" (src/hold.mjs): minute.mjs <root> <action>
import { note } from '../src/journal.mjs';
import { minute } from '../src/minute.mjs';
import { machineAt } from '../src/root.mjs';
import { contextOf } from '../src/settings.mjs';

const [root, action] = process.argv.slice(2);
// The terminal that started it may go away: that is when it is needed.
process.on('SIGHUP', () => {});
if (root && action) { const m = machineAt(root); await minute(contextOf(m), action, { sign: () => note(m, { guard: action, pid: process.pid }) }); }
