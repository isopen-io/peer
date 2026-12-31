# Sonde

See how the machine you are on is configured: its devices and drivers, its system, power, storage, network and services. Change a value knowing what will be done, and take it back. In a terminal, or on a page of your own machine. It reads Linux, macOS and Windows. Node 22 or later, and nothing to install.

There are two ways to use it:

- **In Peer**, for the machine Peer runs on and for every machine of its fleet: [Sonde in Peer](#in-peer-one-machine-or-a-fleet).
- **Alone**, on one machine, with the commands below. Nothing else of Peer is needed.

It is also an example of a product [Peer](../../README.md) can develop: a command, an API, a dashboard and a kernel module in one repository, with a [`.peer/project.yaml`](.peer/project.yaml) that says how each part is checked, and where.

```bash
node bin/sonde.mjs scan              # this machine
node bin/sonde.mjs serve             # the same on a page, read-only
node bin/sonde.mjs serve --demo      # a made-up laptop, on Linux or macOS
```

![The overview of the Linux virtual machine where this picture was taken: its processor, its memory, its load, its disk, and nothing to look at](docs/images/this-machine.png)

What it shows is what the machine says when it is asked, never a sample: only `--demo` shows a made-up machine, and the page then says so.

| | Read from | May be changed |
|---|---|---|
| Linux | the files of `/sys`, `/proc` and `/etc`, `systemctl` and `ip` | drivers, kernel, power, storage, network, services |
| macOS | its own programs: `system_profiler`, `sysctl`, `pmset`, `ifconfig`, `diskutil list`, `launchctl` and a few others | three limits of the kernel, sleep and energy, the MTU, Wi-Fi, the firewall |
| Windows | its management classes through Windows PowerShell, `powercfg`, `netsh` and `reg query` | the power plan, when the screen goes off and the machine sleeps, the MTU |

macOS gives no temperature to a program that is not its own: Sonde then says whether heat slows the processor. No serial number is shown or saved, and no value of the firmware is asked for: Windows puts serial numbers and Bluetooth addresses in the numbers it gives its devices, and Sonde shows a short mark in their place. On Windows, BitLocker is only told to an administrator.

| Command | Does |
|---|---|
| `sonde scan` | what to look at, then the devices, temperatures, disks and networks. `--json` for a program |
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
| `sonde look [object]` | on Linux and macOS: one object and those next to it, such as `memory`, `process:1` or `path:/usr` |
| `sonde serve` | the dashboard, on `127.0.0.1:7333`. `--allow kernel,power` says what it may change |

`<bus>` is `pci`, `usb`, `virtio` or `platform`. Reading needs no right; writing needs root, or an administrator on Windows. Names come from `pci.ids` and `usb.ids` (package `hwdata`) when they are installed, and from the numbers otherwise.

![In a terminal: sonde scan lists the devices and their drivers, then sonde set says what it would write, and changes nothing](docs/images/terminal.png)

## In Peer: one machine or a fleet

Peer's page has a **Sonde** on each machine it knows. It is this same dashboard, inside the page, read and steered through Peer: its key, its rights, its codes, its links. Nothing more is to be installed or started.

1. **[Install Peer](../../README.md#install)** on the machine and choose `companion`: it shows the machine and keeps the page. Already installed? `peer config set dashboard.machine true`.
2. **Open the page**: `peer dashboard` prints its address. With a single machine, go to **Instance** and press **Sonde** at its head. With a fleet, press **Sonde** on the card of a machine, in **Fleet** or **Administration**.
3. **For other machines**, on each of them: `peer link invite <hub> --may read,talk,control,machine,terminal --projects all`, then `peer link add` on the hub. A list then goes from the Sonde of one to the next, on the same part.
4. **To change something**, name the parts on the machine itself: `peer config set dashboard.write true`, then `peer config set dashboard.change '[power, network]'`. By default Sonde only looks.
5. **For what only an administrator may change**, `peer config set dashboard.terminal true`: a button opens a terminal of that machine with the command typed. You press Enter, and `sudo` asks for the password there.

| | Alone | In Peer |
|---|---|---|
| Machines | the one it runs on | that one, and those it follows |
| What may change | `--allow power,network` | `dashboard.change: [power, network]` |
| Who | whoever has the address | the owner, and each person or hub by its rights, with a code for each change |
| Explore, on Linux and macOS | `--explore` | with `dashboard.machine` |
| Administrator | start it with `sudo` | a terminal with the command typed |

`peer dashboard --demo` shows it on an invented fleet. [Sonde in Peer](../../docs/sonde.md) says the rights, the links and what leaves a machine.

## See it at work

| | |
|---|---|
| ![The overview of the made-up laptop: thirteen things to look at, three of them now, and the gauges](docs/images/laptop.png) | ![Power and heat: each setting with the control it calls for, the file it writes and how long it lasts](docs/images/power.png) |
| **What to look at first**, then the gauges that move | **A part of the machine**: its facts and its settings |
| ![The sheet before a change: from balanced to performance, the file it writes, whether it is kept and that it can be undone](docs/images/change.png) | ![Services: two failed, eleven running, with what starts with the machine](docs/images/services.png) |
| **Before any change**: what will be written, where, and the way back | **The services**, those that failed first |
| ![Devices and drivers of the virtual machine, with those it leans on](docs/images/devices.png) | ![Network: the way out, the name servers, the switches of Wi-Fi and Bluetooth](docs/images/network.png) |
| **The devices of the machine**, and those it leans on | **The network**: the way out, the radios, each interface |

<img src="docs/images/phone.png" width="260" alt="The same page on a phone, in the dark">

The first picture, the terminal, the devices and those of Explore are of a real Linux virtual machine; the others are the made-up laptop of `--demo`, because a virtual machine has no battery, no Wi-Fi and no heat. `node docs/images/make.mjs`, at the root of the repository, takes them all again.

## Explore a machine

`sonde serve --explore` opens a map where everything the system is made of is an object: a process, an application, a folder, a file, a part of the memory, a device, a connection. One does not go from menu to menu. One follows what really ties them: a disk holds a folder, a process has a file of it open, that process talks to a machine through an interface, which is a device on the board.

- **At its size.** An object is drawn by what it holds, each part as big as it is: the memory by use, a folder by the room it takes, a program by what it keeps in memory. A press goes in.
- **With its doors.** Below are the objects it touches, whatever their kind: the processes that have a file open, the devices a process uses, the volume a folder lives on.
- **With the way back.** The way walked stays at the top. When it is longer than the window, it folds: `…` at its start opens the parents, `…` at its end the children, and passing over either lists them. The search takes a name, the number of a process or a path.

![Explore, on the folder /usr of the virtual machine: each folder at its size, what is known of it, and the programs that run from there](docs/images/explore.png)

![Explore, on the process that shows this page: its memory by use, then its program, its folder and its files, each a press away](docs/images/explore-process.png)

On Linux it reads the files of `/proc` and `/sys` and runs no program; on macOS it reads `ps`, `top`, `lsof`, `ioreg`, `vm_stat`, `footprint` and a few others. It needs no right on either. It is off until asked for, and the page then has a key, because it names your files, your programs and your connections. Some things are never read nor shown: what a file holds, the words a program was started with, serial numbers and hardware addresses: a name made from one, such as that of some network cards, shows a short mark in its place. Some folders are not counted until you open them: those of other people, other volumes and, on Linux, what the kernel makes up (`/proc`, `/sys`, `/dev`); on macOS, those it guards (Documents, Photos, the data of other applications), and it may then ask you.

What it does not know, it says: the files and the memory of another user's processes are told only to an administrator, and the size of a folder is marked as unfinished while it is counted. On Linux, a connection whose process is not told is still counted; the room of a volume on another machine is not asked for, because that machine may never answer. macOS gives no temperature. Windows cannot be explored yet.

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

## The dashboard

It listens on `127.0.0.1` only, loads nothing from elsewhere, and only reads. With `--allow` and one or more of `devices`, `kernel`, `power`, `storage`, `network` and `services`, it prints an address that holds a token: whoever has the address may change those, and nobody reads without it. `--allow-bind` is `--allow devices`. `--state <file>` shows what `sonde scan --json` saved, on this machine or another. From another machine, use a tunnel: `ssh -L 7333:127.0.0.1:7333 machine`.

The overview says what to look at first, then shows the gauges that move. Each part of the machine has its place: its facts, its settings with the control each calls for, and a mark on what is no longer as it was at startup. `Ctrl+K` (or `Cmd+K`) searches devices, settings, services and every parameter of the kernel.

Nothing is written at the press of a control. A sheet first says what Sonde will do: the file and the text, or the command, what leans on it, whether it lasts and whether it can be undone. Only then is there an Apply, and after it a notice with Undo. A change that waits for its answer stays on the screen with its count-down, wherever you go in the page and after it is loaded again. Read-only, the same sheet says what the page knows of the change, the address to start it with, and the command that shows the whole plan. History keeps every change, with who made it and the way back.

`web/` is made of plain modules, with no framework and no build step. What it computes (`words.js`, `watch.js`, `find.js`, `plan.js`, `territory.js`) touches no page, so its tests need no browser.

`GET /api/state` gives everything; `/api/devices`, `/api/drivers`, `/api/modules`, `/api/temperatures`, `/api/disks`, `/api/networks`, `/api/findings`, `/api/machine`, `/api/actions`, `/api/domains`, `/api/settings`, `/api/services` and `/api/held` (the change that waits for "Keep it?", until when and who asked) give one part.

`GET /api/object?key=memory` gives one object of the map with its parts and its doors, only with `--explore` and its token.

`POST /api/action` takes `bind`, `unbind`, `set` (`setting`, `value`, `keep`), `service` (`unit`, `do`), `keep` (`action`: yes to "Keep it?") and `undo` (`action`, or the last one), each with `apply` and `knows`. Without `apply`, it answers the plan. A plan names each file as the machine does, and its `root` when that is not `/`. A service whose end was not seen answers `state: "unknown"`.

## Try it for real, without risk

`module/` holds a device made of nothing and its driver. With your kernel's headers:

```bash
make -C /lib/modules/$(uname -r)/build M=$PWD/module modules
sudo insmod module/sonde_dummy.ko
sudo node bin/sonde.mjs unbind platform sonde-dummy --apply
sudo node bin/sonde.mjs undo --apply
sudo rmmod sonde_dummy
```

## Develop it

```bash
npm test                                     # made-up machines, and what real ones answered; nothing here is written to
node test/machines/prove.mjs                 # this machine: what Sonde says, next to what other programs say
sudo node test/machines/prove.mjs --change   # and a harmless value changed, seen by another program, and taken back
```

The last one also changes the MTU of the way to the network, stops Sonde at once, and waits for what was there to come back by itself. The three of them run on Linux, macOS and Windows at each change of Sonde.

`src/desk.mjs` answers for one machine, whoever asks: `src/serve.mjs` for this page, and Peer for its own. `web/wire.js` is how the page reaches it, and the only file Peer replaces.

`src/systems.mjs` says which system a machine runs and holds its words. On Linux, `src/root.mjs` reads the machine under one root, `src/scan.mjs` says what is there, `src/critical.mjs` what must stay, `src/control.mjs` how a device is bound. `src/domains/` holds one file for each part of the machine: its facts, its settings and what it refuses; adding a file there adds a domain. `src/linux/atlas/` and `src/mac/atlas/` answer the same questions for Explore, with the objects of `src/atlas/`. `src/mac/` and `src/windows/` hold the same for theirs: `asks.mjs` every question and how its answer reads, `scan.mjs`, `system.mjs` and `domains/`. `src/asked.mjs` keeps the answers of programs that take seconds: the page gets the last one at once, and the next is asked beside. `src/settings.mjs` is the one way to plan, apply and undo, `src/keep.mjs` what lasts, `src/run.mjs` the only place that runs a command, `src/hold.mjs` how the 60 seconds are counted and `src/minute.mjs` the process that counts them.

`test/machines/` holds what a real Mac and a real Windows answered, with their names changed, and two laptops written by hand in the same forms, for what those machines have not: a battery, Wi-Fi, things plugged in. `record.mjs` makes such a file on any Mac or Windows machine: read it before you share it.

Seen on real machines on 28 December 2026: virtual machines of GitHub with macOS 15 on Intel, macOS 26 on Apple silicon, Windows Server 2025 and Ubuntu. Not proven yet: a laptop of any system (its battery, its Wi-Fi switch, its heat), Windows in another language than English, a service of a real systemd, a kept value after a real restart (a line for a device that appears late may come too early), and a real device bound or unbound. A system that ends every process of a session when it closes (`KillUserProcesses=yes` of systemd-logind, which few distributions set) would end the process that holds a change too: the next command of Sonde then settles it.
