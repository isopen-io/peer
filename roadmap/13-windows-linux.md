# 13 — Windows and Linux: the same engine, the same proofs

## Goal

Peer runs on Windows and Linux with the same loop, the same journal and
the same gates — only the host seams change.

## State on 26 December 2026

**Written.** How to use it: [docs/engine/linux-and-windows.md](../docs/engine/linux-and-windows.md).

- `src/platform.mjs` gives the ways of the system: `darwin.mjs`, `linux.mjs`,
  `windows.mjs` in `src/platform/`. The loop asks there and never tests which
  system it is on. On a Mac, the commands, the sandbox profile and the launchd
  files were compared with those of before: identical.
- **Linux**: bubblewrap shows a list of folders and nothing else, in a process
  world of its own. `tools/confine.py` then closes what mounts cannot: sockets
  without a file, the ports of an acceptance test, vsock, io_uring, the
  kernel's keys. systemd, `/sys` for the battery and the heat, `flock`,
  `notify-send`, `secret-tool` or a private file.
- **Windows**: Peer works inside WSL2. Native Windows runs nothing of a
  project: its commands refuse, and so does each way out to a program.
- **CI**: `linux` with the real sandbox, `windows` for what native Windows
  does, `macos` only when a pull request touches what a Mac does by itself.

| Asked | Changed | Why |
|---|---|---|
| Windows: a restricted token or a job object | WSL2 | neither hides files and secrets; a sandbox that does not hold is worse than a refusal |
| `sandbox: none`, recorded in the journal | does not exist | trust fails closed: without a sandbox, nothing runs |
| a `sandbox` setting | not added | each system has one sandbox: there is nothing to choose |
| a lock and services on native Windows | not written | nothing runs there that would use them |

## Proven

On one machine, Ubuntu 24.04, Linux 6.18, bubblewrap 0.9.0, as a user and as root:

- `test/sandbox-linux.test.mjs`, 17 plays, most of them real attempts at getting out.
- `test/dispute.test.mjs`, the code step from end to end in that sandbox:
  before, it was played on a Mac only.
- A web acceptance test in a real Chromium inside it, played once by hand.

## Not proven

- The new CI jobs have not run on GitHub yet.
- The installers on a new machine, the services over days, `llama-server` with
  the default model (its flags were read in its documentation).
- WSL2 and Windows: nobody has run any of it. The kernel of WSL2 may lack
  Landlock: then `peer talk` waits for the task under way, and Peer refuses to
  start while a window system is within reach.
- aarch64, Fedora, Arch.

## Known limits on Linux

- A read-only server is refused by its name, not by its address. A proxy in a
  network of its own would do better; the model's port, the tests' servers and
  the drivers would all have to go through it.
- `node_modules` cannot change under a final judgement, but a new one can be
  made, or a folder above it renamed, while a check runs. Peer looks when the
  check ends, and removes every `node_modules` that was not there before, on
  every system: it never serves the next check.

## Done when

`peer loop` runs unattended on a 16 GB Linux box and in WSL2, with the same
journal and the same gates as on the Mac.
