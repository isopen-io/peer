# The tool: all that a machine says of itself

One command line, and one module for programs, that read a whole machine and change it with care: its devices and drivers, kernel, power, storage, network, services, processes, memory and files. Linux, macOS, Windows, and small devices. Node 22 or later, and nothing to install.

```bash
node tools/sonde/bin/sonde.mjs scan          # this machine; "peer sonde scan" is the same
node tools/sonde/bin/sonde.mjs report        # everything it says, part by part
node tools/sonde/bin/sonde.mjs look memory   # one thing, and all it touches
```

Two things are built on it, and each has its own page and its own life: [the application](../../examples/sonde/) and [Sonde in Peer](../../docs/interfaces/sonde.md). [How the three evolve](../../docs/interfaces/sonde.md#three-parts-that-evolve-apart).

| | Read from | May be changed |
|---|---|---|
| Linux | the files of `/sys`, `/proc` and `/etc`, `systemctl` and `ip` | drivers, kernel, power, storage, network, services |
| macOS | its own programs: `system_profiler`, `sysctl`, `pmset`, `ifconfig`, `diskutil list`, `launchctl` and a few others | three limits of the kernel, sleep and energy, the MTU, Wi-Fi, the firewall |
| Windows | its management classes through Windows PowerShell, `powercfg`, `netsh` and `reg query` | the power plan, when the screen goes off and the machine sleeps, the MTU |

macOS gives no temperature to a program that is not its own: Sonde then says whether heat slows the processor. No serial number is shown or saved, and no value of the firmware is asked for: Windows puts serial numbers and Bluetooth addresses in the numbers it gives its devices, and Sonde shows a short mark in their place. On Windows, BitLocker is only told to an administrator.

| Command | Does |
|---|---|
| `sonde scan` | what to look at, then the devices, temperatures, disks and networks. `--json` for a program |
| `sonde report` | all of it: each part with its facts and settings, then what runs, the memory, the volumes, the devices and the network. `--json` for a program |
| `sonde collect` | a script for a device where Sonde cannot run: [small devices](#small-devices) |
| `sonde drivers` | each driver: its module, what it holds, what it could take |
| `sonde settings [domain]` | every setting: its value, what it may take, whether it lasts |
| `sonde get <setting>` | one of them |
| `sonde set <setting> <value>` | says what it would write; `--apply` does it, `--keep` keeps it after a restart |
| `sonde services` | the services of the machine: what runs, what starts with it |
| `sonde service <do> <unit>` | on Linux: `start`, `stop`, `restart`, `enable` or `disable`: what it would run; `--apply` does it |
| `sonde bind <bus> <device> [driver]` | on Linux: says what it would write; `--apply` does it |
| `sonde unbind <bus> <device>` | the same, the other way |
| `sonde undo [action]` | the last action backwards, or the one named; `--apply` does it |
| `sonde keep [action]` | answers yes to "Keep it?" from any terminal: the change that waits stays |
| `sonde actions` | what was done here |
| `sonde look [object]` | one object and those next to it, such as `memory`, `process:1` or `path:/usr` |
| `sonde watch [object] [--seconds 30]` | what comes and goes meanwhile: devices plugged in, programs, connections, ports, files open. Of the whole machine, or of a name, `process:1` or `port:3000` with what it starts |

`<bus>` is `pci`, `usb`, `virtio` or `platform`. Reading needs no right; writing needs root, or an administrator on Windows. Names come from `pci.ids` and `usb.ids` (package `hwdata`) when they are installed, and from the numbers otherwise.


![In a terminal: sonde scan lists the devices and their drivers, then sonde set says what it would write, and changes nothing](../../examples/sonde/docs/images/terminal.png)

## Small devices

A router, a board or a camera often runs a Linux too small for Node. It only needs a shell and the usual small programs, those of BusyBox included:

```bash
sonde collect | ssh root@board sh > board.tar
mkdir board && tar -xf board.tar -C board
sonde report --root board
```

The script reads and copies, installs nothing, and takes its temporary folder away. It never copies passwords, the words a program was started with, serial numbers or hardware addresses. Unpack the copy in an empty folder of its own, and only read it: its links are those of the device.

What such a device has and a computer mostly has not is shown where it is found, and nowhere else: the board and its chip (device tree, `soc`), what is wired to it (I²C, SPI, 1-Wire, SDIO, GPIO, PWM, sensors, lights, watchdog, other processors), its flash memory (MTD), and its services by script when there is no systemd.

## The atlas: from object to object

In the atlas, everything the system is made of is an object: a process, an application, a folder, a file, a part of the memory, a device, a connection. One does not go from menu to menu. One follows what really ties them: a disk holds a folder, a process has a file of it open, that process talks to a machine through an interface, which is a device on the board.

- **At its size.** An object is drawn by what it holds, each part as big as it is: the memory by use, a folder by the room it takes, a program by what it keeps in memory. A press goes in.
- **With its doors.** Below are the objects it touches, whatever their kind: the processes that have a file open, the devices a process uses, the volume a folder lives on.
- **With the way back.** In a page, the way walked stays at the top. When it is longer than the window, it folds: `…` at its start opens the parents, `…` at its end the children, and passing over either lists them. The search takes a name, the number of a process or a path.

On Linux it reads the files of `/proc` and `/sys` and runs no program; on macOS it reads `ps`, `top`, `lsof`, `ioreg`, `vm_stat`, `footprint` and a few others; on Windows, its management classes. It needs no right. It names your files, your programs and your connections: a page shows it only behind a key. Some things are never read nor shown: what a file holds, the words a program was started with, serial numbers and hardware addresses: a name made from one, such as that of some network cards, shows a short mark in its place. Some folders are not counted until you open them: those of other people, other volumes and, on Linux, what the kernel makes up (`/proc`, `/sys`, `/dev`); on macOS, those it guards (Documents, Photos, the data of other applications), and it may then ask you.

What it does not know, it says: the files and the memory of another user's processes are told only to an administrator, and the size of a folder is marked as unfinished while it is counted. On Linux, a connection whose process is not told is still counted; the room of a volume on another machine is not asked for, because that machine may never answer. macOS gives no temperature. Windows does not say which files a program has open, nor what hangs from what among its devices.

## How a change goes

1. Without `--apply`, Sonde only says what it would write or run, what the value was, what leans on it, and whether it can be undone.
2. With it, the action is noted in `/var/lib/sonde/actions.jsonl` (`/Library/Application Support/Sonde` on macOS, `C:\Program Files\Sonde` on Windows, where only an administrator writes), then done, then read back: what the machine really took is what Sonde says.
3. A change of the network, a radio or a service asks "Keep it?". Without an answer in 60 seconds, what was there comes back: if the change cut your way in, you get it back. The 60 seconds belong to a small process of its own, started with the change: it outlives the page's server, the terminal and the SSH session (on Windows, where a session ends all it started, the system itself starts it), and a clock that is set wrong does not change them. That process signs the action in the actions file before anything is written, and without its signature nothing is. It remembers what it holds: if the actions file goes away, it still puts the value back at its time. One change waits at a time, even when two are asked at the same moment: the first one noted waits, the other is refused. `sonde keep` answers yes from any terminal, and every command first settles what nobody answered in time. A terminal that is closed, or a server that is ended, puts back at once what it asked itself and nothing else, another server's page included: a change asked elsewhere goes on to its own 60 seconds, and a terminal that asks stops asking within a second once the answer was given elsewhere. After a restart of the machine such a change no longer waits: nothing is written back, and Sonde says so. "What was there is back" is only said when it is; otherwise Sonde says what is there and why. A line of the actions file that says it waits, for something Sonde never holds, is never carried out.
4. `sonde undo` is a new plan that every rule judges again. It is refused when the value is no longer the one Sonde wrote: someone changed it since. The old value comes back as it was, even one Sonde itself would not choose. When the value is already back by another way, undo still takes away the line `--keep` wrote, and says so.
5. When a service takes longer than 20 seconds to stop or start, Sonde says it did not see how it ended. The change still waits for its answer and can still be undone.

On macOS and Windows, a change is one program of the system, and the plan shows its words. Before each plan, Sonde asks the machine again for all that the change is judged on; and when that program fails or does not end, what the machine says then decides whether something changed. Most of these values are kept by the system itself, and Sonde says which; the others last until a restart, and it writes no file to keep them.

On Linux, a value lasts until the machine restarts, unless `--keep` writes it in a file that is Sonde's alone: `/etc/sysctl.d/90-sonde.conf` for the kernel's parameters, `/etc/tmpfiles.d/90-sonde.conf` for the rest. When another file has the last word, Sonde names it and does not say "kept". When a service that runs sets the value itself (NetworkManager, power-profiles-daemon, TLP, tuned), it cannot be kept here.

## What it refuses

It writes only the settings it lists, with the values the kernel lists or the range it states. It never writes IPv4 or IPv6 forwarding, which it only shows (the kernel does not give back all that changing them takes away), a fan, a trip point, `sys/power/state`, a mount or a partition, never loads a module, and never shows a file that only root may read. It refuses:

- switching off the radio that leads to the network. The MTU of that interface needs `--i-know <interface>`;
- a value that protects less than the one now (SysRq, `dmesg_restrict`, `kptr_restrict`, `perf_event_paranoid`), without `--i-know <setting>`. It is never kept after a restart;
- a limit of open files too close to what is open now;
- any unit that is not a service systemd has just listed, systemd's own services, consoles, sessions, firewalls, and what disks stand on (LVM, iSCSI, ZFS, multipath, RAID). The bus, the network, a VPN, the screen people sign in on, and the remote shell while someone is signed in through it need `--i-know <unit>`;
- to keep a value in a file that is a link, or that is not its own;
- to read or write outside the tree of `--root`, whatever its links say.

Unbinding the wrong device takes away your disk, your network or your screen. Sonde also refuses:

- a name that has not the exact form of its bus, a device that is not there, a driver that is not there, or a file that is not exactly `sys/bus/<bus>/drivers/<driver>/{bind,unbind}` once links are followed;
- any device that holds a mounted disk, swap or a btrfs volume (through LVM, LUKS and RAID too), the default route, a keyboard, or the display the machine started on, and every bridge and hub on the way to it (for a Bluetooth keyboard, every Bluetooth adapter). `--i-know <device>` goes on if you repeat its name;
- any storage at all, when it cannot tell which disk holds the system, or a mount or a swap that is in use (ZFS, bcachefs…);
- to write when it cannot first note the action in `/var/lib/sonde/actions.jsonl`. Only the way back of a change nobody answered goes on without it: that change was already noted.

It does not know everything: a disk in use without being mounted (a virtual machine, a ZFS pool with nothing mounted), or a VPN's own needs are yours to know. It never loads a module: it says the `modprobe` to type.

## For a program

```js
import { here, deskOf } from './tools/sonde/index.mjs';

const { system, m, run } = here('/');                 // this machine, or the copy in a folder
const desk = deskOf(m, { system, run });              // its state, what a change would do, the change
await desk.warm(); desk.state([]);                    // the list names what this caller may change
const look = system.atlas({ m, run }); await look('processes');
```

`index.mjs` is all that the application and Peer use: what it gives stays, or changes for both in the same commit. The rest of `src/` may move at any time.

## Develop it

```bash
npm test                                     # made-up machines, and what real ones answered; nothing here is written to
node test/machines/prove.mjs                 # this machine: what Sonde says, next to what other programs say
sudo node test/machines/prove.mjs --change   # and a harmless value changed, seen by another program, and taken back
```

The last one also changes the MTU of the way to the network, stops Sonde at once, and waits for what was there to come back by itself. The three of them run on Linux, macOS and Windows at each change of Sonde.

`src/desk.mjs` answers for one machine, whoever asks. `src/board.mjs` says what small devices have, `src/collect.sh` is the script for them, `src/report.mjs` puts everything together.

`src/systems.mjs` says which system a machine runs and holds its words. On Linux, `src/root.mjs` reads the machine under one root, `src/scan.mjs` says what is there, `src/critical.mjs` what must stay, `src/control.mjs` how a device is bound. `src/domains/` holds one file for each part of the machine: its facts, its settings and what it refuses; adding a file there adds a domain. `src/linux/atlas/`, `src/mac/atlas/` and `src/windows/atlas/` answer the same questions, with the objects of `src/atlas/`. `src/mac/` and `src/windows/` hold the same for theirs: `asks.mjs` every question and how its answer reads, `scan.mjs`, `system.mjs` and `domains/`. `src/asked.mjs` keeps the answers of programs that take seconds: the page gets the last one at once, and the next is asked beside. `src/settings.mjs` is the one way to plan, apply and undo, `src/keep.mjs` what lasts, `src/run.mjs` the only place that runs a command, `src/hold.mjs` how the 60 seconds are counted and `src/minute.mjs` the process that counts them.

`test/machines/` holds what a real Mac and a real Windows answered, with their names changed, and two laptops written by hand in the same forms, for what those machines have not: a battery, Wi-Fi, things plugged in. `record.mjs` makes such a file on any Mac or Windows machine: read it before you share it.

Seen on real machines on 28 December 2026: virtual machines of GitHub with macOS 15 on Intel, macOS 26 on Apple silicon, Windows Server 2025 and Ubuntu. Not proven yet: a laptop of any system (its battery, its Wi-Fi switch, its heat), Windows in another language than English, a service of a real systemd, a kept value after a real restart (a line for a device that appears late may come too early), and a real device bound or unbound. A system that ends every process of a session when it closes (`KillUserProcesses=yes` of systemd-logind, which few distributions set) would end the process that holds a change too: the next command of Sonde then settles it.
