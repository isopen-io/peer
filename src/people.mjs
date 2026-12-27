// PEOPLE AT THE CONSOLE: an address of one's own, a session of 12 hours, a code for each change that starts or stops work
// (roadmap/23-console.md, point 3).

import { refuse } from './api.mjs';
import { stop } from './config.mjs';

// `/who?at=&n=&as=<person>` or `&session=<id>`: proves that this server holds what the page is about to send.
// → { proof }, or null when the address names neither: the dashboard then proves itself with the machine's key.
export const proofFor = (url) => null;

// `POST /signin` (authorization: Person <name>.<key>, { code }) and `DELETE /signin` (authorization: Session …). → [status, body]
export const signin = async (request, url, { from, clock }) => refuse(404, 'no such address');

// A request that says `authorization: Session <id>.<secret>`. → the caller src/console.mjs describes.
export const personCaller = async (request, url, { given, from, clock }) => refuse(401, 'this session is over: open your address again');

// `/people.json`. → [status, body], null for any other address.
export const peopleRoute = async (request, url, caller, ground) => null;

// peer dashboard invite <person> | forget <person>
export const inviteCommand = async (args) => stop('peer dashboard invite is not written yet');
export const forgetCommand = async (args) => stop('peer dashboard forget is not written yet');
