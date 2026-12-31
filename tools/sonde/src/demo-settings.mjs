// THE MADE-UP LAPTOP, CONFIGURED: what every domain reads, with at least one thing to look at in each, and a systemd
// and an "ip" that only exist in memory.

const CPU = 'sys/devices/system/cpu'; const DISK = 'sys/devices/pci0000:00/0000:00:06.0/0000:04:00.0/nvme/nvme0/nvme0n1';
const WIFI = 'sys/devices/pci0000:00/0000:00:14.3'; const CABLE = 'sys/devices/pci0000:00/0000:00:1f.6/net/enp0s31f6'; const BOOT = '3f0c5a52-7f0e-4c1b-9d8e-5a0f1f3e2b10';
const KEYBOARD = 'sys/devices/pci0000:00/0000:00:14.0/usb1/1-3/1-3:1.0/0003:046D:C33F.0001/input/input3';
const folder = (at, files) => Object.fromEntries(Object.entries(files).map(([f, text]) => [`${at}/${f}`, String(text)]));

const sysctl = {
  'vm/swappiness': 10, 'vm/dirty_ratio': 20, 'vm/dirty_background_ratio': 10, 'vm/dirty_bytes': 0, 'vm/dirty_background_bytes': 0, 'vm/vfs_cache_pressure': 100, 'vm/overcommit_memory': 0, 'vm/max_map_count': 1048576, 'vm/min_free_kbytes': 67584,
  'net/ipv4/ip_forward': 0, 'net/ipv4/tcp_congestion_control': 'cubic', 'net/ipv4/tcp_available_congestion_control': 'reno cubic bbr', 'net/ipv4/tcp_fastopen': 1, 'net/ipv4/tcp_syncookies': 1, 'net/ipv4/ip_local_port_range': '32768\t60999',
  'net/ipv6/conf/all/forwarding': 0, 'net/ipv6/conf/wlan0/disable_ipv6': 0, 'net/ipv6/conf/enp0s31f6/disable_ipv6': 1, 'net/core/default_qdisc': 'fq_codel', 'net/core/somaxconn': 4096, 'net/core/rmem_max': 212992,
  'fs/inotify/max_user_watches': 65536, 'fs/inotify/max_user_instances': 128, 'fs/inotify/max_queued_events': 16384, 'fs/file-max': '9223372036854775807', 'fs/file-nr': '14208\t0\t9223372036854775807', 'fs/protected_symlinks': 1,
  'kernel/sysrq': 16, 'kernel/dmesg_restrict': 1, 'kernel/kptr_restrict': 0, 'kernel/perf_event_paranoid': 2, 'kernel/tainted': 4096, 'kernel/pid_max': 4194304, 'kernel/panic': 0, 'kernel/randomize_va_space': 2, 'kernel/random/boot_id': BOOT,
  'net/ipv6/conf/wlan0/stable_secret': 'fd00:dead:beef::1', 'net/ipv4/tcp_fastopen_key': '00000000-00000000-00000000-00000000',
};
const policies = Object.assign({}, ...[0, 4, 8].map((n) => folder(`${CPU}/cpufreq/policy${n}`, { scaling_governor: 'powersave', scaling_available_governors: 'performance powersave', energy_performance_preference: 'balance_performance', energy_performance_available_preferences: 'default performance balance_performance balance_power power', scaling_cur_freq: 1_400_000 + n * 50_000 })));

const at = (hours) => new Date(Date.now() - hours * 3_600_000).toISOString();
const swap = { 'proc/sys/vm/swappiness': { was: '60', now: '10' } }; const ahead = { 'sys/block/nvme0n1/queue/read_ahead_kb': { was: '128', now: '256' } };
const past = () => [
  { at: at(52), id: '5b1f0c1e-0000-4000-8000-000000000001', verb: 'bind', bus: 'pci', device: '0000:08:00.0', driver: 'rtsx_pci' }, { at: at(52), end: '5b1f0c1e-0000-4000-8000-000000000001', state: 'done' },
  { at: at(51), id: '7c20d41a-0000-4000-8000-000000000002', verb: 'unbind', bus: 'pci', device: '0000:08:00.0', driver: 'rtsx_pci', undoes: '5b1f0c1e-0000-4000-8000-000000000001' }, { at: at(51), end: '7c20d41a-0000-4000-8000-000000000002', state: 'done' },
  { at: at(50), id: '91ab6e02-0000-4000-8000-000000000003', verb: 'set', domain: 'storage', setting: 'storage.read_ahead.nvme0n1', about: 'nvme0n1: read ahead', was: 128, now: 256, texts: ahead, by: 'terminal', boot: 'the one before' },
  { at: at(3), id: 'c4d7f3b8-0000-4000-8000-000000000004', verb: 'set', domain: 'kernel', setting: 'kernel.swappiness', about: 'Swappiness', was: 60, now: 10, texts: swap, by: 'page', boot: BOOT }, { at: at(3), end: 'c4d7f3b8-0000-4000-8000-000000000004', state: 'done' },
];

export const settled = (l) => ({
  ...l, modes: { 'proc/sys/net/ipv6/conf/wlan0/stable_secret': 0o600, 'proc/sys/net/ipv4/tcp_fastopen_key': 0o600, 'proc/sys/net/ipv4/tcp_available_congestion_control': 0o444, 'proc/sys/fs/file-nr': 0o444, 'proc/sys/kernel/random/boot_id': 0o444 },
  files: {
    ...l.files, ...folder('proc/sys', sysctl), ...policies,
    'proc/cmdline': 'BOOT_IMAGE=/vmlinuz-6.18.4-demo root=UUID=5c1e0f7a-demo ro quiet splash', 'proc/version': 'Linux version 6.18.4-demo (builder@example) (gcc 15.2.0)',
    [`${CPU}/intel_pstate/no_turbo`]: '0', 'sys/firmware/acpi/platform_profile': 'balanced', 'sys/firmware/acpi/platform_profile_choices': 'low-power balanced performance', 'sys/power/mem_sleep': 's2idle [deep]', 'sys/power/state': 'freeze mem disk',
    ...folder('sys/class/power_supply/BAT0', { type: 'Battery', capacity: 87, status: 'Charging', cycle_count: 412, energy_full: 43_100_000, energy_full_design: 57_000_000, charge_control_start_threshold: 0, charge_control_end_threshold: 100 }), ...folder('sys/class/power_supply/AC', { type: 'Mains', online: 1 }),
    ...folder('sys/class/backlight/intel_backlight', { brightness: 420, max_brightness: 1060 }), 'sys/class/hwmon/hwmon4/name': 'thinkpad', 'sys/class/hwmon/hwmon4/fan1_input': '3180', 'sys/class/hwmon/hwmon4/pwm1': '128',
    ...folder(DISK, { 'queue/scheduler': '[none] mq-deadline kyber bfq', 'queue/read_ahead_kb': 128, 'nvme0n1p1/partition': 1, 'nvme0n1p1/size': 1048576, 'nvme0n1p2/size': 209715200, 'nvme0n1p3/partition': 3, 'nvme0n1p3/size': 1742757888 }),
    'proc/self/mountinfo': `${l.files['proc/self/mountinfo']}\n30 29 259:3 / /home rw,relatime shared:2 - ext4 /dev/nvme0n1p3 rw\n31 29 259:1 / /boot/efi rw,relatime shared:3 - vfat /dev/nvme0n1p1 rw`,
    [`${WIFI}/net/wlan0/mtu`]: '1500', ...folder(CABLE, { operstate: 'up', mtu: 1500, speed: 100, 'statistics/rx_bytes': 91_204_608, 'statistics/tx_bytes': 8_110_080, 'statistics/rx_errors': 1284, 'statistics/tx_errors': 0 }),
    ...folder(`${WIFI}/ieee80211/phy0/rfkill0`, { type: 'wlan', name: 'phy0', soft: 0, hard: 0, state: 1 }), ...folder('sys/devices/pci0000:00/0000:00:14.0/usb1/1-10/1-10:1.0/bluetooth/hci0/rfkill1', { type: 'bluetooth', name: 'hci0', soft: 1, hard: 0, state: 0 }),
    ...folder(KEYBOARD, { name: 'Logitech G815 Keyboard', 'id/bustype': '0003', 'capabilities/key': '1000000000007 ff9f207ac14057ff febeffdfffefffff fffffffffffffffe' }),
    'proc/net/if_inet6': 'fe800000000000001234567890abcdef 03 40 20 80    wlan0', 'etc/resolv.conf': 'nameserver 10.0.0.1\nnameserver 2606:4700:4700::1111',
    ...folder('sys/class/dmi/id', { product_version: 'Gen 4', bios_vendor: 'Example Firmware', bios_version: 'N3AET82W (1.47)', bios_date: '07/15/2026' }), 'sys/firmware/efi/fw_platform_size': '64', 'sys/firmware/efi/efivars/SecureBoot-8be4df61-93ca-11d2-aa0d-00e098032b8c': '\u0006\u0000\u0000\u0000\u0000',
    'etc/os-release': 'NAME="Example Linux"\nPRETTY_NAME="Example Linux 42"', 'etc/timezone': 'Europe/Paris',
    ...Object.fromEntries(['snd_hda_intel/parameters/power_save|10', 'i915/parameters/enable_psr|-1', 'iwlwifi/parameters/power_save|N', 'usbcore/parameters/autosuspend|2', 'nvme_core/parameters/io_timeout|30'].map((x) => x.split('|')).map(([f, v]) => [`sys/module/${f}`, v])), 'sys/module/sch_fq/refcnt': '0',
    'etc/sysctl.d/90-sonde.conf': '# Written by Sonde (sonde set --keep). Undo there rather than here: another first line makes Sonde leave this file alone.\nfs.inotify.max_user_watches = 524288',
    'etc/sysctl.d/99-editor.conf': '# Left by an editor\nfs.inotify.max_user_watches=65536', 'etc/tmpfiles.d/README': 'Files for systemd-tmpfiles.', 'run/systemd/sessions/2': 'UID=1000\nREMOTE=0', 'proc/self/cgroup': '0::/user.slice/user-1000.slice/session-2.scope',
    'var/lib/sonde/actions.jsonl': past().map((x) => JSON.stringify(x)).join('\n'),
  },
  links: {
    ...l.links, 'sys/dev/block/259:3': `${DISK}/nvme0n1p3`, 'sys/class/block/nvme0n1p3': `${DISK}/nvme0n1p3`, 'sys/dev/block/259:1': `${DISK}/nvme0n1p1`, 'sys/class/block/nvme0n1p1': `${DISK}/nvme0n1p1`, 'sys/class/net/enp0s31f6': CABLE, 'sys/class/input/input3': KEYBOARD,
    'sys/class/rfkill/rfkill0': `${WIFI}/ieee80211/phy0/rfkill0`, 'sys/class/rfkill/rfkill1': 'sys/devices/pci0000:00/0000:00:14.0/usb1/1-10/1-10:1.0/bluetooth/hci0/rfkill1', [`${WIFI}/net/wlan0/phy80211`]: `${WIFI}/ieee80211/phy0`,
  },
});

// unit: [description, active, starts, type, id, whether it counts as running once it has run, what it comes before and what needs it]
const UNITS = {
  'NetworkManager.service': ['Network Manager', 'active', 'enabled', 'dbus'], 'wpa_supplicant.service': ['WPA supplicant', 'active', 'disabled', 'dbus'], 'dbus.service': ['D-Bus System Message Bus', 'active', 'static', 'notify'], 'gdm.service': ['GNOME Display Manager', 'active', 'enabled', 'simple'],
  'sshd.service': ['OpenSSH server daemon', 'active', 'enabled', 'notify'], 'systemd-logind.service': ['User Login Management', 'active', 'static', 'notify'], 'firewalld.service': ['firewalld - dynamic firewall daemon', 'active', 'enabled', 'dbus'], 'getty@tty1.service': ['Getty on tty1', 'active', 'enabled', 'idle'], 'user@1000.service': ['User Manager for UID 1000', 'active', 'static', 'notify'],
  'cups.service': ['CUPS Scheduler', 'active', 'enabled', 'notify'], 'bluetooth.service': ['Bluetooth service', 'active', 'enabled', 'dbus'], 'docker.service': ['Docker Application Container Engine', 'inactive', 'disabled', 'notify'], 'fwupd-refresh.service': ['Refresh fwupd metadata and update motd', 'failed', 'static', 'oneshot'],
  'backup.service': ['Nightly backup of /home', 'failed', 'enabled', 'simple'], 'man-db-cache-update.service': ['Rebuild the manual pages', 'inactive', 'static', 'oneshot'], 'ModemManager.service': ['Modem Manager', 'inactive', 'masked', 'dbus'],
};
const no = (why) => ({ code: 1, out: '', why });
// Answers as systemctl and ip do, and remembers. `heard`, when given, is a list that takes every command.
export const madeUp = ({ units = UNITS, heard = [] } = {}) => {
  const all = new Map(Object.entries(units).map(([u, [description, runs, starts, type = 'simple', id = u, remains = false, kind = {}]]) => [u, { description, runs, starts, type, id, remains, kind }]));
  const run = (words) => {
    heard.push(words); const [program, word] = words; const ok = (out) => ({ code: 0, out, why: null });
    if (program === 'ip') return ok(JSON.stringify([{ ifname: 'lo', addr_info: [{ local: '127.0.0.1', prefixlen: 8 }] }, { ifname: 'wlan0', max_mtu: 2304, addr_info: [{ local: '10.0.0.42', prefixlen: 24 }, { local: 'fe80::1234:5678:90ab:cdef', prefixlen: 64 }] }, { ifname: 'enp0s31f6', max_mtu: 9000, addr_info: [] }]));
    if (word === 'list-units') return ok([...all].map(([u, x]) => `${u} ${x.starts === 'masked' ? 'masked' : 'loaded'} ${x.runs} ${x.runs === 'active' ? 'running' : x.runs === 'failed' ? 'failed' : 'dead'} ${x.description}`).join('\n'));
    if (word === 'list-unit-files') return ok([...all].map(([u, x]) => `${u} ${x.starts} enabled`).concat('getty@.service enabled enabled').join('\n'));
    const shown = (x) => `Id=${x.id}\nType=${x.type}\nRemainAfterExit=${x.remains ? 'yes' : 'no'}\nActiveState=${x.runs}\nRefuseManualStart=no\nRefuseManualStop=no${Object.entries(x.kind).map(([k, v]) => `\n${k}=${v}`).join('')}`;
    const asked = words.slice(words.indexOf('--') + 1); if (word === 'show' && asked.length > 1) return ok(asked.map((u) => (all.has(u) ? shown(all.get(u)) : `Id=${u}\nActiveState=inactive`)).join('\n\n'));
    const unit = words.at(-1); const x = all.get(unit); if (!x) return no(`Unit ${unit} could not be found.`);
    if (word === 'show') return ok(shown(x));
    if (word === 'is-enabled') return { ...ok(x.starts), code: x.starts === 'enabled' ? 0 : 1 };
    if (word === 'start' || word === 'restart') x.runs = x.type === 'oneshot' && !x.remains ? 'inactive' : 'active'; else if (word === 'stop') x.runs = 'inactive'; else if (word === 'enable') x.starts = 'enabled'; else if (word === 'disable') x.starts = 'disabled'; else return no(`Unknown command verb ${word}.`);
    return ok('');
  };
  const GB = 1e9; const rooms = { '/': [105, 74], '/home': [878, 829], '/boot/efi': [0.535, 0.071] };
  return { run, room: (place) => { const r = rooms[place]; return r ? { total: r[0] * GB, used: r[1] * GB, free: (r[0] - r[1]) * GB } : null; } };
};
