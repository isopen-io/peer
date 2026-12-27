// LINKS: the right of one instance to read and instruct another, with a key of its own (roadmap/23-console.md, point 2).
//
// Rules without input or output live in src/link-rules.mjs: what is signed, what is checked and in which order.

import { refuse } from './api.mjs';
import { stop } from './config.mjs';

// `POST /link/hello`: the one request an invitation's secret signs. → [status, body, headers]
export const hello = async (request, url) => refuse(404, 'no such address');

// A request that says `authorization: PeerLink <hub>`. → the caller src/console.mjs describes, with `seal(status, body)`,
// which gives the headers that prove the answer. It refuses with a bare 401 until the signature is good.
export const linkCaller = async (request, url, hub) => refuse(401, 'no such link');

// The addresses of links: `/links.json`, `POST /links`, `POST /links/in`, `DELETE /links/out|in/<name>`, and `/own/hello`,
// which a hub asks to see that the instance is there. → [status, body], null for any other address.
export const linksRoute = async (request, url, caller, ground) => null;

// This instance's name: chosen once, kept in ~/.peer/console/self.json.
export const selfName = () => 'this-instance';

// The instances this one follows. → [{ name, address, may, projects, since, fingerprint }]
export const followed = () => [];

// One signed request to a followed instance, and its proven answer.
// → { state: 'ok', status, body, ms } | { state: 'late' | 'unreachable' | 'refused' | 'unknown' | 'clock', error }
export const ask = async (name, { method = 'GET', path, body, person = null, wait = 10_000 }) => ({ state: 'unknown', error: 'links are not written yet' });

// peer link [invite <hub> | add | remove <name> | name <name>]
export const linkCommand = async (args) => stop('peer link is not written yet');
