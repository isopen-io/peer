# Sonde

An application that shows how your machine is, and changes it with care: an icon in the bar of the system, a small widget, and a page with everything. Linux, macOS and Windows. Node 22 or later, and nothing to build.

```bash
node bin/sonde.mjs app               # the icon, its menu and the widget; the page is one press away
node bin/sonde.mjs serve             # the page alone, read-only
node bin/sonde.mjs serve --demo      # a made-up laptop, on Linux or macOS
node bin/sonde.mjs scan              # and every command of the tool
```

![The overview of the Linux virtual machine where this picture was taken: its processor, its memory, its load, its disk, and nothing to look at](docs/images/this-machine.png)

What it shows is what the machine says when it is asked, never a sample: only `--demo` shows a made-up machine, and the page then says so.

This folder holds the application: its icons, its widget and its page. What reads and changes the machine is [the tool](../../tools/sonde/): what it reads on each system, [how a change goes](../../tools/sonde/README.md#how-a-change-goes) and [what it refuses](../../tools/sonde/README.md#what-it-refuses) are told there. Peer has a page of its own for the machines of a fleet, on the same tool: [Sonde in Peer](../../docs/interfaces/sonde.md). It is also an example of a product [Peer](../../README.md) can develop, with a [`.peer/project.yaml`](.peer/project.yaml).

## The icon and the widget

| | Where | Made of |
|---|---|---|
| Linux | the bar of the desktop | Python with GTK 3, and Ayatana AppIndicator: packages `python3-gi`, `gir1.2-gtk-3.0`, `gir1.2-ayatanaappindicator3-0.1`. GNOME needs its AppIndicator extension, which Ubuntu has |
| macOS | the menu bar | `osascript`, which every Mac has |
| Windows | beside the clock | Windows PowerShell, which every Windows has |

The menu opens the page or Explore, shows and hides the widget, then says the gauges and what to look at first. The widget stays above the other windows and moves where you drag it. `sonde app --widget` shows it from the start; the other words are those of `sonde serve`, such as `--allow power` or `--demo`. "Quit", or Ctrl+C where it was started, ends all of it.

<img src="docs/images/widget.png" width="250" alt="The widget: memory, load, heat, disks and battery of the made-up laptop, each with its bar">

The icon is told a few gauges and is given no key: it can neither read nor change the machine. When it opens the page, the browser gets a word that serves once, for a minute: the key is never among the words of a program, where others of the machine could read it.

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

It is off until asked for with `sonde serve`, and the page then has a key, because it names your files, your programs and your connections. [What it reads, and what it never shows](../../tools/sonde/README.md#the-atlas-from-object-to-object).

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
npm test                                                             # the page, its server and the application
SONDE_SHOW=1 xvfb-run dbus-run-session node --test test/app.test.mjs # on Linux without a screen: the real icon too
```

`src/app.mjs` starts the server and the icon, and speaks with it by lines: one JSON object says what to show, one word asks (`open`, `explore`, `quit`). `app/linux.py`, `app/mac.js` and `app/windows.ps1` draw it. `src/serve.mjs` is the server, `web/` its page, and `src/tool.mjs` the only file that says where the tool is: with that line changed, this folder lives in a repository of its own.

Seen on 31 December 2026: on Linux, the icon in a bar, each entry of its menu, and the widget. On macOS and Windows, the tests of GitHub show the icon, feed it and end it: nobody has pressed its menu there yet. Not made yet: an installer, and starting with the session.
