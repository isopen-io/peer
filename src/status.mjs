// THE STATE OF THE WORK, in words that every part shares: the notices of the loop, the terminal, the page, a phone. No input or
// output here. What the terminal shows as a whole is src/interfaces/cli/status.mjs.

import { exact, KIND_WORDS } from './rules.mjs';

// Logs hold what a model or a program printed: nothing in them may drive the terminal.
export const plain = (text) => text.replace(/\u001b\[[0-9;?]*[ -/]*[@-~]|\u001b\][^\u0007\u001b]*(\u0007|\u001b\\)?/g, '').replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]+/g, ' ').trim();
export const spent = (ms) => {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
};

// A pull request that may merge by itself says why it has not. Peer goes on with other work meanwhile.
export const redSince = (t) => `merged by itself, and the CI of ${t.merged.base} is red since: ${t.merged.red}`;
export const mergesLater = (t) => t.stage === 'open' && !t.stopped && Boolean((t.merged && !t.merged.red) || (t.merging?.waits && !(t.merging.holds?.length > 0)));

// Its specialist (src/specialist.mjs): whether it reads next, and what its last word was.
export const readNextLine = (t) => (t.merging?.reading ? `its specialist reads it next: ${t.url}` : null);
export const specialistLine = ({ specialist: s, merging }) => (s?.accepted && !merging?.reading ? `accepted by its specialist (${plain(s.who)}, effort ${s.effort})` : null);

// Approved, and asked for in the repository.
export const going = (deliver, p) => Boolean(deliver) && deliver.sha256 === p.sha256;
// A film or a track, from its folder: who has the next move, and how.
export const yours = (p) => Boolean(p.stopped) || ['changed', 'finished'].includes(p.step);
export const productionText = ({ number, kind, deliver }, p, project) => {
  if (p.stopped) return `${KIND_WORDS[kind]} stopped: ${plain(p.stopped.split('\n')[0])}; correct ${p.folder}/production.yaml and peer approve ${number} -p ${project}, or peer retry ${number} -p ${project}`;
  return exact({
    changed: () => `${plain(p.why.split('\n')[0])}: read ${p.folder}/production.yaml, then peer approve ${number} -p ${project}`,
    finished: () => `${KIND_WORDS[kind]} to ${kind === 'film' ? 'watch' : 'listen to'}: ${p.file}, then peer approve ${number} -p ${project}${p.takes?.length > 1 ? ` [--take ${p.takes.join('|')}]` : ''}`,
    approved: () => `${KIND_WORDS[kind]}: ${p.file}${going(deliver, p) ? `, goes to ${deliver.to} by a pull request` : ''}`,
    studio: () => `${KIND_WORDS[kind]}${p.hours ? `, made from ${p.hours.replace('-', ' to ')} h` : ''}`,
  }[p.step]());
};
