# 24 — Sonde, a control centre: everything that configures a Linux machine, seen and set from one page

## Goal

`examples/sonde/` shows devices and binds drivers. The example product becomes what its first line promised: a person
opens one page and sees how their Linux machine is configured, changes a value knowing what will be written, and
takes it back. It stays the example Peer is developed with: a command, an API, a page and a kernel module in one
repository, with nothing to install.

## Today (read in the code)

`scan` reads devices, drivers, modules, temperatures, disks and networks under one root (`src/root.mjs`), so a made-up
tree tests everything. `control` plans, notes, writes and undoes one thing: bind and unbind. The page is one screen
with four tabs. Nothing reads kernel parameters, power, services or the system's identity.

## Design

### 1. One model: a setting

Everything a person can change is a setting, whatever its domain:

```
setting  { id: "power.governor", domain, group, name, help,
           kind: "choice" | "toggle" | "number" | "text", value, values: [..] | { min, max, step, unit },
           boot: <its value when Sonde first saw it, or null>, writable, why: <when it is not>,
           lasts: "until restart" | "kept", risk: null | "careful", source: <the file or the command it reads> }
```

One way to change any of them, the one bind and unbind already follow:

- `plan` reads and changes nothing. It answers what would be written (files and their text, or one command as a list of
  words), what the value was, what leans on it, or why it is refused.
- `apply` notes the action in `var/lib/sonde/actions.jsonl` first, writes, reads back, and says what is true now.
- `undo` writes back what was there. Bind and unbind become two kinds of action in the same journal.
- "Keep after restart" adds the line to a file Sonde owns and nothing else: `etc/sysctl.d/90-sonde.conf` for kernel
  parameters, `etc/tmpfiles.d/90-sonde.conf` (a `w` line) for a value under `/sys`. Where neither folder exists the
  choice is absent and the page says why. Keeping is an action too: noted, shown, undone.

A domain is one file that gives its facts, its settings and its refusals. Adding one touches nothing else.

### 2. The domains

| Domain | Reads | Sets |
|---|---|---|
| Overview | the machine, what to look at, live gauges | nothing |
| Devices and drivers | as today | bind, unbind |
| Kernel | version, command line, taint, modules and their parameters, every file of `/proc/sys` | a named set of parameters with their meaning (swappiness, dirty ratios, forwarding, congestion control, inotify watches, SysRq, restrictions…), any other writable one as text, writable module parameters |
| Power and heat | governors, energy preference, turbo, platform profile, battery and its thresholds, backlight, sleep mode, temperatures, fans | each of these where the kernel lets it be written |
| Storage | disks, partitions, mounts and how full, scheduler, read-ahead | scheduler, read-ahead. Never a mount, a format or a partition |
| Network | interfaces, state, speed, MTU, addresses, default route, name servers, radio switches | MTU, radio switches (Wi-Fi, Bluetooth) |
| Services | systemd units: state, whether they start with the machine, description | start, stop, restart, enable, disable |
| Identity and startup | host name, time zone, firmware, secure boot, maker and model, boot command line | nothing in this lot |
| History | every action, who did it (terminal or page), what it wrote | undo |

Files are read under the root. What only a command says (`systemctl`, `ip -j`) goes through one function given at the
start, a list of words and never a shell; tests give their own.

### 3. What it refuses, whatever is asked

- Everything it refuses today, unchanged: the exact form of a name, the very file once links are followed, devices the
  machine leans on.
- A value outside what the kernel lists or the range it states; a file that is not writable; a setting it does not know.
- A service the machine leans on: systemd's own, the bus, the one that holds the default route, the display manager,
  the remote shell while someone is logged in through it, the session's own. `--i-know <name>` goes on, as today.
- Switching off the radio that carries the default route; an MTU under 576, or 1280 when the interface has IPv6.
- Loading or removing a module, mounting, formatting, users and passwords, the firewall: never, in this lot.
- Any change from the page without its token, from another site, or when it cannot first note the action.

### 4. The command line

```
sonde settings [domain] [--json]            every setting, its value and what it may take
sonde get <setting>
sonde set <setting> <value> [--apply] [--keep]
sonde services [--json]
sonde service <start|stop|restart|enable|disable> <unit> [--apply]
```

The commands of today stay. Without `--apply`, nothing is written.

### 5. The page

A control centre, redrawn from nothing, with the rules of today (this machine only, nothing from elsewhere, read-only
without the token, no inline script or style):

- a rail with the domains and what each wants looked at; one search over devices, settings, services and parameters;
- the overview: what to look at first, in a person's words, then gauges that move;
- a domain: groups of rows, each with its name, one sentence, and the control its kind calls for; a mark where the value
  is no longer the one of startup, and whether it lasts;
- a change opens a sheet, "What Sonde will do": the file, the text, what leans on it, keeping it or not; then Apply,
  and a notice with Undo. Read-only, the sheet still shows the plan and says how to allow changes;
- history as a line of time.

It works at 360 px and at 1920 px, light and dark, with a keyboard alone and a screen reader. A refresh never moves
what a person reads. `sonde serve --demo` shows every domain on a made-up laptop.

`/api/state` keeps its parts and gains `domains` and `settings`; `/api/action` takes `{ verb: "set", setting, value,
keep }` and `{ verb: "service", unit, do }` beside bind, unbind and undo.

## Proof

- Each domain against a made-up tree: its facts, its settings, what it refuses.
- The one way to change: plan writes nothing, apply notes first and reads back, undo restores, keep writes one owned
  file and undo removes its line; a refusal for each rule of point 3.
- Services with a made-up `systemctl`: the words it is given, never a shell, the refusals.
- The page's server: the old tests, and the new actions with and without the token.
- The demo opened in a browser at 390 and 1440 px, light and dark, each domain looked at.
- `peer ci --file examples/sonde/.peer/project.yaml` still judges it; the kernel module still builds.

## Done when

On the demo and on one real Linux machine, a person changes the CPU governor from the page, sees what was written,
restarts nothing, and undoes it; `sonde scan` and the page say the same; and nothing was written that the journal
does not hold.

## Not proven

Until someone runs it as root on a real machine, every write was only seen on made-up trees.
