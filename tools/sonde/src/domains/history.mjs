// HISTORY: what was done here, by whom, and whether it still stands.

import { fact, group, look, spoken } from '../facts.mjs';
import { actionsOf } from '../journal.mjs';

export const sentence = (a) => (a.verb === 'set' ? `${a.about ?? a.setting}: ${spoken(a.was)} to ${spoken(a.now)}` : a.verb === 'service' ? `${a.do} ${a.unit}` : `${a.verb} ${a.device}, ${a.driver}`);
const how = (a) => [a.state !== 'unknown' && a.state, a.undone && 'undone', a.state === 'unknown' && 'Sonde did not see how it ended', a.until && !a.answered && !a.undone && a.state !== 'failed' && 'waits for "Keep it?"', a.kept && !a.keptWhy && 'kept after restart', a.keptWhy && `not kept: ${a.keptWhy}`, a.why].filter(Boolean).join(', ');

export default {
  id: 'history', order: 90, name: 'History', summary: 'Every change made with Sonde, and the way back',
  read: ({ m }) => {
    const all = actionsOf(m).reverse(); const cut = all.filter((a) => (a.state === 'interrupted' || a.state === 'unknown') && !a.undone && !a.answered);
    return {
      groups: [group('actions', 'Changes', all.slice(0, 50).map((a) => fact(`action.${a.id}`, `${a.undoes ? 'Undo: ' : ''}${sentence(a)}`, how(a), { kind: 'state', state: a.state === 'done' ? null : a.state === 'failed' ? 'bad' : 'warn', detail: [a.at, a.by && `from the ${a.by}`].filter(Boolean).join(', ') })))],
      attention: cut.map((a) => look(`${a.state === 'unknown' ? 'Sonde did not see the end of a change' : 'Sonde stopped before the end of a change'}: ${sentence(a)}. Look at what is true now`, a.setting ?? null)),
    };
  },
};
