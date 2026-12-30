// THE CODES OF THE OWNER'S KEY THROUGH A TUNNEL: that key alone reads, and each change takes the code of a paired person who
// has the right. Whoever tries codes there holds the machine's key already, so the wrong ones are counted for the tunnel.
//
// ~/.peer/console/tunnel.json keeps the wrong codes of the day. It is on disk so that a restart forgives nothing, and only
// `peer dashboard`, on the machine, opens again what twenty of them closed.

import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { refuse } from '../api.mjs';
import { HOME } from '../../config.mjs';
import { note } from '../console/console-journal.mjs';
import { pairedPeople } from '../console/dashboard.mjs';
import { say } from '../../host.mjs';
import { REST, WRONG, WRONG_A_DAY } from '../console/people-rules.mjs';
import { held, noteUsed, used } from '../console/people.mjs';
import { verify } from '../totp.mjs';

const DAY = 24 * 60 * 60_000; const FILE = join(HOME, 'console/tunnel.json');
// What cannot be read closes, like twenty wrong codes: `count` is then unknown.
const read = () => {
  if (!existsSync(FILE)) return { wrong: [], closed: false };
  try { const { wrong, closed } = JSON.parse(readFileSync(FILE, 'utf8')); if (Array.isArray(wrong) && wrong.every((t) => typeof t === 'number') && typeof closed === 'boolean') return { wrong, closed }; } catch { /* closed */ }
  return { wrong: [], closed: true };
};
const put = (state) => { writeFileSync(`${FILE}.new`, JSON.stringify(state), { mode: 0o600 }); renameSync(`${FILE}.new`, FILE); };
const CLOSED = 'too many wrong codes today: nothing is changed through a tunnel with this machine\'s key any more. On the machine, run "peer dashboard": it opens this again';

// → `allowed(code, right)`: the name of the person whose code it is. The rights that count are theirs.
export const codeKeeper = ({ people = pairedPeople, clock = Date.now } = {}) => (code, right) => held(() => {
  const at = clock(); const kept = read(); const wrong = kept.wrong.filter((t) => at - t < DAY);
  if (kept.closed) refuse(429, CLOSED);
  if (wrong.filter((t) => Math.abs(at - t) < REST).length >= WRONG) refuse(429, 'too many wrong codes: wait a quarter of an hour, or use the machine itself');
  if (code === undefined) refuse(401, 'from here, each change asks for the 6-digit code of your authenticator app');
  const all = people(); const steps = used();
  if (all.length === 0) refuse(403, 'nobody is paired: "peer remote pair <person>" on the machine, first');
  for (const p of all) {
    const step = verify(p.secret, code, at, Math.max(p.lastStep, steps[p.name] ?? -1));
    if (step === null) continue;
    noteUsed({ ...steps, [p.name]: step });
    return p.may.includes(right) ? p.name : refuse(403, `peer.yaml does not let ${p.name} do this (remote.people.${p.name}.may)`);
  }
  // A hurried person or a copy, never a guess.
  if (all.some((p) => verify(p.secret, code, at) !== null)) refuse(401, 'this code was already used: wait for the next one');
  const now = [...wrong, at]; const closed = now.length >= WRONG_A_DAY; put({ wrong: now, closed });
  note({ who: 'owner', what: `a wrong code, through a tunnel with this machine's key (${now.length} in a day)` }, { at });
  if (closed) say(`${now.length} wrong codes in a day, through a tunnel with this machine's key: nothing is changed that way until you run "peer dashboard" here`);
  else if (now.length % WRONG === 0) say(`${now.length} wrong codes in a day, through a tunnel with this machine's key: whoever tries them holds that key. If it is not you, delete ${join(HOME, 'api-token')}: Peer writes another`);
  return closed ? refuse(429, CLOSED) : refuse(401, 'this code is wrong: wait for the next one');
});

// `peer dashboard`, on the machine: → what its owner must know, null when there is nothing. It opens again what was closed.
export const openAgain = () => (existsSync(FILE) ? held(() => {
  const { wrong, closed } = read(); if (wrong.length === 0 && !closed) return null;
  put({ wrong: [], closed: false });
  const last = wrong.at(-1);
  return `${wrong.length || 'An unknown number of'} wrong code(s) came through a tunnel with this machine's key${last ? `, the last on ${new Date(last).toLocaleString('en-GB')}` : ''}.${closed ? ' Changes that way were closed, and are open again.' : ''}\nIf it was not you, somebody holds that key: delete ${join(HOME, 'api-token')}, and Peer writes another.`;
}) : null);
