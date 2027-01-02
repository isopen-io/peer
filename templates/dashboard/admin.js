// The administrator's space: which instances this one follows, who follows it, who may use the page, and what was changed.
import { open, sure, toast, wrongLine } from './boxes.js';
import { h } from './dom.js';
import { icon } from './icons.js';
import { age, empty, exact, loading, pill, presser, title, trouble, ways } from './pieces.js';
import { Failed } from './key.js';
import { change, GIVEN_UP, got, now, redraw, S, troubleWith, wrong } from './store.js';
import { addressOf, hashOf, inviteSays, LINK_HELP, mayInvite, ownerHere, reposLine, spent, stateOf, tunnelEnd, waysOf } from './words.js';

const press = presser(() => redraw()); const enc = encodeURIComponent; const RIGHTS = [['read', 'Read', 'the state and the check-up'], ['talk', 'Talk', 'ask for work, answer and accept'], ['control', 'Control', 'pause, resume and retry'], ['work', 'Work', 'its Peer gives work to this one, and asks it questions'], ['machine', 'Machine', 'the whole machine, in Sonde'], ['terminal', 'Terminal', 'any command, as you']];
const rights = (may) => h('span', { class: 'rights-line' }, may.length === 0 ? h('span', { class: 'soft' }, 'no right') : may.map((r) => h('span', { class: 'tag', key: r }, r)));
const panel = (id, heading, text, action, ...inside) => h('section', { class: 'panel', key: id, 'data-panel': id, 'aria-labelledby': `a-${id}` }, h('header', {}, h('div', {}, h('h2', { id: `a-${id}` }, heading), text && h('p', { class: 'soft small' }, text)), action), inside);

// A form in a box: it stays open, with what was typed, until Peer has said yes.
const form = (name, build, send) => { let busy = false; let error = ''; return open((box) => h('form', { onsubmit: async (e) => { e.preventDefault(); if (busy) return; busy = true; error = ''; box.redraw(); try { const answer = await send(new FormData(e.target)); if (answer !== GIVEN_UP) { box.close(answer ?? true); return; } } catch (x) { error = wrong(x); } busy = false; box.redraw(); } },
  build(box), wrongLine(error, 'form-wrong'), h('div', { class: 'row end stays' }, h('button', { type: 'button', onclick: () => box.close() }, 'Cancel'), h('button', { class: 'main', disabled: busy }, busy ? 'One moment' : name))), { title: name, firm: true, wide: true }); };

const followOne = async () => { const done = await form('Follow an instance', () => [
  h('ol', { class: 'how' }, h('li', {}, 'On the machine to follow, run ', h('code', {}, `peer link invite ${S.me.instance.name}`), '. It lists what will leave that machine.'), h('li', {}, 'Paste here the line it prints, within 15 minutes.')),
  h('label', { for: 'f-invitation' }, 'Invitation'), h('textarea', { id: 'f-invitation', name: 'invitation', rows: 3, required: true, autofocus: true, spellcheck: 'false', placeholder: 'peer-link:' }),
  h('label', { for: 'f-as' }, 'Its name here, if you want another'), h('input', { id: 'f-as', name: 'as', autocomplete: 'off', pattern: '[a-z0-9][a-z0-9.\\-]*', title: 'lower-case letters, digits, dots and dashes' }),
  ownerHere(S.me) ? [h('label', { for: 'f-at' }, 'Where your tunnel to it ends here'), h('input', { id: 'f-at', name: 'at', autocomplete: 'off', spellcheck: 'false', inputmode: 'url', placeholder: tunnelEnd(8013), 'aria-describedby': 'f-at-hint' }), h('p', { class: 'soft small', id: 'f-at-hint' }, 'An invitation never holds an address of this machine. With a tunnel, give its end here: ', h('code', {}, tunnelEnd()), '. With an https name in the invitation, leave this empty.')]
    : h('p', { class: 'soft small' }, 'Only the https addresses of the invitation are tried. Through a tunnel, the owner follows it on this machine: ', h('code', {}, `peer link add --at ${tunnelEnd()}`)),
], (data) => { const given = Object.fromEntries([...data].map(([k, v]) => [k, v.trim()]).filter(([, v]) => v)); if (given.at) given.at = addressOf(given.at); return change('admin', '/links', { body: given, what: 'Follow an instance' }); }); if (done) toast('This instance is followed now'); };

const shown = ({ invitation, expires }, name) => { const { port, addresses } = got('/links.json') ?? { addresses: [] }; const named = addresses.some((a) => a.startsWith('https:')); return open((box) => { let copied = false; return h('div', { class: 'invited' }, h('p', {}, 'On ', h('strong', {}, name), ', open Administration, "Follow an instance", and paste this. It is shown once, and works once.'),
  h('p', { class: 'secret', tabindex: 0 }, invitation), h('p', { class: 'soft small' }, `Unused, it is forgotten at ${new Date(expires).toLocaleTimeString([], { timeStyle: 'short' })}.`),
  h('p', { class: 'soft small' }, named ? `It holds the https name of this instance. To go through a tunnel instead, the owner of ${name}` : `This instance has no https name, so it holds no address: the owner of ${name}`, ' gives the end of the tunnel on that machine, ', h('code', {}, tunnelEnd(port)), port ? ' if both ends have the same number.' : '.'),
  h('div', { class: 'row end' }, h('button', { type: 'button', class: 'main', autofocus: true, onclick: async (e) => { const button = e.currentTarget.querySelector('span'); try { await navigator.clipboard.writeText(invitation); copied = true; } catch { copied = false; } button.textContent = copied ? 'Copied' : 'Select it and copy it'; } }, icon('copy'), h('span', {}, 'Copy')), h('button', { type: 'button', onclick: () => box.close() }, 'Done'))); }, { title: 'The invitation', firm: true, wide: true }); };

const REPOS = [['none', 'None', 'only whether this machine works'], ['all', 'Every repository', 'those of today, and those added later'], ['some', 'Some', 'the ones you tick']];
const inviteOne = async () => {
  const own = got('/fleet.json')?.instances.find((s) => s.self)?.projects ?? []; let name = ''; let may = ['read']; let which = 'none'; const ticked = new Set();
  const made = await form('Invite a hub', (box) => { const set = (work) => () => { work(); box.redraw(); }; return [
    h('p', { class: 'soft' }, 'A hub shows this instance in its own page. Links, people, settings, commands, approvals and merges never pass.'),
    h('label', { for: 'i-name' }, 'Its name'), h('input', { id: 'i-name', name: 'name', required: true, autofocus: true, autocomplete: 'off', pattern: '[a-z0-9][a-z0-9.\\-]*', title: 'lower-case letters, digits, dots and dashes', placeholder: 'the name its page shows' }),
    h('fieldset', {}, h('legend', {}, 'It may'), RIGHTS.map(([r, word, text]) => h('label', { class: 'tick', key: r }, h('input', { type: 'checkbox', checked: may.includes(r), onchange: set(() => { may = RIGHTS.map(([x]) => x).filter((x) => (x === r) !== may.includes(x)); }) }), h('span', {}, h('strong', {}, word), h('span', { class: 'soft small' }, text))))),
    h('fieldset', {}, h('legend', {}, 'For which repositories'), REPOS.filter(([id]) => id !== 'some' || own.length > 0).map(([id, word, text]) => h('label', { class: 'tick', key: id }, h('input', { type: 'radio', name: 'which', checked: which === id, onchange: set(() => { which = id; }) }), h('span', {}, h('strong', {}, word), h('span', { class: 'soft small' }, text)))),
      which === 'some' && h('div', { class: 'ticks', key: 'own', role: 'group', 'aria-label': 'Repositories' }, own.map((p) => h('label', { class: 'tick', key: p.repo }, h('input', { type: 'checkbox', checked: ticked.has(p.repo), onchange: set(() => { if (!ticked.delete(p.repo)) ticked.add(p.repo); }) }), h('span', {}, p.repo))))),
    h('div', { class: 'note', 'data-tone': which === 'all' && ['control', 'terminal'].some((r) => may.includes(r)) ? 'you' : 'calm', key: 'says' }, icon('link'), h('div', { role: 'status' }, may.length === 0 ? h('p', {}, 'Tick at least one right.') : inviteSays(may, which).map((t) => h('p', { key: t }, t)))),
  ]; }, (data) => {
    name = data.get('name'); if (may.length === 0) throw new Failed('form', 'tick at least one right'); if (which === 'some' && ticked.size === 0) throw new Failed('form', 'tick a repository, or choose "None"');
    return change('admin', '/links/in', { body: { name, may, projects: which === 'all' ? 'all' : which === 'some' ? [...ticked] : [] }, what: `Invite ${name}` });
  });
  if (made?.invitation) await shown(made, name);
};
const end = async (side, l) => {
  const out = side === 'out'; if (!await sure({ title: out ? `Stop following ${l.name}?` : l.expires ? `Withdraw the invitation of ${l.name}?` : `Remove ${l.name}?`, text: out ? 'It leaves the fleet and its sessions leave this page. Its work goes on.' : l.expires ? 'The line you gave no longer works.' : 'It can no longer read or instruct this instance. The sessions it opened stay here.', yes: out ? 'Stop following' : l.expires ? 'Withdraw it' : 'Remove it' })) return;
  press.run(`end ${side} ${l.name}`, async () => { if (await change('admin', `/links/${side}/${enc(l.name)}`, { method: 'DELETE', body: null, what: `Remove ${l.name}` }) !== GIVEN_UP) toast(`${l.name} is removed`); });
};

// Sonde and a terminal of each machine, from here too; and for one that is closed, what opens it.
const intoMachine = (name) => {
  const all = waysOf(got('/fleet.json')?.instances.find((i) => i.name === name), S.me); const shut = all.filter((w) => w.why); if (all.length === 0) return null;
  return h('div', { class: 'into', key: 'into' }, ways(all, name), shut.length > 0 && h('details', { key: 'shut' }, h('summary', { 'aria-label': `${shut.map((w) => w.word).join(' and ')} of ${name}: how to open` }, `${shut.map((w) => w.word).join(' and ')}: how to open`), h('ul', { role: 'list' }, [...new Set(shut.map((w) => w.why))].map((why) => h('li', { key: why, class: 'small' }, shut.length > 1 && shut[0].why !== shut[1].why && h('strong', {}, `${shut.find((w) => w.why === why).word}. `), why)))));
};
const link = (side) => (l) => h('li', { key: l.name, class: 'link' },
  h('div', { class: 'link-name' }, side === 'out' ? h('a', { href: hashOf('fleet', l.name) }, h('strong', {}, l.name)) : h('strong', {}, l.name), l.expires ? pill({ tone: 'you', icon: 'clock', text: 'Invited, not used yet' }) : side === 'out' && l.state && pill(l.state === 'ok' ? { tone: 'good', icon: 'link', text: 'Linked' } : stateOf({ link: { state: l.state } }))),
  h('div', { class: 'link-facts' }, rights(l.may), h('p', { class: 'soft small' }, reposLine(l.projects)),
    h('p', { class: 'soft small' }, l.expires ? `The invitation ends in ${spent(l.expires - now())}` : ['Since ', exact(l.since), l.seen && [', seen ', age(l.seen), ' ago']]), !l.expires && (l.address || l.fingerprint) && h('p', { class: 'soft small' }, l.address, l.address && l.fingerprint && ' · ', l.fingerprint && ['key ', h('code', {}, l.fingerprint)]), side === 'out' && l.state && l.state !== 'ok' && h('p', { class: 'small' }, LINK_HELP[l.state]), side === 'out' && intoMachine(l.name)),
  S.me.write && h('button', { type: 'button', class: 'quiet round', disabled: press.busy !== null, 'aria-label': side === 'out' ? `Stop following ${l.name}` : `Remove ${l.name}`, onclick: () => end(side, l) }, icon('trash')));
const facts = (links) => panel('self', S.me.instance.name, 'This instance', null, h('dl', { class: 'facts' }, [['Version', `Peer ${S.me.instance.version}`], ['System', ({ macos: 'macOS', linux: 'Linux', windows: 'Windows' })[S.me.instance.os] ?? S.me.instance.os], ['Addresses', h('span', {}, [...new Set([tunnelEnd(links.port), ...links.addresses])].map((a) => h('code', { key: a }, a)))], ['From the page', S.me.write ? 'a person can change things' : 'read-only']].map(([k, v]) => h('div', { key: k }, h('dt', {}, k), h('dd', {}, v)))), intoMachine(S.me.instance.name), h('p', { class: 'soft small' }, 'Its name changes on the machine: ', h('code', {}, 'peer link name <name>')));
const people = (all) => panel('people', 'People', 'Who may use this page. On the machine: "peer dashboard invite <person>".', null, all.length === 0 ? h('p', { class: 'soft' }, 'Nobody yet.') : h('ul', { class: 'people', role: 'list' }, all.map((p) => h('li', { key: p.name }, h('span', { class: 'face', 'aria-hidden': 'true' }, p.name[0].toUpperCase()),
  h('div', {}, h('p', {}, h('strong', {}, p.name)), rights(p.may)), h('ul', { class: 'has', role: 'list' }, [[p.paired, 'authenticator'], [p.console, 'own address'], ...p.media.map((m) => [true, m === 'sms' ? 'SMS' : m === 'whatsapp' ? 'WhatsApp' : m])].map(([yes, word]) => h('li', { key: word, 'data-yes': yes ? '' : undefined }, icon(yes ? 'check' : 'close'), yes ? word : `no ${word}`)))))));
const journal = (lines) => panel('journal', 'Journal', 'Each change made through the page or through a link, never its words.', null, lines.length === 0 ? h('p', { class: 'soft' }, 'No change yet.') : h('ul', { class: 'journal', role: 'list' }, lines.map((l, i) => h('li', { key: `${l.at} ${lines.length - i}` }, h('span', { class: 'soft small' }, h('time', { title: exact(l.at) }, age(l.at, { after: ' ago' }))), h('span', {}, h('strong', {}, l.who), l.hub && ` through ${l.hub}`, ' ', l.what, l.instance && h('span', { class: 'soft' }, ` on ${l.instance}`))))));

export const drawAdmin = () => {
  const links = got('/links.json'); const all = got('/people.json'); const lines = got('/journal.json'); const error = troubleWith('/links.json');
  const part = (path, value, draw) => (value ? draw(value) : troubleWith(path) ? trouble(troubleWith(path).message, 'This page tries again by itself.') : loading(2)); const act = (word, name, work) => S.me.write && h('button', { type: 'button', onclick: work }, icon(name), word);
  return [title('Administration'), press.error && h('p', { class: 'wrong', role: 'alert' }, icon('alert'), h('span', {}, press.error)),
    !links ? (error ? trouble(error.message, 'This page tries again by itself.') : loading(4)) : h('div', { class: 'panels' }, h('div', { class: 'column', key: 'a' },
      panel('out', `Instances ${links.name} follows`, 'They appear in the Fleet, and their sessions here.', act('Follow an instance', 'plus', followOne), links.out.length === 0 ? empty('fleet', 'It follows nobody', 'Follow another machine to see both from this page.') : h('ul', { class: 'links', role: 'list' }, links.out.map(link('out')))),
      panel('in', `Hubs that follow ${links.name}`, 'They see this instance in their own page.', mayInvite(S.me) && act('Invite a hub', 'link', inviteOne), !mayInvite(S.me) && h('p', { class: 'soft small', key: 'where' }, ownerHere(S.me) ? 'This page is read-only. ' : 'Only the owner invites a hub, on the machine itself. ', 'In a terminal there: ', h('code', {}, 'peer link invite <hub>')), links.in.length === 0 ? h('p', { class: 'soft' }, 'No other instance sees this one.') : h('ul', { class: 'links', role: 'list' }, links.in.map(link('in')))), part('/people.json', all, (x) => people(x.people))),
    h('div', { class: 'column', key: 'b' }, facts(links), part('/journal.json', lines, (x) => journal(x.lines))))];
};
