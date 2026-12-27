// WHAT KEEPS THE MACHINE UP: the disks in use, the way to the network, the display it started on, the keyboards.
//
// A device is kept when one of these hangs below it, so the bridge or the hub on the way is kept too. When Sonde cannot
// tell which device it is, it keeps all of that kind: a doubt never lets a disk go.

const fields = (m, path) => m.lines(path).map((l) => l.split(/\s+/));
const unquote = (s) => s.replace(/\\([0-7]{3})/g, (_, n) => String.fromCharCode(parseInt(n, 8)));

// A disk made of others leads to them: LVM, LUKS, RAID; and an NVMe drive seen through several paths. Null: it leads nowhere.
const below = (m, path, depth = 0) => {
  if (!path || depth > 8) return [null];
  const under = m.list(`${path}/slaves`);
  const whole = m.list(path).includes('partition') ? path.split('/').slice(0, -1).join('/') : null;
  const next = under.length > 0 ? under.map((s) => m.real(`${path}/slaves/${s}`)) : whole ? [whole] : [];
  if (under.length > 0 || (whole && m.list(`${whole}/slaves`).length > 0)) return next.flatMap((p) => below(m, p, depth + 1));
  const subsystem = path.match(/^sys\/devices\/virtual\/nvme-subsystem\/[^/]+/)?.[0];
  return subsystem ? m.list(subsystem).filter((n) => /^nvme\d+$/.test(n)).map((n) => m.real(`${subsystem}/${n}`)).filter(Boolean) : [path];
};
const blockNamed = (m, source) => {
  if (!source.startsWith('/dev/') || source.includes('..')) return null;
  const mapped = source.startsWith('/dev/mapper/') && m.list('sys/block').find((b) => m.text(`sys/block/${b}/dm/name`) === source.slice(12));
  return m.real(`sys/class/block/${mapped || source.slice(5).replaceAll('/', '!')}`) ?? m.real(`sys/block/${mapped || source.slice(5)}`);
};
const isReal = (path) => path && !path.startsWith('sys/devices/virtual/');

// What stands on no disk of its own. Any other kind is taken for a disk, the ones that nobody knows yet included.
const DISKLESS = new Set(['autofs', 'binfmt_misc', 'bpf', 'ceph', 'cgroup', 'cgroup2', 'cifs', 'configfs', 'debugfs', 'devpts', 'devtmpfs', 'efivarfs', 'fusectl', 'hugetlbfs', 'mqueue', 'nfs', 'nfs4', 'nfsd', 'nsfs', 'overlay', 'proc', 'pstore', 'ramfs', 'rootfs', 'rpc_pipefs', 'securityfs', 'selinuxfs', 'smb3', 'sysfs', 'tmpfs', 'tracefs', 'virtiofs', '9p']);
const diskless = (type) => DISKLESS.has(type) || /^fuse\./.test(type);
// In memory, on another machine, or a file of a disk that is itself mounted.
const HOLLOW = /^sys\/devices\/virtual\/block\/(loop|z?ram|nbd)\d/;

const disks = (m) => {
  // id, parent, major:minor, root, place, options… - type, source, …
  const infos = fields(m, 'proc/self/mountinfo').map((f) => { const dash = f.indexOf('-', 6); return { number: f[2], place: unquote(f[4] ?? ''), type: f[dash + 1], source: unquote(f[dash + 2] ?? '') }; });
  const mounts = infos.length > 0 ? infos : fields(m, 'proc/mounts').map(([source, place, type]) => ({ source: unquote(source), place: unquote(place ?? ''), type }));
  const pathOf = ({ number, source }) => (number && !number.startsWith('0:') ? m.real(`sys/dev/block/${number}`) : null) ?? blockNamed(m, source);
  const used = [
    ...mounts.map((x) => ({ why: x.place === '/' ? 'the disk of the system' : `the disk mounted on ${x.place}`, root: x.place === '/', path: pathOf(x), none: diskless(x.type) })),
    ...fields(m, 'proc/swaps').slice(1).filter(([, type]) => type === 'partition').map(([source]) => ({ why: 'a disk used as memory (swap)', path: blockNamed(m, source) })),
    ...m.list('sys/fs/btrfs').flatMap((v) => m.list(`sys/fs/btrfs/${v}/devices`).map((d) => ({ why: 'a disk of a btrfs volume', volume: true, path: m.real(`sys/fs/btrfs/${v}/devices/${d}`) }))),
  ];
  // A btrfs volume names one of its disks when it is mounted: the others are only in its own list.
  const alone = mounts.some((x) => x.type === 'btrfs' && !used.some((u) => u.volume && u.path && u.path === pathOf(x)));
  const found = used.map((u) => ({ ...u, ends: below(m, u.path) }));
  const kept = found.flatMap(({ why, ends, root }) => ends.filter(isReal).map((p) => ({ why, path: p, root })));
  // One disk in use that leads to no device: it may be any of them.
  const lost = alone || found.some(({ ends, none }) => !(none && ends.every((p) => p === null)) && (ends.length === 0 || ends.some((p) => !isReal(p) && !HOLLOW.test(p ?? ''))));
  return { kept, sure: kept.some((k) => k.root) && !lost };
};

// The interfaces that lead outside: those of a default route, and what they stand on.
const leading = (m) => {
  const names = m.list('sys/class/net');
  const named = [
    ...fields(m, 'proc/net/route').slice(1).filter((f) => f[1] === '00000000' && f[7] === '00000000').map((f) => f[0]),
    ...fields(m, 'proc/net/ipv6_route').filter((f) => /^0{32}$/.test(f[0]) && f[1] === '00').map((f) => f.at(-1)),
  ].filter((n) => n !== 'lo' && names.includes(n));
  // A bridge, a bond or a VLAN stands on other interfaces: each level is on the way.
  const down = (n, depth = 0) => { const under = m.list(`sys/class/net/${n}`).filter((f) => f.startsWith('lower_')).map((f) => f.slice(6)); return [n, ...(depth < 8 ? under.flatMap((u) => down(u, depth + 1)) : [])]; };
  const ends = (list) => [...new Set(list.flatMap((n) => down(n)))].filter((n) => isReal(m.real(`sys/class/net/${n}`)));
  const known = ends(named);
  // A tunnel, or no default route at all: every interface that is up may be the one a person came through.
  return { named: named.flatMap((n) => down(n)), sure: known.length > 0, ends: known.length > 0 ? known : ends(names.filter((n) => m.text(`sys/class/net/${n}/operstate`) === 'up')) };
};
export const carriersOf = (m) => { const { named, ends } = leading(m); return [...new Set([...named, ...ends])]; };
const ways = (m) => { const { sure, ends } = leading(m); return ends.map((n) => ({ why: `${sure ? 'the way to the network' : 'a network in use'} (${n})`, path: m.real(`sys/class/net/${n}`) })); };
const displays = (m) => [
  ...m.list('sys/bus/pci/devices').filter((d) => m.text(`sys/bus/pci/devices/${d}/boot_vga`) === '1').map((d) => m.real(`sys/bus/pci/devices/${d}`)),
  ...m.list('sys/class/graphics').filter((f) => /^fb\d+$/.test(f)).map((f) => m.real(`sys/class/graphics/${f}`)),
].filter(isReal).map((path) => ({ why: 'the display the machine started on', path }));

// A keyboard is an input device that has every key from Escape to S, the rule of udev: a mouse, a button or a remote
// control has not. Its lowest keys are the end of the last word. Which one a person types on is not told: each is kept.
const typesOn = (m, input) => { const last = m.text(`${input}/capabilities/key`)?.split(' ').at(-1); return /^[0-9a-f]{1,16}$/.test(last ?? '') && (BigInt(`0x${last}`) & 0xfffffffen) === 0xfffffffen; };
const keyboards = (m) => {
  const found = m.list('sys/class/input').filter((i) => /^input\d+$/.test(i)).map((i) => m.real(`sys/class/input/${i}`)).filter((p) => p && typesOn(m, p));
  // One that speaks Bluetooth hangs below no adapter: it may have come through any of them.
  const byAir = found.some((p) => !isReal(p) && m.text(`${p}/id/bustype`) === '0005');
  return [...found.filter(isReal).map((path) => ({ why: 'a keyboard', path })), ...(byAir ? m.list('sys/class/bluetooth').filter((h) => /^hci\d+$/.test(h)).map((h) => ({ why: 'the way to a Bluetooth keyboard', path: m.real(`sys/class/bluetooth/${h}`) })) : []).filter((k) => isReal(k.path))];
};

// → ({ path, kind }) => the reasons to leave this device alone.
export const keepers = (m) => {
  const { kept: held, sure } = disks(m); const kept = [...held, ...ways(m), ...displays(m), ...keyboards(m)];
  const blocks = sure ? [] : m.list('sys/class/block').map((b) => m.real(`sys/class/block/${b}`)).filter(isReal);
  const holds = (path, other) => other === path || other.startsWith(`${path}/`);
  return ({ path, kind }) => (path === null ? ['its place in the machine cannot be read'] : [...new Set([
    ...kept.filter((k) => holds(path, k.path)).map((k) => k.why),
    ...(!sure && (kind === 'storage' || blocks.some((b) => holds(path, b))) ? ['storage, and Sonde cannot tell which disk holds the system, or another one in use'] : []),
  ])]);
};
