// WHAT IS SAID ON THIS SCREEN AND ALSO GOES TO A PHONE: only for the people named in remote.notify. The one who sends is
// remote.mjs, beside the loop; the one who speaks may be another program.

import { appendFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { HOME, machine } from './config.mjs';

export const OUTBOX = join(HOME, 'remote/outbox.jsonl');
export const toPhones = (text) => {
  // A notice that cannot be kept never stops the work: the screen has it.
  try {
    const { notify, channels } = machine().remote;
    if (notify.length === 0 || Object.keys(channels).length === 0) return;
    mkdirSync(join(HOME, 'remote'), { recursive: true, mode: 0o700 });
    appendFileSync(OUTBOX, `${JSON.stringify({ at: Date.now(), text })}\n`, { mode: 0o600 });
  } catch { /* said on the screen */ }
};
