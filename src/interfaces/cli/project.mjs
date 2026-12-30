// THE PROJECT AS A WHOLE, in the terminal: where it stands phase by phase, and the next steps that were proposed.

import { stop } from '../../config.mjs';
import { fetchBase, P, say } from '../../host.mjs';
import { ifOnline } from '../../hindrance.mjs';
import { lastLead, takeStep } from '../../lead.mjs';
import { picture, syncClone } from '../../loop.mjs';
import { missingIn, standingLines } from '../../practices.mjs';
import { exact, visible } from '../../rules.mjs';
import { standingHere } from '../../standing.mjs';

const wrapped = (text, left, width = 100) => visible(text).split('\n').flatMap((l) => l.split(/\s+/).reduce((lines, w) => ((lines.at(-1) + w).length < width - left ? [...lines.slice(0, -1), `${lines.at(-1)}${lines.at(-1) ? ' ' : ''}${w}`] : [...lines, w]), [''])).map((l) => `${' '.repeat(left)}${l}`).join('\n');
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export const projectState = (extra) => {
  if (extra !== undefined) stop('usage: peer project');
  try { ifOnline(fetchBase); syncClone(); } catch (e) { say(`read as it was last fetched: ${e.message.split('\n')[0].slice(0, 160)}`); }
  const { name, repo, base } = { name: P.name, ...picture().projects.find((p) => p.name === P.name) }; const s = standingHere(); const here = picture().projects.find((p) => p.name === name);
  const { tasks, requests } = here; const live = tasks.filter((t) => !['open', 'closed'].includes(t.stage) && !t.stopped); const waits = [...tasks.filter((t) => t.stopped || t.stage === 'open'), ...requests.filter((r) => ['asks', 'proposed', 'failed'].includes(r.status))];
  const missing = missingIn(s.phases); const lead = lastLead();
  console.log(['', `${name}  ${repo}@${base}, at ${s.sha.slice(0, 7)}: ${s.kinds.join(', ') || 'a kind of product that Peer does not know'}`, '', ...standingLines(s.phases).map(exact), '',
    `WORK      ${live.length} under way, ${count(waits.length, 'thing waits', 'things wait')} for you, ${tasks.filter((t) => t.stage === 'closed').length} delivered: peer status`, '',
    ...(missing.length > 0 ? ['TO ASK FOR, IF THIS PROJECT NEEDS IT', ...missing.slice(0, 3).map((m) => wrapped(`peer talk "${m.ask}"`, 2)), ...(missing.length > 3 ? [`  and ${missing.length - 3} more; "practices" in project.yaml says what you do without`] : [])] : ['Every phase shows what this kind of product needs. A file that exists is not a file that is good: "peer lead" reads them.']),
    '', lead?.next.length > 0 ? `peer lead shows the ${count(lead.next.length, 'next step')} proposed ${lead.sha === s.sha ? 'for this very state' : 'before the project moved'}` : 'peer lead proposes the next steps, with a model', ''].join('\n'));
};
export const showLead = () => {
  const { state, next, taken } = lastLead();
  console.log(['', wrapped(state, 0), '', ...next.flatMap((n, i) => [`${i + 1}  ${exact(n.title)}  (${n.phase}${n.kind === 'software' ? '' : `, ${n.kind}`})${taken[i + 1] ? `  → ${taken[i + 1]}` : ''}`, wrapped(n.why, 3), '']), `peer lead take ${next.length > 1 ? '1 2' : '1'} asks for the ones you choose; peer lead "<what matters>" looks again`, ''].join('\n'));
};
export const takeSteps = (words) => {
  const numbers = [...new Set(words.map(Number))]; if (numbers.length === 0 || numbers.some((n) => !Number.isInteger(n) || n < 1)) stop('usage: peer lead take <number>...');
  numbers.forEach((n) => { const id = takeStep(n); say(`step ${n} is ${id}: Peer makes it clear, then "peer talk ${id}" shows what it will do`); });
};
