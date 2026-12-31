// THE SCRIPT for a device where Sonde itself cannot run: it is printed, sent to that device, and gives back a copy to read.

import { readFileSync } from 'node:fs';

export const COLLECT = readFileSync(new URL('collect.sh', import.meta.url), 'utf8').trimEnd();
