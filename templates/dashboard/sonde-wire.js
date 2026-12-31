// HOW THE PAGE OF SONDE REACHES A MACHINE THROUGH PEER: served as /sonde/wire.js, in place of Sonde's own file. The key, the
// proof and the codes are those of Peer's page, and the address says which machine: /sonde/?node=<instance>.
import { h, patch } from './dom.js';
import { icon } from './icons.js';
import { asking, Failed } from '/key.js';
import { hashOf, needsCode, sondeOf } from '/words.js';

const kept = (k) => { try { return sessionStorage.getItem(`peer-${k}`); } catch { return null; } };
const holdings = () => (kept('session') ? { session: kept('session') } : kept('person') ? null : kept('key'));
const call = asking({ key: holdings, at: location.host, ask: (...a) => fetch(...a) }); const enc = encodeURIComponent;
let node = new URLSearchParams(location.search).get('node'); let me = null; let nodes = []; let why = '';
const home = (...more) => `/${hashOf('fleet', node ?? '', ...more)}`; const machine = (rest) => `/instances/${enc(node)}/machine${rest}`;
const sentence = (t) => `${t.charAt(0).toUpperCase()}${t.slice(1)}`; const code = (text) => h('code', {}, text);

// Peer's own page takes the keys in: this one only finds what it left in the tab.
export const takeKey = () => false;
const known = async () => { me = await call('/me'); node ??= me.instance.name; toTerminal = me.may.includes('terminal') && me.write ? terminal : null; const all = me.may.includes('read') ? (await call('/fleet.json')).instances : []; nodes = all.filter((i) => i.may.includes('machine')).map((i) => i.name); if (all.length > 0 && !all.find((i) => i.name === node)?.may.includes('terminal')) toTerminal = null; };
let since = -Infinity;
const over = (e) => e instanceof Failed && [401, 'stranger', 'unsafe'].includes(e.code);
export const readState = async () => {
  if (!holdings()) return null;
  try {
    if (performance.now() - since > 30_000) { await known(); since = performance.now(); }
    const s = await call(machine('/state'), { signal: AbortSignal.timeout(30_000) }); why = '';
    s.system.root = ['Only an administrator of that machine may change this, in a terminal: ', 'sudo']; return s;
  } catch (e) {
    if (over(e)) { since = -Infinity; return null; }
    // Peer answered, and says why there is nothing to show: it is said where the page would say that nothing answers.
    why = e instanceof Failed && typeof e.code === 'number' ? sentence(e.message) : ''; throw e;
  }
};
export const readObject = async (key) => { try { return await call(machine(`?key=${enc(key)}`), { signal: AbortSignal.timeout(30_000) }); } catch (e) { throw Object.assign(e, { told: e instanceof Failed && typeof e.code === 'number' }); } };

// --- a change, and its code ---------------------------------------------------------------------------------
const askCode = (what, wrong) => new Promise((done) => {
  const box = document.createElement('dialog'); let given = null; box.className = 'sheet code-box'; box.setAttribute('aria-labelledby', 'code-title');
  const inside = h('form', { onsubmit: (e) => { e.preventDefault(); given = e.target.elements.code.value; box.close(); } }, h('header', { class: 'sheet-head' }, h('div', {}, h('h2', { id: 'code-title' }, 'Your code'), h('p', { class: 'sheet-name' }, what))),
    h('div', { class: 'sheet-body' }, h('p', { id: 'code-what' }, 'Type the 6 digits your authenticator app shows now. Each code serves once.'), h('input', { name: 'code', type: 'text', inputmode: 'numeric', autocomplete: 'one-time-code', pattern: '[0-9]{6}', maxlength: 6, required: true, 'aria-label': 'Your code', 'aria-describedby': 'code-what code-wrong' }), h('p', { id: 'code-wrong', role: 'alert' }, wrong)),
    h('footer', { class: 'sheet-foot' }, h('button', { type: 'button', onclick: () => box.close() }, 'Cancel'), h('button', { class: 'main' }, 'Confirm')));
  box.addEventListener('close', () => { box.remove(); done(given); }); document.body.append(box); patch(box, [inside]); box.showModal(); box.querySelector('input').focus();
});
let asked = null; // the change that waits for "Keep it?", and the word that lets who asked for it answer without another code
export const send = async (body, what) => {
  if (!body.apply) { try { return await call(machine('/plan'), { body, signal: AbortSignal.timeout(40_000) }); } catch (e) { return { refused: [e instanceof Failed ? e.message : 'Peer does not answer'] }; } }
  const mine = asked && ['keep', 'undo'].includes(body.verb) && body.action === asked.action; let wants = needsCode(me, 'change') && !mine; let wrong = '';
  for (;;) {
    let digits; if (wants) { digits = await askCode(what, wrong); if (digits === null) return { given: false }; }
    try { const r = await call(machine('/change'), { body: mine ? { ...body, settle: asked.settle } : body, code: digits, signal: AbortSignal.timeout(50_000) }); asked = r.holds && !r.refused ? { action: r.action, settle: r.settle } : null; return r; } catch (e) {
      if (!(e instanceof Failed)) return { refused: ['Peer did not answer: look at the machine before you try again'] };
      if (e.code !== 401) return { refused: [e.message] };
      // Is it the code, or who we are? The server still knows us in the first case.
      try { await call('/me'); } catch { return { refused: ['this session is over: open Peer again'] }; }
      wrong = wants ? sentence(e.message) : ''; wants = true;
    }
  }
};

// --- what the page says, and the way back to Peer -------------------------------------------------------------
export const TELLS = {
  door: ['Open Peer first', 'This page shows a machine to whoever is signed in to Peer, in this very tab.', () => h('a', { class: 'button', href: '/' }, 'Open Peer')],
  get absent() { return [why ? `${node} does not show this` : 'Peer does not answer', why || 'This page tries again by itself.', () => h('a', { class: 'button', href: home() }, 'Back to Peer')]; },
  explore: ['Explore reads Linux and macOS, not Windows yet. Every other part of this page works on this machine.', () => h('a', { href: '#/overview' }, 'Go to the overview')],
  silent: 'The machine does not answer',
  allow: (parts) => (me && !me.write ? ['on the machine that serves this page: ', 'peer config set dashboard.write true'] : me && !me.may.includes('control') ? ['you need the right ', 'control'] : ['its owner says so on that machine: ', `peer config set dashboard.change '[${parts.split(',').join(', ')}]'`]),
};
export const around = (state, close) => h('div', { class: 'around' },
  h('a', { class: 'around-back', href: home(), title: `The work of Peer on ${node}` }, icon('undo'), h('span', {}, 'Peer')),
  nodes.length > 1 ? h('label', { class: 'around-node select' }, h('span', { class: 'unseen' }, 'Machine'), h('select', { value: node, onchange: (e) => { close?.(); location.href = `${sondeOf(e.target.value)}${location.hash.startsWith('#/explore') ? '' : location.hash}`; } }, nodes.map((n) => h('option', { key: n, value: n }, n))), icon('down')) : h('strong', { class: 'around-node' }, node),
  toTerminal && h('a', { class: 'around-back', href: home('terminal'), title: `A terminal on ${node}` }, icon('command'), h('span', {}, 'Terminal')));
// What is typed there for the person goes by this tab, never by an address: a link that somebody sends types nothing.
const quoted = (w) => (/^[\w./:@%+=,-]+$/.test(w) ? w : `'${w.replaceAll("'", "'\\''")}'`);
const terminal = (state, { words, at }) => { sessionStorage.setItem('peer-typed', JSON.stringify({ instance: node, ...(at && { at }), ...(words && { text: `sudo ${state.command} ${words.map(quoted).join(' ')} --apply` }) })); location.href = home('terminal'); };
export let toTerminal = null;
