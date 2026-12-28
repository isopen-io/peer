// THE NETWORK of a Mac: interfaces, addresses, the way out, the Wi-Fi radio. A person may be reading this through it, so
// every change waits for "Keep it?", and the radio that leads outside is never switched off.

import { fact, group, look, size } from '../../facts.mjs';
import { DNS, LINKS, linksIn, ROUTE, routeIn, serversIn } from '../asks.mjs';
import { networksOf } from '../scan.mjs';
import { radioOf } from '../system.mjs';

const mtu = (n, carries) => ({ id: `network.mtu.${n.id}`, name: `${n.id}: MTU`, help: 'The largest packet it sends. Too large for the road, some pages never load.', kind: 'number', values: { min: 1280, max: n.wireless ? 1500 : 9000, step: 1, unit: 'bytes' }, files: [`mtu/${n.id}`], source: `ifconfig ${n.id} mtu`, holds: true, risk: carries ? 'careful' : null, leans: carries ? [`${n.id} is the way to the network`] : [], confirm: n.id, keep: { never: 'macOS forgets it when it restarts: a value that cuts the way in does not come back' }, run: (text) => ['ifconfig', n.id, 'mtu', text] });
const radio = (r, carrier) => ({ id: `network.radio.${r.link}`, name: 'Wi-Fi', help: 'The radio of the wireless network.', kind: 'toggle', values: [false, true], on: 'on', off: 'off', files: [`wifi/${r.link}`], source: `networksetup -setairportpower ${r.link}`, holds: true, check: (on) => (!on && carrier === r.link ? `this radio carries the way to the network (${r.link})` : null), keep: { itself: true, never: 'macOS keeps it by itself' }, run: (text) => ['networksetup', '-setairportpower', r.link, text] });

export default {
  id: 'network', order: 60, sets: true, name: 'Network', summary: 'Interfaces, addresses, the way out and the Wi-Fi radio',
  read: ({ m }) => {
    const nets = networksOf(m); const links = m.say(LINKS, linksIn); const out = m.say(ROUTE, routeIn); const servers = m.say(DNS, serversIn); const r = radioOf(m.say);
    return {
      groups: [
        group('outside', 'The way out', [fact('route', 'Default route', out.link ? `${out.gateway ? `${out.gateway} through ` : ''}${out.link}` : 'none', { kind: 'state', state: out.link ? 'good' : 'warn' }), fact('servers', 'Name servers', servers, { kind: 'list' })]),
        group('radios', 'Radios', [], r ? [radio(r, out.link)] : []),
        ...nets.map((n) => group(`interface.${n.id}`, n.id, [
          fact(`interface.${n.id}.state`, 'State', n.state, { kind: 'state', state: n.state === 'up' ? 'good' : null, detail: [n.about, out.link === n.id && 'leads outside'].filter(Boolean).join(', ') || null }),
          fact(`interface.${n.id}.speed`, 'Speed', n.megabits, { unit: 'Mb/s' }), fact(`interface.${n.id}.addresses`, 'Addresses', links.get(n.id)?.addresses ?? null, { kind: 'list' }),
          fact(`interface.${n.id}.traffic`, 'Received and sent', n.received === null ? null : `${size(n.received)} in, ${size(n.sent ?? 0)} out`, { state: n.errors > 0 ? 'warn' : null, detail: n.errors > 0 ? `${n.errors} errors` : null }),
        ], /^en\d+$/.test(n.id) ? [mtu(n, out.link === n.id)] : [])),
      ],
      attention: [...(nets.length > 0 && !out.link ? [look('Nothing leads outside: no interface is up')] : []), ...(out.link && servers.length === 0 ? [look('No name server is set: addresses such as example.org may not be found')] : []), ...nets.filter((n) => n.errors >= 100).map((n) => look(`${n.id} counted ${n.errors} errors: look at its cable or its signal`))],
    };
  },
};
