# Sonde in Peer

Sonde is the view of a **machine**: what it is made of, how it is set, what needs a look, and the changes you may make to it. The fleet is the view of the **work** that Peer does on it. In the console, each instance has both, side by side: Sonde opens inside the page, under the name of the instance.

![Sonde of a machine of the fleet, inside the page of Peer: the machine and its three views, the parts, what to look at first and the gauges](../images/sonde.png)

| You want to | Go to |
|---|---|
| know what Peer does, answer it, pause it | Fleet, then the instance |
| know how the machine is: memory, heat, disks, network, services, processes, files | **Sonde**, on the card of the instance, at its head, or in Administration |
| type a command on it | **Terminal**, beside it, or from Sonde |

`peer dashboard --demo` shows all of it on invented machines.

## Open it

Everything is closed until the owner of a machine opens it, on that machine:

```bash
peer config set dashboard.machine true                    # show the machine in Sonde
peer config set dashboard.write true                      # the page may change something
peer config set dashboard.change '[power, network]'       # what Sonde may change; none by default
peer config set dashboard.terminal true                   # a terminal in the page
```

It applies at once, without a restart. `peer setup companion` has already done the first two.

### One machine

You are its owner, and there is no fleet to set up:

1. `peer dashboard` prints the address of the page. A companion that runs also keeps it at `dashboard.port`.
2. Open it, go to **Instance**, and press **Sonde** at its head.
3. The parts are on the left, or in a row at the top on a phone. **Work** goes back to what Peer does, **Terminal** opens one on this machine.

### A fleet

One machine is the hub, whose page you open; the others are followed by a [link](links.md). On each machine to follow:

```bash
peer config set dashboard.machine true
peer link invite <hub> --may read,talk,control,machine,terminal --projects all
```

Leave out what the hub must not do: `read,machine` is enough to look. `machine` and `terminal` need `--projects all`, because a machine does not stop at a repository. Then, on the hub, `peer link add`, and paste the invitation.

Each card of the fleet that shows its machine now has **Sonde** and **Terminal**. In Sonde, the list at the top right goes from one machine to the next, and stays on the same part: compare the network of two machines without going back.

**Administration** has the same two ways for this instance and for each one it follows. Where one is closed, it says what opens it: a setting on that machine, or an invitation that gives the right.

### An address for each thing

`#/fleet/<instance>/sonde/<part>` is one part of one machine, and `#/fleet/<instance>/sonde/explore/<object>` one object of its map. Back, forward, a reload and a copied link lead to the same place; whoever opens the link still needs their own address and their rights. The older `/sonde/?node=<instance>` leads there too.

A link made before cannot gain a right: remove it and invite the hub again.

### Other people

`remote.people.<name>.may` gives a [person](console-people.md) `machine` and `terminal` as it gives `read`. `control` and `machine` together let them change what `dashboard.change` names. Their page asks for a code for each change and each terminal.

## Look

- **Overview**: what to look at first, then the gauges.
- **Explore**: the processes, the memory, the files, the devices and the network, as a map one goes into, from a process to the file it has open, then to the disk that holds it. In a folder, a button opens a terminal there. On Windows, which files a program has open is not told.
- **Devices, kernel, power, storage, network, services, identity**: the facts of each part and its settings.
- **History**: each change, who made it, and the way back.

The first look at a machine takes a second or two; the next ones are immediate.

## Change

1. Press a control. Sonde says what it will write or run, what leans on it, and whether it can be undone. Nothing is written yet.
2. **Apply**. Peer asks for a code where it does for any change: through a tunnel, and of every person.
3. For the network, a radio or a service, Sonde asks **Keep it?** for 60 seconds. Without an answer, what was there comes back, even when the change has cut your way to the machine. Whoever asked for the change answers without another code.

Sonde runs as the user who runs Peer. Most settings belong to the administrator: Sonde then says so, and **Do it in a terminal** opens one with the command already typed. Read it, press Enter, and `sudo` asks for the password, on that machine, in that terminal: Peer neither sees nor keeps a password.

What [Sonde refuses](../../tools/sonde/README.md#what-it-refuses), it refuses here too.

## The terminal

It is a real one, on that machine, as the user who runs Peer. It has the rights of that user, outside the sandbox: give `terminal` as you would give an account. **As administrator** starts `sudo`, which asks for the password.

- Eight at the same time on one machine. One that nobody looks at is closed after 15 minutes.
- It belongs to who opened it. One opened on the machine cannot be driven through a tunnel.
- The journal says who opened one and when, never what was typed.
- Setting `dashboard.terminal` to `false` ends them all.

## What leaves the machine

To whoever may see it, and to nobody while no page looks: what Sonde shows. That is the devices, the settings and the services and, in Explore, the names of files, programs and connections. Never what a file holds, the words a program was started with, a serial number or a hardware address. What looks like a secret is hidden, as everywhere in the console.

## Three parts that evolve apart

| Part | Where | What it is | Who changes it |
|---|---|---|---|
| **The tool** | [`tools/sonde/`](../../tools/sonde/) | the command line and the module that read a machine whole, and change it: Linux, macOS, Windows, small devices. No page | everything about a system goes here, once: both others have it at once |
| **The application** | [`examples/sonde/`](../../examples/sonde/) | Sonde alone on one machine: an icon in the bar of the system, a widget, a page of its own. It uses the tool, and nothing of Peer | it may take its own look, its own places and its own repository. Nothing here waits for it |
| **Sonde in Peer** | `templates/dashboard/sonde/` for the page, `src/interfaces/machine/` for the server | the machines of a fleet, with the people, the rights, the codes and the terminals of Peer. It uses the tool, and nothing of the application | it evolves with Peer's page, and is a part of it |

```mermaid
flowchart TD
  T[tools/sonde: reads and changes a machine] --> A[examples/sonde: icon, widget, own page]
  T --> P[Peer: page, fleet, rights, terminals]
```

- **The two pages were one, and are now two.** They began with the same files on 31 December 2026. An idea of one is taken to the other by hand when it is worth it, never by a link: neither imports the other, and a test checks that Peer serves nothing from `examples/`.
- **The contract is `tools/sonde/index.mjs`.** What it gives, and the form of a state, of a plan and of an object of the atlas, is what both pages draw. A new fact, setting or object appears in both without touching them. A change of form goes with both pages, in the same commit.
- **Next for the tool**: more of what small devices have, seen on real ones; the files that a program has open on Windows.
- **Next for the application**: an installer, starting with the session, notices from the widget.
- **Next in Peer**: the search of the page finding what Sonde shows, and what to look at on every machine of a fleet at once.

`peer sonde <command>` is the tool, on the machine where it is typed: `peer sonde scan`, `peer sonde report --json`, `peer sonde watch` for [what comes and goes](../work/observe.md#hot-while-it-works).
