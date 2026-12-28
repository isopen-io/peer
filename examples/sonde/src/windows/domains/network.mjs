// THE NETWORK on Windows: interfaces, addresses, the way out. A person may be reading this through it, so the one change
// it makes waits for "Keep it?", and a restart undoes it.

import { fact, group, look, size } from '../../facts.mjs';
import { LINKS, linksIn } from '../asks.mjs';
import { networkOf, networksOf } from '../scan.mjs';

const mtu = (n, carries) => ({ id: `network.mtu.${n.index}`, name: `${n.id}: MTU`, help: 'The largest packet it sends. Too large for the road, some pages never load.', kind: 'number', values: { min: 1280, max: 9000, step: 1, unit: 'bytes' }, files: [`mtu/${n.index}`], source: `netsh interface ipv4 set subinterface ${n.index}`, holds: true, risk: carries ? 'careful' : null, leans: carries ? [`${n.id} is the way to the network`] : [], confirm: String(n.index), keep: { never: 'Windows forgets it when it restarts: a value that cuts the way in does not come back' },
  run: (text) => ['netsh', 'interface', 'ipv4', 'set', 'subinterface', String(n.index), `mtu=${text}`, 'store=active'] });

export default {
  id: 'network', order: 60, sets: true, name: 'Network', summary: 'Interfaces, addresses, and the way out',
  read: ({ m }) => {
    const { addresses, routes, dns } = networkOf(m); const nets = networksOf(m); const links = m.say(LINKS, linksIn); const named = new Map(nets.map((n) => [n.index, n]));
    const out = (routes ?? []).filter((r) => named.get(r.InterfaceIndex)?.state !== 'down').sort((a, b) => (a.RouteMetric ?? 0) - (b.RouteMetric ?? 0)); const carriers = new Set(out.map((r) => r.InterfaceIndex));
    const servers = [...new Set((dns ?? []).filter((d) => carriers.has(d.InterfaceIndex)).flatMap((d) => [d.ServerAddresses].flat().filter(Boolean)))];
    const own = (n) => (addresses ?? []).filter((a) => a.InterfaceIndex === n.index).map((a) => `${a.IPAddress.split('%')[0]}/${a.PrefixLength}`);
    return {
      groups: [
        group('outside', 'The way out', [
          fact('route', 'Default route', out.map((r) => `${/^(0\.0\.0\.0|::)$/.test(r.NextHop) ? '' : `${r.NextHop} through `}${named.get(r.InterfaceIndex)?.id ?? `interface ${r.InterfaceIndex}`}`).join(', ') || (routes === null ? null : 'none'), { kind: 'state', state: out.length > 0 ? 'good' : 'warn' }),
          fact('servers', 'Name servers', servers, { kind: 'list' }),
        ]),
        ...nets.map((n) => group(`interface.${n.index}`, n.id, [
          fact(`interface.${n.index}.state`, 'State', n.state, { kind: 'state', state: n.state === 'up' ? 'good' : null, detail: [n.about, n.wireless ? 'wireless' : null, n.driver && `driver ${n.driver}`, carriers.has(n.index) && 'leads outside'].filter(Boolean).join(', ') || null }),
          fact(`interface.${n.index}.speed`, 'Speed', n.megabits, { unit: 'Mb/s' }),
          fact(`interface.${n.index}.addresses`, 'Addresses', own(n), { kind: 'list' }),
          fact(`interface.${n.index}.traffic`, 'Received and sent', n.received === null ? null : `${size(n.received)} in, ${size(n.sent ?? 0)} out`, { state: n.errors > 0 ? 'warn' : null, detail: n.errors > 0 ? `${n.errors} errors` : null }),
        ], links.has(n.index) ? [mtu(n, carriers.has(n.index))] : [])),
      ],
      attention: [
        ...(routes !== null && routes !== undefined && nets.length > 0 && out.length === 0 ? [look('Nothing leads outside: no interface is up')] : []),
        ...(out.length > 0 && servers.length === 0 && dns ? [look('No name server is set: addresses such as example.org may not be found')] : []),
        ...nets.filter((n) => n.errors >= 100).map((n) => look(`${n.id} counted ${n.errors} errors: look at its cable or its signal`)),
      ],
    };
  },
};
