# Sonde

See every device of a Linux machine and the driver that holds it, and bind or unbind one with care. In a terminal, or on a page of your own machine. Node 22 or later, and nothing to install.

It is also an example of a product [Peer](../../README.md) can develop: a command, an API, a dashboard and a kernel module in one repository, with a [`.peer/project.yaml`](.peer/project.yaml) that says how each part is checked, and where.

```bash
node bin/sonde.mjs serve --demo      # a made-up laptop, on Linux or macOS
node bin/sonde.mjs scan              # this machine
```

| Command | Does |
|---|---|
| `sonde scan` | what to look at, then the devices, temperatures, disks and networks. `--json` for a program |
| `sonde drivers` | each driver: its module, what it holds, what it could take |
| `sonde bind <bus> <device> [driver]` | says what it would write; `--apply` does it |
| `sonde unbind <bus> <device>` | the same, the other way |
| `sonde undo` | the last action backwards; `--apply` does it |
| `sonde actions` | what was done here |
| `sonde serve` | the dashboard, on `127.0.0.1:7333`. `--allow-bind` lets it bind and unbind |

`<bus>` is `pci`, `usb`, `virtio` or `platform`. Reading needs no right; writing needs root. Names come from `pci.ids` and `usb.ids` (package `hwdata`) when they are installed, and from the numbers otherwise.

## What it refuses

Unbinding the wrong device takes away your disk, your network or your screen. Sonde refuses:

- a name that has not the exact form of its bus, a device that is not there, a driver that is not there, or a file that is not exactly `sys/bus/<bus>/drivers/<driver>/{bind,unbind}` once links are followed;
- any device that holds a mounted disk, swap or a btrfs volume (through LVM, LUKS and RAID too), the default route, or the display the machine started on, and every bridge and hub on the way to it. `--i-know <device>` goes on if you repeat its name;
- any storage at all, when it cannot tell which disk holds the system, or a mount or a swap that is in use (ZFS, bcachefs…);
- to write when it cannot first note the action in `/var/lib/sonde/actions.jsonl`.

It does not know everything: the only keyboard, a disk in use without being mounted (a virtual machine, a ZFS pool with nothing mounted), or a VPN's own needs are yours to know. It never loads a module: it says the `modprobe` to type.

## The dashboard

It listens on `127.0.0.1` only, loads nothing from elsewhere, and only reads. With `--allow-bind` it prints an address that holds a token: whoever has the address may bind and unbind. From another machine, use a tunnel: `ssh -L 7333:127.0.0.1:7333 machine`.

`GET /api/state` gives everything; `/api/devices`, `/api/drivers`, `/api/modules`, `/api/temperatures`, `/api/disks`, `/api/networks`, `/api/findings`, `/api/machine` and `/api/actions` give one part.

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
npm test             # made-up machines in temporary folders; no real device is ever written to
```

`src/root.mjs` reads the machine under one root, `src/scan.mjs` says what is there, `src/critical.mjs` what must stay, `src/control.mjs` what may be written.

Not proven yet: no real device has been bound or unbound with it, and the module has not been compiled by its authors. Reading was tried on one virtual machine.
