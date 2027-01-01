// THE TASKS AND THE PULL REQUESTS THAT PEER KEEPS ITSELF, read and decided from a terminal: peer pull.
import { stop } from '../../config.mjs';
import { P, say } from '../../host.mjs';
import { changeIn, closeByHand, mergeByHand, oneOf, placeOfProject, remark, workOf } from '../../projects.mjs';
import { exact } from '../../rules.mjs';
import { help } from './help.mjs';

const line = (it) => `  #${String(it.number).padEnd(5)}${(it.kind === 'pull' ? (it.state === 'open' && it.draft ? 'draft' : it.state) : it.state).padEnd(9)}${exact(it.title)}`;
const listText = (all) => {
  const open = all.filter((i) => i.state === 'open'); const of = (kind) => open.filter((i) => i.kind === kind).reverse(); const over = all.length - open.length;
  return [['PULL REQUESTS TO READ', of('pull')], ['TASKS', of('issue')]].flatMap(([title, some]) => (some.length > 0 ? [title, ...some.map(line), ''] : [])).concat(open.length === 0 ? [`nothing is open in ${P.name}`] : [], over > 0 ? [`${over} finished`] : []).join('\n');
};
const words = { merge: (n) => { mergeByHand(n); return 'merged'; }, refuse: (n) => { closeByHand(n); return 'closed'; } };
export const pullCommand = ([number, verb, ...rest]) => {
  const { where, address } = placeOfProject(P.name); if (where === 'github') stop(`the pull requests of ${P.name} are at ${address}/pulls`);
  if (number === undefined) return console.log(listText(workOf(P.name)));
  const n = /^#?([1-9]\d*)$/.exec(number)?.[1] ?? stop(`usage: ${help('pull').split('\n')[0]}`);
  if (verb === 'say') { remark(n, rest.join(' ')); return say(`#${n}: your words are there; the specialist reads them with the rest`); }
  if (verb !== undefined && verb !== 'diff') return say(`#${n} is ${Object.hasOwn(words, verb) ? words[verb](n) : stop(`usage: ${help('pull').split('\n')[0]}`)}`);
  const it = oneOf(n); if (verb === 'diff') { const c = changeIn(n); return console.log(`${exact(c.text.replaceAll('\t', '    '))}${c.cut ? '\n(the rest is too long to be shown here)' : ''}`); }
  return console.log([`#${it.number} ${exact(it.title)}`, `${it.kind === 'pull' ? `pull request, ${it.head} into ${it.base}` : 'task'}, ${it.state}`, '', exact(it.body), ...it.comments.flatMap((c) => ['', `— ${exact(c.by)}, ${new Date(c.at).toLocaleString()}`, exact(c.body)]), ...(it.kind === 'pull' ? ['', `files: ${changeIn(n).files.map(exact).join(', ')}`, `peer pull ${n} diff | merge | refuse | say "<words>"`] : [])].join('\n'));
};
