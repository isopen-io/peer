// The door: the code of a person who opened their own address, or the address itself when this page holds none.
import { digits, wrongLine } from './boxes.js';
import { h } from './dom.js';
import { mark } from './icons.js';
import { presser } from './pieces.js';
import { redraw, refresh, S, signIn, signOut, take } from './store.js';

const press = presser(() => redraw()); let hint = '';
const forPerson = (person) => h('form', { key: 'person', onsubmit: (e) => { e.preventDefault(); const field = e.target.elements.code; const code = field.value; press.run('in', async () => { try { await signIn(code); } catch (x) { field.value = ''; field.focus(); throw x; } }); } },
  h('h1', {}, `Hello ${person}`),
  S.locked?.why && h('p', { class: 'soft' }, S.locked.why),
  h('p', { class: 'soft', id: 'in-what' }, 'Type the 6 digits your authenticator app shows for Peer. You stay signed in for 12 hours, in this tab only.'),
  h('label', { for: 'in-code' }, 'Your code'), digits({ id: 'in-code', autofocus: true, 'aria-describedby': 'in-what in-wrong', oninput: (e) => { if (/^\d{6}$/.test(e.target.value)) e.target.form.requestSubmit(); } }),
  wrongLine(press.error, 'in-wrong'),
  h('button', { class: 'main', disabled: press.busy !== null }, press.busy ? 'Checking' : 'Sign in'),
  h('button', { type: 'button', class: 'quiet', onclick: signOut }, 'I am not ', person));
const forKey = () => h('form', { key: 'key', onsubmit: (e) => { e.preventDefault(); const field = e.target.elements.key; if (take(field.value)) { hint = ''; S.locked = null; refresh(); } else hint = 'This holds no key. Copy the whole address, with what follows the #.'; field.value = ''; redraw(); } },
  h('h1', {}, S.locked?.why ? 'Open your address again' : 'This page needs your address'),
  h('p', { class: 'soft' }, S.locked?.why ?? ['On the machine, ', h('code', {}, 'peer dashboard'), ' prints an address that holds the key; ', h('code', {}, 'peer dashboard invite <you>'), ' prints one of your own. Open it, or paste it here.']),
  h('label', { for: 'key' }, 'Your address'), h('input', { id: 'key', name: 'key', type: 'password', autocomplete: 'off', spellcheck: 'false', required: true, 'aria-describedby': 'key-wrong' }),
  wrongLine(hint, 'key-wrong'), h('button', { class: 'main' }, 'Open'));
const waiting = () => h('div', { key: 'wait', role: 'status' }, h('h1', {}, 'Peer'), h('p', { class: 'soft' }, S.lost ? 'Peer does not answer yet. This page tries again by itself; on the machine, "peer dashboard" opens it.' : 'Asking this machine who it is'));

export const gate = () => h('main', { class: 'door' }, mark(), !S.locked ? waiting() : S.locked.person ? forPerson(S.locked.person) : forKey());
