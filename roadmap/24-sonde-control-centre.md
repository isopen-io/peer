# 24 — Sonde, a control centre: what configures a Linux machine, seen and set from one page

## Goal

`examples/sonde/` shows devices and binds drivers. The example product becomes what its first line promised: a person
opens one page and sees how their Linux machine is configured, changes a value knowing what will be written, and
takes it back. It stays the example Peer is developed with: a command, an API, a page and a kernel module in one
repository, with nothing to install.

## Today (read in the code)

`scan` reads devices, drivers, modules, temperatures, disks and networks under one root (`src/root.mjs`), so a made-up
tree tests everything. `control` plans, notes, writes and undoes one thing: bind and unbind. The page is one screen
with four tabs. Nothing reads kernel parameters, power, services or the system's identity.

## Four lots, in this order

| Lot | Gives |
|---|---|
| 24a the action model | settings, plan, apply, undo, the hold; Kernel's named set, Power, Storage, Network, Identity; `settings`, `get`, `set` |
| 24b keeping | a value that survives a restart, in two files Sonde owns |
| 24c services | systemd units through one command function |
| 24d the page | the control centre |

## Design

### 1. One way to change, three kinds of thing

- a **setting**: one value among those a domain lists;
- a **service**: `service.<unit>.runs` (until restart), `service.<unit>.starts` (kept), and `restart`, an act with no
  value and no way back;
- a **binding**, as today.

```
setting  { id: "power.governor", domain, group, name, help,
           kind: "choice" | "toggle" | "number" | "text", value, values: [..] | { min, max, step, unit },
           boot: <its value when Sonde first saw it, or null>, writable, why: <when it is not>,
           lasts: "until restart" | "kept", keepable, risk: null | "careful", holds: <whether it asks "Keep it?">,
           source: <the file or the command it reads> }
```

One way to change any of them, the one bind and unbind already follow:

- `plan` reads and changes nothing. It answers what would be written (files and their text, or one command as a list of
  words), what the value was, what leans on it, whether it can be undone, or why it is refused. A file is named as the
  machine names it (`/sys/…`); a root that is not `/` is said apart (`root`).
- `apply` notes the action in `var/lib/sonde/actions.jsonl` first, with what was there (`was`) and what it writes
  (`now`), then writes, reads back, and says what is true now.
- `undo` is a new plan: the journal names the setting and the value that was there. The exact value that was noted
  comes back, even outside the range Sonde offers; whether it can is tried when the change is planned, not promised.
  It is refused when the value now is not the one that action wrote: someone changed it since, and Sonde does not
  write last month's value over it. Undoing a change removes its kept line, once the undo itself is answered,
  and also when the value is already as it was.
- **The hold.** A change of the network, a radio or a service holds for 60 seconds: Sonde asks "Keep it?", and without
  an answer it writes back what was there, as a noted action. Whoever cut their own way to the machine gets it back.
  The 60 seconds belong to a small process of their own, started before the write and detached: it outlives the server,
  the terminal and the ssh session, and counts by the machine's uptime, not by a clock that can be set. It signs
  the action in the journal once it holds it: without that signature within a few seconds, nothing is written. It
  remembers what it holds, so a journal that goes away is a look that failed, not an answer: it still puts back at its
  time. It ends only when its own action is answered, undone or over. One change waits at a time: the order of the lines
  in the journal settles it, and whoever finds another one before its own writes nothing. Every command settles what is overdue before anything else, `sonde keep [action]` answers
  yes from a terminal, and after a restart a hold is over, with nothing written back, and Sonde says so. A terminal
  that is closed, or a server that is ended, puts back at once what it asked itself and nothing else: a change asked
  elsewhere goes on to its own time, and a terminal that asks stops asking once the answer was given elsewhere. Each
  server has a name of its own in the journal, so that it answers for its own page only. What is said at the end comes
  from what happened to that action. Only what Sonde itself would hold is held and settled, a name to repeat comes from
  the plan of now and not from the line, and the way back skips no refusal a person would be given.
- A setting that lowers a protection (`kptr_restrict`, `perf_event_paranoid`, `dmesg_restrict`, SysRq) asks for its
  name to be repeated, in that direction only, and is never kept. A command that did not answer in time ends as
  `unknown`: still held, still undoable.

Only a setting listed by a domain is written. A value that is a path or a command, a file that only triggers, and a
switch the kernel does not give back are never listed. A domain is one file under `src/domains/` that gives its
facts, its settings and its refusals; adding one touches nothing else.

### 2. The domains

| Domain | Reads | Sets |
|---|---|---|
| Overview | the machine, what to look at, live gauges | nothing |
| Devices and drivers | as today | bind, unbind |
| Kernel | version, command line, taint, modules and their parameters, every file of `/proc/sys` | a named set of parameters, each with its type and range: swappiness, dirty ratios, cache pressure, congestion control among those listed, queue discipline, inotify watches and instances, file handles, SysRq, `dmesg_restrict`, `kptr_restrict`, `perf_event_paranoid`. IPv4 and IPv6 forwarding are shown, never written: the kernel changes other settings with them and does not give them back. Every other file of `/proc/sys` and every module parameter is shown, never written |
| Power and heat | governors, energy preference, turbo, platform profile, battery and its thresholds, backlight, `mem_sleep`, temperatures, fans | governor, energy preference, turbo, platform profile, battery thresholds, backlight (never below 1), `mem_sleep`. Never a fan, a thermal zone's mode, policy or trip point, `sys/power/state` |
| Storage | disks, partitions, mounts and how full, scheduler, read-ahead | scheduler, read-ahead. Never a mount, a format or a partition |
| Network | interfaces, state, speed, MTU, addresses, default route, name servers, radio switches | MTU, radio switches (Wi-Fi, Bluetooth) |
| Services | systemd units: state, whether they start with the machine, description | start, stop, restart, enable, disable |
| Identity and startup | host name, time zone, firmware, secure boot, maker and model, boot command line | nothing |
| History | every action, who did it (terminal or page), what it wrote | undo |

Files are read under the root. A file only root reads (`stable_secret`, `tcp_fastopen_key`, and any file whose mode
gives nothing to others) is never shown.

**Commands.** What only a command says or does (`systemctl`, `ip -j`) goes through one function given at the start: a
list of words, never a shell. A command runs only when the root is `/` and this is not the demo; elsewhere the
function refuses, and the demo and the tests give a made-up one. Full path, emptied environment,
`--no-pager --no-ask-password`, `--` before a unit's name, 20 s at most.

**A unit** is one systemd has just listed, by its exact name, ending in `.service`. Never a target, mount, swap,
socket or timer, a new instance of a template, `systemd-*`, `modprobe@*`, `debug-shell`, `emergency`, `rescue`, a
getty, `user@*`, a firewall, what carries the network or a VPN without its name being repeated, or what holds storage
together (`blk-availability`, `iscsi*`, `zfs-*`, `lvm2-*`, `multipathd`, `mdmonitor`). `restart`, and starting a unit
that runs once and does not stay, cannot be undone: the plan says so.
Enable and disable note `is-enabled` first; undo is refused unless it was exactly `enabled` or `disabled`.

### 3. Keeping a value after restart

Only a setting whose domain says so can be kept, never one with `risk`, and only after it was applied and read back.
The value matches `^[A-Za-z0-9_.:+-]{1,64}$`, and each part of a path `^[A-Za-z0-9_.:-]+$`: nothing a person or a
device chose can add a line.

The line goes to a file Sonde owns and nothing else: `etc/sysctl.d/90-sonde.conf` for kernel parameters,
`etc/tmpfiles.d/90-sonde.conf` (a `w` line) for a value under `/sys`. The file is Sonde's if its first line says so,
otherwise it is refused; it is written beside itself and renamed, never through a link. Where neither folder exists
the choice is absent and the page says why.

Sonde then reads the system's other files in order and names any that sets the same key later; where a running
service sets the value itself (NetworkManager, power-profiles-daemon, TLP), keeping is absent and the page names it.
"Kept" is only said when it is true. Keeping is an action too: noted, shown, undone.

### 4. What it refuses, whatever is asked

- Everything it refuses today, unchanged: the exact form of a name, the very file once links are followed, devices the
  machine leans on.
- A setting no domain lists; a value outside what the kernel lists or the range the domain states; a file that is not
  writable.
- A service the machine leans on: systemd's own, the bus, the network manager in use and the VPN that carries the
  session (NetworkManager, systemd-networkd, iwd, wpa_supplicant, tailscaled, `wg-quick@*`), the display manager, the
  remote shell while someone is logged in through it, the session's own. `--i-know <name>` goes on, as today.
- Switching off the radio that carries the default route; an MTU under 576, or 1280 when the interface has IPv6. The
  MTU of the interface that carries the default route asks for `--i-know`.
- Loading or removing a module, mounting, formatting, users and passwords, the firewall: never.
- Any change from the page without its token, from another site, for a domain the token was not given, or when it
  cannot first note the action.

### 5. The command line

```
sonde settings [domain] [--json]            every setting, its value and what it may take
sonde get <setting>
sonde set <setting> <value> [--apply] [--keep] [--i-know <name>]
sonde services [--json]
sonde service <start|stop|restart|enable|disable> <unit> [--apply] [--i-know <name>]
sonde keep [action]                         answers yes to "Keep it?" from a terminal
sonde serve [--allow <domains>] [--allow-bind] [--state <file>]
```

The commands of today stay. Without `--apply`, nothing is written. `--allow kernel,power` says what the page's token
may change; `--allow-bind` stays and means devices only. `--state <file>` shows a state saved by `sonde scan --json`,
read-only: another machine, looked at from this one.

### 6. The API

`GET /api/state` keeps its parts and gains:

```
domains   [{ id, name, summary, attention: [{ text, setting }], may: <whether the token may change it>,
             groups: [{ id, name, facts: [ fact ], settings: [ <setting id> ] }] }]
fact      { id, name, value, unit, kind: "text" | "gauge" | "bar" | "state" | "list", max,
            state: null | "good" | "warn" | "bad", detail }
settings  { <id>: setting }
services  [{ unit, description, runs: "active" | "inactive" | "failed" | …, starts: "enabled" | "disabled" | "static" | …,
             leans: <why Sonde keeps it, or null>, may: [ "start" | "stop" | "restart" | "enable" | "disable" ] }]
held      null | { action, setting, until, by }    a change that waits for "Keep it?", and who holds it
```

`POST /api/action` takes, beside bind, unbind and undo: `{ verb: "set", setting, value, keep }`,
`{ verb: "service", unit, do }`, `{ verb: "keep", action }` (the answer to the hold) and `{ verb: "undo", action }`.
Every verb takes `apply` and `knows`; without `apply` it answers the plan. Started with a token, reading asks for it
too, except the page's own files.

### 7. The page

A control centre, redrawn from nothing, with the rules of today (this machine only, nothing from elsewhere, read-only
without the token, no inline script or style):

- a rail with the domains and what each wants looked at; one search over devices, settings, services and parameters;
- the overview: what to look at first, in a person's words, then gauges that move. It keeps the words `To look at`;
- a domain: groups of rows, each with its name, one sentence, and the control its kind calls for; a mark where the value
  is no longer the one of startup, and whether it lasts;
- a change opens a sheet, "What Sonde will do": the file, the text, what leans on it, keeping it or not, whether it can
  be undone; then Apply, and a notice with Undo, or the count-down of "Keep it?". Read-only, the sheet still shows the
  plan and says how to allow changes;
- history as a line of time.

It works at 360 px and at 1920 px, light and dark, with a keyboard alone and a screen reader. A refresh never moves
what a person reads. `sonde serve --demo` shows every domain on a made-up laptop.

A person adds the new files that decide a write (`src/domains/**`, `src/keep.mjs`, `src/run.mjs`, `src/settings.mjs`)
to the zone `control` of `.peer/project.yaml`: that is the zone Peer reviews twice.

## Proof

- Each domain against a made-up tree: its facts, its settings, what it refuses.
- The one way to change: plan writes nothing, apply notes first and reads back, undo is a new plan and is refused over
  a newer value, the hold writes back after 60 s of a clock the test owns; a refusal for each rule of point 4.
- Keeping: one owned file, a value that tries to add a line, a file that is a link, a file that is not Sonde's, a later
  file that wins, undo removes the line.
- Services with a made-up `systemctl`: the words it is given, never a shell, a unit that starts with `-`, each kind of
  unit refused, no command under another root.
- The page's server: the old tests, the new actions with and without the token, a token for one domain asked for
  another, reading with a token.
- The demo opened in a browser at 390 and 1440 px, light and dark, each domain looked at.
- `peer ci --file examples/sonde/.peer/project.yaml` still judges it; the kernel module still builds.

## Reviewed

Once written, Sonde was read by an independent reviewer who looked for what could cut a person off from their own
machine, or leave it changed without a trace: seventeen defects, proven on made-up trees and, for forwarding, on a
real kernel in a throwaway network namespace. None gave a write outside the lists or a command of the caller's
choosing. Each is closed with a test. What changed in this plan because of it: the hold's own process and its clock,
forwarding shown only, the exact old value on undo, the protections that ask for their name, the units refused,
`unknown`, `sonde keep`.

A second review read these corrections themselves and found ten more things. Seven were in the hold, the journal and the
undo: two changes that both waited, a journal that goes away during a hold, "what was there is back" said when it was
not, a made-up line carried out, a server ending another server's hold, a guard taken for running because it had a
number, and a kept line that undo left behind. Three were in the services, the radios and the lists: one look at
systemd that failed at second 60 ended the way back for good, an undo reached another radio once the kernel had
numbered them the other way, and the lists of units and of what the machine leans on were shorter than this plan
said. Each is closed with a test.

Known and left: where logind ends every process of a session (`KillUserProcesses=yes`), the hold's process ends with
it, and the next Sonde command settles the change. A write that fails while a value is put back is noted and not tried
again. The lists of units are never whole: a service they do not know stops without its name being asked, and is held
60 seconds like any other. A line kept after a restart still names a disk or an interface by the number the kernel
gave it. A made-up line of the actions file that looks in every way like one of Sonde's own, for a setting Sonde
holds, is carried out as `sonde undo` would: that file belongs to root.

## Done when

On the demo and on one real Linux machine, a person changes the CPU governor from the page, sees what was written,
restarts nothing, and undoes it; `sonde scan` and the page say the same; and nothing was written that the journal
does not hold.

## Tried for real

On 27 December 2026, as root on a Linux virtual machine (kernel 6.18, virtio devices, no systemd): `sonde scan`, every
domain and the page read the machine as it is, and the page showed no error. A kernel parameter was changed from the
terminal and from the page, kept after a restart in `/etc/sysctl.d/90-sonde.conf`, then undone: the value and the
file went back. Every driver there but one lets nobody unbind a device by hand, and Sonde said so; the one left
carries the network, and was refused. In a throwaway network namespace, on an interface made for it, a change of MTU
was left unanswered: with its terminal killed, then with the page's server killed, the value came back between 60 and
62 seconds later, written by the hold's own process, which then ended. A real terminal that was closed put its change
back at once; a typed `yes`, `sonde keep` from another terminal and a second change during a hold did what this plan
says.

It found one defect, corrected since: a terminal that closed put back the change another terminal had just made.

## Not proven

A service through a real systemd, a driver unbound and bound again for real, a radio, a backlight, a CPU governor:
the machine at hand had none of them to give, so they were seen on made-up trees only, and through a made-up
`systemctl`. A restart of the machine during a hold. A real ssh session that drops. A laptop.
