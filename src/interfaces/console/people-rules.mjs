// WHAT A PERSON'S ADDRESS, SESSION AND CODES ARE WORTH. Pure functions, no input or output (roadmap/23-console.md, point 3).

import { createHash } from 'node:crypto';
import { verify } from '../totp.mjs';

const MINUTE = 60_000; const HOUR = 60 * MINUTE; const DAY = 24 * HOUR;
export const SESSION = 12 * HOUR; export const REST = 15 * MINUTE; export const WRONG = 5; export const WRONG_A_DAY = 20; export const PER_HOUR = 20;
const RIGHTS = ['read', 'talk', 'control', 'admin', 'machine', 'terminal'];

// What the server keeps of a key: its SHA-256, in lower-case hex. Written that way, it is also the key of the proof.
export const hashOf = (key) => createHash('sha256').update(key).digest('hex');
// `<name>.<key>` of an address, `<id>.<secret>` of a session: neither side holds a dot. → [who, key], or null.
export const twoOf = (given) => /^([a-z0-9][a-z0-9-]{0,199})\.([0-9a-f]{64})$/.exec(given ?? '')?.slice(1) ?? null;
// A session is good under the name the page was opened at. The port says nothing: it is this server's.
export const hostOf = (headers) => String(headers.host ?? '').toLowerCase().replace(/:\d+$/, '');
// `approve` is a word of the phone, and gives nothing at the console.
export const rightsOf = ({ may = ['read'] }) => RIGHTS.filter((r) => may.includes(r));

// One code of one person. `record` is what is kept beside their key: { key, since, last, wrong: [<when>], closed: <until> }.
// → { record, step } when it is good, { record, refusal: [<code>, <words>], alarm? } otherwise; a record that is null is an
// address to remove. A code already used is a hurried person or a copy, never a guess: it is refused and not counted.
export const judged = (record, { name, secret, lastStep = -1, code, at }) => {
  if (at < record.closed) return { record, refusal: [429, 'too many wrong codes: this console is closed for a quarter of an hour'] };
  if (code === undefined) return { record, refusal: [401, 'this asks for a fresh 6-digit code of your authenticator app'] };
  const step = verify(secret, code, at, Math.max(record.last, lastStep));
  if (step !== null) return { record: { ...record, last: step }, step };
  if (verify(secret, code, at) !== null) return { record, refusal: [401, 'this code was already used: wait for the next one'] };
  const wrong = [...record.wrong.filter((t) => at - t < DAY), at];
  if (wrong.length >= WRONG_A_DAY) return { record: null, refusal: [401, 'too many wrong codes today: this address is worth nothing any more'], alarm: `${WRONG_A_DAY} wrong codes in a day for ${name}: their address of the console is removed. "peer dashboard invite ${name}" gives another, if it was them` };
  // Those that closed it once do not close it again.
  const closes = wrong.filter((t) => t >= record.closed && at - t < REST).length >= WRONG;
  if (!closes) return { record: { ...record, wrong }, refusal: [401, 'this code is wrong: wait for the next one'] };
  return { record: { ...record, wrong, closed: at + REST }, refusal: [429, `${WRONG} wrong codes: this console is closed for a quarter of an hour`], alarm: `${WRONG} wrong codes for ${name}: their console is closed for a quarter of an hour` };
};

// → the times with this one more, or null once the hour is full.
export const oneMore = (times, at) => { const past = times.filter((t) => at - t < HOUR); return past.length >= PER_HOUR ? null : [...past, at]; };
