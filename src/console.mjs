// THE CONSOLE: one instance or a fleet, behind the addresses of roadmap/23-console.md, point 4.
//
// src/dashboard.mjs finds who is calling and hands the request over. What comes back is what src/console-shapes.mjs
// says. Rules without input or output live in src/console-rules.mjs.

import { linksRoute } from './links.mjs';
import { peopleRoute } from './people.mjs';

// → [status, body] for an address of the console, null for any other: the dashboard then answers as it did before.
//
// caller   { kind: 'owner' | 'person' | 'link', from: 'here' | 'tunnel' | 'link', person: <name> | null, hub: <name> | null,
//            may: [<right>], projects: null | [<repository>]     the repositories a link names; null: all of them,
//            code(right) → the person who gave a fresh code, null where none is asked; it refuses a wrong or absent one,
//            spend?(what) → nothing; it refuses (429) once this caller has used its changes of the hour,
//            seal?(status, body) → the headers that prove an answer to a hub }
// ground   { settings() → machine().dashboard, look() → this instance's state, gone() → whether the page left, clock() }
export const consoleRoute = async (request, url, caller, ground) => await linksRoute(request, url, caller, ground) ?? await peopleRoute(request, url, caller, ground) ?? null;
