// HOW SONDE REACHES A MACHINE IN PEER: by the key, the proof, the codes and the addresses of the page it is a part of.
import { call, change, GIVEN_UP, go, got, S } from '../store.js';
import { Failed } from '../key.js';
import { hashOf, needsCode, sentence, sondeOf } from '../words.js';
import { h } from './dom.js';

const enc = encodeURIComponent; const code = (text) => h('code', {}, text); let node = null; let why = '';
// The instance whose machine is looked at.
export const lookAt = (name) => { node = name; why = ''; };
const machine = (rest) => `/instances/${enc(node)}/machine${rest}`; const told = (e) => e instanceof Failed && typeof e.code === 'number';
export const hrefOf = (domain, row = null) => sondeOf(node, domain, row);
export const turnTo = (hash) => go(hash);

// → the state of the machine, or null when nobody is signed in any more: the page around says so itself.
export const readState = async () => {
  try { const s = await call(machine('/state'), { signal: AbortSignal.timeout(30_000) }); why = ''; s.system.root = ['Only an administrator of that machine may change this, in a terminal: ', 'sudo']; return s; } catch (e) {
    if (e instanceof Failed && [401, 'stranger', 'unsafe'].includes(e.code)) return null;
    // Peer answered, and says why there is nothing to show: it is said where the page would say that nothing answers.
    why = told(e) ? sentence(e.message) : ''; throw e;
  }
};
export const readObject = async (key) => { try { return await call(machine(`?key=${enc(key)}`), { signal: AbortSignal.timeout(30_000) }); } catch (e) { throw Object.assign(e, { told: told(e) }); } };

// --- a change, and its code ---------------------------------------------------------------------------------
// The change that waits for "Keep it?", and the word that lets who asked for it answer without another code. It is kept in
// the tab: a reload loses nothing of a question that lasts a minute.
const WAITS = 'peer-asked'; const waiting = () => { let is = null; try { is = JSON.parse(sessionStorage.getItem(WAITS)); } catch { /* none */ } return is?.node === node ? is : null; };
const waits = (is) => { if (is) sessionStorage.setItem(WAITS, JSON.stringify({ node, ...is })); else if (waiting()) sessionStorage.removeItem(WAITS); };
export const send = async (body, what) => {
  if (!body.apply) { try { return await call(machine('/plan'), { body, signal: AbortSignal.timeout(40_000) }); } catch (e) { return { refused: [e instanceof Failed ? e.message : 'Peer does not answer'] }; } }
  const asked = waiting(); const mine = asked && ['keep', 'undo'].includes(body.verb) && body.action === asked.action; const signal = () => AbortSignal.timeout(50_000); let r = null;
  try {
    // Its own word stands for the code; when it no longer does, the code is asked as for any other change.
    if (mine && needsCode(S.me, 'change')) try { r = await call(machine('/change'), { body: { ...body, settle: asked.settle }, signal: signal() }); } catch (e) { if (e.code !== 401) throw e; }
    r ??= await change('change', machine('/change'), { body: mine ? { ...body, settle: asked.settle } : body, what, signal: signal() });
  } catch (e) { return { refused: [e instanceof Failed ? e.message : 'Peer did not answer: look at the machine before you try again'] }; }
  if (r === GIVEN_UP) return { given: false }; waits(r.holds && !r.refused ? { action: r.action, settle: r.settle } : null); return r;
};

// --- what it says of its own ----------------------------------------------------------------------------------
export const TELLS = {
  get absent() { return [why ? `${node} does not show this` : 'Peer does not answer', why || 'This page tries again by itself.', () => h('a', { class: 'button', href: hashOf('fleet', node) }, 'See its work')]; },
  silent: 'The machine does not answer', get explore() { return ['This version of Peer, on that machine, cannot be explored. Every other part works.', () => h('a', { href: hrefOf('overview') }, 'Go to the overview')]; },
  allow: (parts) => (S.me && !S.me.write ? ['on the machine that serves this page: ', 'peer config set dashboard.write true'] : S.me && !S.me.may.includes('control') ? ['you need the right ', 'control'] : ['its owner says so on that machine: ', `peer config set dashboard.change '[${parts.split(',').join(', ')}]'`]),
};
// What is typed there for the person goes by this tab, never by an address: a link that somebody sends types nothing.
const quoted = (w) => (/^[\w./:@%+=,-]+$/.test(w) ? w : `'${w.replaceAll("'", "'\\''")}'`);
export const mayTerminal = () => S.me?.write && S.me.may.includes('terminal') && Boolean(got('/fleet.json')?.instances.find((i) => i.name === node)?.may.includes('terminal'));
export const toTerminal = (state, { words, at }) => { sessionStorage.setItem('peer-typed', JSON.stringify({ instance: node, ...(at && { at }), ...(words && { text: `sudo ${state.command} ${words.map(quoted).join(' ')} --apply` }) })); go(hashOf('fleet', node, 'terminal')); };
