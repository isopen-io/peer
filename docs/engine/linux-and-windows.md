# Peer on Linux and Windows

The same engine, the same checks and the same journal as on a Mac. Only what touches the system differs.

| | macOS | Linux, and WSL2 | Windows itself |
|---|---|---|---|
| Sandbox | [nono](https://nono.sh) (seatbelt) | [bubblewrap](https://github.com/containers/bubblewrap), Landlock and a filter of system calls | none: Peer runs no code of a project there |
| Services | launchd | systemd, in your session | the ones of WSL2 |
| Default model server | Splash | llama.cpp (`llama-server`) | the one of WSL2 |
| Alerts | Notification Centre | `notify-send`, if it is there | a balloon |
| Secrets | the keychain | `secret-tool`, or `~/.peer/secrets`, readable by you alone | none |
| Screens it can try | web, iOS, Android | web, Android | none |

There is no setting to work without a sandbox. If yours is missing or does not start, Peer stops before running anything, `peer doctor` prints what to do, and the task goes on by itself once it is done.

## Linux

```bash
curl -fsSL https://raw.githubusercontent.com/isopen-io/peer/main/installer-peer.sh | bash
```

It installs git, gh, bubblewrap, `flock` and Python 3 with `apt`, `dnf` or `pacman`, then OpenCode, llama.cpp, and a Node of its own if yours is older than 22. Homebrew is not needed. Run Peer as an ordinary user, not as root.

- **Ubuntu 24.04 and later** let only named programs make a sandbox. The installer adds a profile for bubblewrap alone, in `/etc/apparmor.d/bwrap`.
- **Signed out**, the services stop unless lingering is on: `loginctl enable-linger`. The installer asks for it.
- **Without systemd**, keep `peer engine` and `peer loop` open in two terminals.
- **The model.** `engine.serve` starts `llama-server`, on a graphics card when there is one. With less than about 32 GB, choose a smaller model or give the address of another server: see [peer.yaml](../settings/peer-yaml.md#models). The generators of the catalogue made for Apple's MLX do not run here: describe yours.
- **A browser** for the acceptance test: Google Chrome if it is installed, otherwise the one that `npx playwright install chromium` puts in the sandbox, in your `prepare` command.

### What the sandbox shows

Programs (`/usr`, `/opt`), a few files of `/etc`, your folders of programs (`~/.local/bin`, `~/.bun/bin`, `~/.cargo/bin`, `~/.opencode/bin`, `~/.rustup`), the repository's history to read, and two folders to write: the work tree and the sandbox's own. Your home is an empty folder there. When a call ends, everything it started is killed.

Three limits to know:

- **A read-only server is refused by its name, not by its address.** On a Mac, a proxy refuses it. Here, its name leads nowhere, but a program that already knows its address could reach it. A `read_only` server written as an address, or as `localhost`, cannot be refused at all: Peer runs nothing until it has a name, and `peer doctor` says so. Give Peer a test server, and keep no password of the real one in the repository.
- **Work beside a task** (`peer talk`, `design`, `draft` and `review` while the loop works) needs Linux 6.7, so that the ports of the acceptance test are closed to it. Before that version, it waits for the task to end, `limits.writers` counts as 1, and a check asked by another machine of the fleet takes its turn like a task. `peer doctor` says so.
- **A graphical session** on a Linux older than 6.12 may listen where the sandbox can reach. Peer looks, names what it found, and does not start until it is closed.

## Windows

```powershell
irm https://raw.githubusercontent.com/isopen-io/peer/main/installer-peer.ps1 -OutFile installer-peer.ps1
powershell -ExecutionPolicy Bypass -File installer-peer.ps1 -Project owner/name
```

It finds or installs a Linux in WSL2, runs the installer above in it, and adds one task at sign-in that keeps that Linux running. Then everything is typed in it: `wsl -d Ubuntu-24.04`. Keep the projects on the Linux side, where Peer puts them.

A Peer started on Windows itself reads and changes its settings, and shows its help. The commands that would run a project stop with the reason.

## What was proven, and where

On Ubuntu 24.04 with Linux 6.18, bubblewrap 0.9.0 and Landlock 7, on 26 December 2026, as an ordinary user and as root: writes outside refused, secrets absent, detached processes killed, libraries locked, ports and sockets closed, MPTCP included, forged libraries removed (`test/sandbox-linux.test.mjs`), the code step from end to end, and a web acceptance test in a real Chromium.

Not proven yet: the installers on a new machine, the services over days, `llama-server` with the default model, WSL2 and Windows, other distributions, aarch64.
