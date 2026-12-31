// THE NETWORK: interfaces, addresses, the way out, the radios. A person may be reading this through it, so every change
// waits for "Keep it?", and the radio that leads outside is never switched off.

import { carriersOf } from '../critical.mjs';
import { fact, group, look, placeOf, plain, size, words } from '../facts.mjs';
import { networksOf } from '../scan.mjs';

const MANAGERS = ['NetworkManager.service', 'systemd-networkd.service', 'connman.service', 'dhcpcd.service', 'networking.service'];
const RADIO = { wlan: ['wifi', 'Wi-Fi'], bluetooth: ['bluetooth', 'Bluetooth'] };

const readsJson = (text) => { try { const x = JSON.parse(text); return Array.isArray(x) ? x : []; } catch { return []; } };
const addressesOf = (run) => { const r = run(['ip', '-j', '-d', 'addr', 'show']); return new Map(readsJson(r.out).map((x) => [x.ifname, { most: x.max_mtu > 0 ? x.max_mtu : null, list: (x.addr_info ?? []).filter((a) => a.local).map((a) => `${a.local}/${a.prefixlen}`) }])); };
const four = (hex) => hex.match(/../g).map((b) => parseInt(b, 16)).reverse().join('.');
const waysOut = (m) => m.lines('proc/net/route').slice(1).map(words).filter((f) => f[1] === '00000000' && f[7] === '00000000').map((f) => (/^0{8}$/.test(f[2]) ? f[0] : `${four(f[2])} through ${f[0]}`));
const hasIpv6 = (m, n) => m.lines('proc/net/if_inet6').some((l) => words(l).at(-1) === n) || m.text(`proc/sys/net/ipv6/conf/${n}/disable_ipv6`) === '0';

const mtu = (m, n, carriers, most) => {
  const file = `sys/class/net/${n}/mtu`; const outside = carriers.includes(n);
  return { id: `network.mtu.${n}`, name: `${n}: MTU`, help: 'The largest packet it sends. Too large for the road, some pages never load.', kind: 'number', values: { min: hasIpv6(m, n) ? 1280 : 576, max: most ?? 65_535, step: 1, unit: 'bytes' }, files: [`${placeOf(m, `sys/class/net/${n}`)}/mtu`], source: `/${file}`, holds: true, risk: outside ? 'careful' : null, leans: outside ? [`${n} is the way to the network`] : [], confirm: n, keep: { tmpfiles: [file] }, setBy: MANAGERS };
};

// A radio that cannot be told from the one in use is taken for it.
const carries = (m, radio, type, carriers) => {
  const paths = carriers.map((n) => ({ n, real: m.real(`sys/class/net/${n}`) ?? '', chip: m.linked(`sys/class/net/${n}/phy80211`), files: m.list(`sys/class/net/${n}`) }));
  if (type === 'bluetooth') return paths.find((p) => p.real.includes('/bluetooth/'))?.n;
  const own = m.real(`sys/class/rfkill/${radio}`)?.match(/\/ieee80211\/([^/]+)\//)?.[1];
  return paths.find((p) => (p.chip !== null || p.files.includes('wireless')) && (!own || !p.chip || own === p.chip))?.n;
};
const radiosOf = (m, carriers) => m.list('sys/class/rfkill').filter((r) => /^rfkill\d+$/.test(r)).map((r) => {
  const at = `sys/class/rfkill/${r}`; const type = m.text(`${at}/type`); if (!Object.hasOwn(RADIO, type ?? '')) return null;
  // Its last three words say its kind and its name: ieee80211/phy0/rfkill0, bluetooth/hci0/rfkill1.
  const place = placeOf(m, at, `sys/class/${m.real(at).split('/').slice(-3).join('/')}`); const [, word] = RADIO[type]; const used = carries(m, r, type, carriers);
  return { id: `network.radio.${r}`, name: `${word} (${m.shown(`${at}/name`) ?? r})`, help: type === 'wlan' ? 'The radio of the wireless network.' : 'The radio of keyboards, mice and headphones without a wire.', kind: 'toggle', values: [false, true], on: '0', off: '1', files: [`${place}/soft`], source: `/${at}/soft`, holds: true,
    stuck: m.text(`${at}/hard`) === '1' ? 'a switch or a key of the machine holds it off' : null, check: (on) => (!on && used ? `this radio carries the way to the network (${used})` : null), keep: { never: 'the system gives each radio back its last state by itself (systemd-rfkill)' } };
}).filter(Boolean);

export default {
  id: 'network', order: 60, sets: true, name: 'Network', summary: 'Interfaces, addresses, the way out and the radios',
  read: ({ m, run }) => {
    const nets = networksOf(m); const addresses = addressesOf(run); const carriers = carriersOf(m); const out = waysOut(m);
    const servers = m.lines('etc/resolv.conf').map((l) => l.match(/^nameserver\s+(\S+)/)?.[1]).filter(Boolean);
    return {
      groups: [
        group('outside', 'The way out', [
          fact('route', 'Default route', out.join(', ') || (carriers.length > 0 ? null : 'none'), { kind: 'state', state: out.length > 0 ? 'good' : 'warn' }),
          fact('servers', 'Name servers', servers, { kind: 'list' }),
        ]),
        group('radios', 'Radios', [], radiosOf(m, carriers)),
        ...nets.map((n) => group(`interface.${n.id}`, n.id, [
          fact(`interface.${n.id}.state`, 'State', n.state, { kind: 'state', state: n.state === 'up' ? 'good' : null, detail: [n.wireless ? 'wireless' : null, n.driver && `driver ${n.driver}`, carriers.includes(n.id) && 'leads outside'].filter(Boolean).join(', ') || null }),
          fact(`interface.${n.id}.speed`, 'Speed', n.megabits, { unit: 'Mb/s' }),
          fact(`interface.${n.id}.addresses`, 'Addresses', addresses.get(n.id)?.list ?? null, { kind: 'list' }),
          fact(`interface.${n.id}.traffic`, 'Received and sent', n.received === null ? null : `${size(n.received)} in, ${size(n.sent ?? 0)} out`, { state: n.errors > 0 ? 'warn' : null, detail: n.errors > 0 ? `${n.errors} errors` : null }),
        ], plain(n.id) ? [mtu(m, n.id, carriers, addresses.get(n.id)?.most)] : [])),
      ],
      attention: [
        ...(nets.length > 0 && out.length === 0 && carriers.length === 0 ? [look('Nothing leads outside: no interface is up')] : []),
        ...(out.length > 0 && servers.length === 0 && m.there('etc/resolv.conf') ? [look('No name server is set: addresses such as example.org may not be found')] : []),
        ...nets.filter((n) => n.errors >= 100).map((n) => look(`${n.id} counted ${n.errors} errors: look at its cable or its signal`)),
      ],
    };
  },
};
