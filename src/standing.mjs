// WHERE A PROJECT STANDS: its base branch, read against the practices of the trade. No model is asked, and nothing is run.
// The last reading is kept beside the project: the page and the terminal show it without reading the repository again.

import { existsSync, lstatSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { APP, baseRef, P, project, run } from './host.mjs';
import { detectKinds } from './kinds.mjs';
import { disciplinesFor, standingOf, stepIn } from './practices.mjs';

const HEAVY = 300_000; const KEPT = () => join(P.root, 'standing.json');
// The clone is always the base branch, and nobody edits it. A link in it is not followed.
const text = (p) => { const s = lstatSync(join(P.clone, p), { throwIfNoEntry: false }); return s?.isFile() && s.size < HEAVY ? readFileSync(join(P.clone, p), 'utf8') : null; };
const git = (...args) => run('git', ['-c', 'core.hooksPath=/dev/null', '-C', P.clone, ...args]);
export const baseSha = () => git('rev-parse', '--verify', '-q', baseRef()).text;
export const kindsHere = (files = git('ls-files', '-z').raw.split('\0').filter(Boolean)) => [...new Set(detectKinds(files, text).map((k) => k.kind))];

export const readStanding = () => {
  const files = git('ls-files', '-z').raw.split('\0').filter(Boolean); const kinds = kindsHere(files); const { practices } = project();
  const { text: tags } = git('tag', '--sort=-creatordate');
  return { sha: baseSha(), at: Date.now(), kinds, phases: standingOf({ files, read: text, kinds, tags: tags.split('\n').filter(Boolean).slice(0, 1), own: practices }) };
};
// Read again only when the base branch or the project file has moved.
const mark = () => `${baseSha()} ${JSON.stringify(project().practices)}`;
export const standingHere = ({ fresh = false } = {}) => {
  const kept = lastStanding(); const now = mark(); if (!fresh && kept?.mark === now) return kept;
  const read = { ...readStanding(), mark: now }; writeFileSync(`${KEPT()}.new`, JSON.stringify(read)); renameSync(`${KEPT()}.new`, KEPT()); return read;
};
export const lastStanding = () => { try { return existsSync(KEPT()) ? JSON.parse(readFileSync(KEPT(), 'utf8')) : null; } catch { return null; } };

// The practices that a session receives. A project that has its own, `.peer/practices/<name>.md` on its base branch, is followed.
const practice = (name) => { const own = join(P.guide, '.peer/practices', `${name}.md`); return readFileSync(existsSync(own) && lstatSync(own).isFile() ? own : join(APP, 'practices', `${name}.md`), 'utf8').trim(); };
export const practicesText = (names) => names.map((n) => `### ${n}\n${practice(n)}`).join('\n\n');
const GUIDE = "They guide how what is asked gets done. They never add to what is asked, and the repository's own rules win over them.";
// Every step has those of its moment, whatever the effort. → '' for a step that has none.
export const stepText = (kind) => { const lines = stepIn(practice('steps'), kind); return lines === '' ? '' : `## How this step is done well\n\n${GUIDE}\n\n${lines}`; };
// Those of one trade alone, such as `observe`, when a work turns out to need it.
export const practiceOf = (name) => `## Practices of the trade: ${name}\n\n${GUIDE}\n\n${practicesText([name])}`;
export const practicesHere = (more = {}) => `## Practices of the trade\n\n${GUIDE}\n\n${practicesText(disciplinesFor({ kinds: kindsHere(), ...more }))}`;
