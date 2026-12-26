// THE BENCH OF FACES: how often the model that sees is right when it says that a character kept the same face.
//
// It answers during `peer produce`, in a film with `judge: true`. Here a person answers the same question about the same
// pictures, without knowing what the model said. Until enough pairs show that it is right, its answer refuses nothing.

import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { HOME, stop } from './config.mjs';
import { say } from './host.mjs';
import { contactSheet, needFfmpeg, threePictures } from './media.mjs';
import { rate } from './rules.mjs';
import { facePairs } from './studio.mjs';

const FOLDER = join(HOME, 'bench-faces'); const at = (name) => join(FOLDER, name);
const read = () => (existsSync(at('pairs.json')) ? JSON.parse(readFileSync(at('pairs.json'), 'utf8')) : []);
const write = (pairs) => { writeFileSync(at('pairs.json.new'), `${JSON.stringify(pairs, null, 2)}\n`); renameSync(at('pairs.json.new'), at('pairs.json')); };
const PAIRS = 50; const RIGHT = 0.9; const DIFFERENT = 10;

// One line for each model that looked. A pair counts once both have said yes or no: "unsure" refuses nothing, so it is
// never wrong, and it is counted apart. A model that always says "yes" agrees with every face that stayed the same: hence
// the share of different faces, and how many it must have been shown.
export const faceReport = (pairs) => [...new Set(pairs.map((p) => p.by))].map((by) => {
  const judged = pairs.filter((p) => p.by === by && ['yes', 'no'].includes(p.person)); const both = judged.filter((p) => ['yes', 'no'].includes(p.answer));
  const count = (person, answer) => both.filter((p) => p.person === person && p.answer === answer).length;
  const agree = count('yes', 'yes') + count('no', 'no'); const different = judged.filter((p) => p.person === 'no').length;
  return {
    by, pairs: both.length, silent: judged.length - both.length, agree, ...rate(agree, both.length), different, caught: count('no', 'no'), wronged: count('yes', 'no'),
    reliable: both.length >= PAIRS && agree >= RIGHT * both.length && different >= DIFFERENT && count('no', 'no') * 2 > different,
  };
});

const add = (folder) => {
  const known = read(); const found = facePairs(folder).filter((p) => !known.some((k) => k.id === p.id));
  if (found.length === 0) return say('no new pair there: a film gives some when its plan has "judge: true", its characters a face to keep, and "peer produce" has looked at its shots');
  needFfmpeg(); mkdirSync(FOLDER, { recursive: true });
  for (const { clip, reference, seconds, ...pair } of found) {
    const folder = mkdtempSync(at('.look-'));
    try {
      threePictures(clip, seconds, folder);
      contactSheet([reference, ...[0, 1, 2].map((i) => join(folder, `seen-${i}.jpg`))], { width: 16, height: 9 }, at(`${pair.id}.jpg`));
    } finally { rmSync(folder, { recursive: true, force: true }); }
    write([...read(), pair]);
  }
  return say(`${found.length} pair(s) added, ${read().length} in all: peer bench faces judge`);
};

const ANSWERS = { y: 'yes', n: 'no', '?': 'unsure' };
const inTerminal = () => {
  const line = createInterface({ input: process.stdin, output: process.stdout }); const left = new AbortController();
  ['SIGINT', 'close'].forEach((e) => line.once(e, () => left.abort()));
  return { ask: (text) => line.question(text, { signal: left.signal }).catch(() => 'q'), close: () => line.close() };
};
// The name of a sheet comes from a hash: the order tells nothing, and the model's answer is not shown.
const judge = async (terminal) => {
  const waiting = () => read().filter((p) => !p.person).sort((a, b) => (a.id < b.id ? -1 : 1));
  if (waiting().length === 0) return report();
  const { ask, close } = (terminal ?? inTerminal)();
  try {
    console.log('On each sheet, the first picture is the character, the three others come from a film.');
    for (let next = waiting(); next.length > 0; next = waiting()) {
      const said = (await ask(`${next.length} left. ${at(`${next[0].id}.jpg`)}\n  the same face? y, n, ? when you cannot tell, q to stop > `)).trim().toLowerCase();
      if (said === 'q') return say('kept: peer bench faces judge goes on from there');
      if (Object.hasOwn(ANSWERS, said)) write(read().map((p) => (p.id === next[0].id ? { ...p, person: ANSWERS[said] } : p)));
    }
  } finally { close(); }
  return report();
};

const percent = (x) => `${Math.round(x * 100)} %`;
const report = () => {
  const all = read(); const left = all.filter((p) => !p.person).length;
  if (all.length === 0) stop('no pair yet: peer bench faces add <folder of a film>');
  if (left > 0) return console.log(`${all.length - left} of ${all.length} pairs judged. What the model said stays hidden until all of them are: peer bench faces judge`);
  faceReport(all).forEach((r) => console.log(`${r.by}
  agrees with you     ${r.pairs === 0 ? 'nothing to compare' : `${r.agree} of ${r.pairs}: ${percent(r.rate)} (between ${percent(r.low)} and ${percent(r.high)}, 19 times out of 20)`}
  different faces     ${r.caught} seen of the ${r.different} you found
  refused for nothing ${r.wronged}, had its answer counted
  did not decide      ${r.silent}
  ${r.reliable ? 'It reaches what was asked before its answer may refuse a shot. Peer does not use it yet: say so in an issue, with this table.' : `Not shown to be reliable: that takes ${PAIRS} pairs, ${percent(RIGHT)} of agreement, and more than half of at least ${DIFFERENT} different faces seen. It stays a note.`}
`));
  return undefined;
};

export const benchFaces = async ([action = 'report', folder, ...rest] = [], { terminal } = {}) => {
  if (rest.length > 0 || (action === 'add') !== (folder !== undefined) || !['report', 'add', 'judge'].includes(action)) stop('usage: peer bench faces [report | add <folder of a film> | judge]');
  return { report, add: () => add(folder), judge: () => judge(terminal) }[action]();
};
