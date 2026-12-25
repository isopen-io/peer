# 13 — Windows and Linux: the same engine, the same proofs

## Goal

Peer runs on Windows and Linux with the same loop, the same journal and
the same gates — only the host seams change.

## Today (measured)

- macOS-only seams: `pmset` (battery/thermal), `osascript` (alerts),
  LaunchAgents (`src/services.mjs`), seatbelt sandbox rules
  (`src/host.mjs`), `~/.peer` home, `splash serve` model server.
- The rest is plain Node: `src/loop.mjs`, `src/pipeline.mjs`,
  `src/checks.mjs`, drivers over TCP — all portable by construction.
- `docs/platform.md` is written for a 48 GB Mac.

## Design

1. **Host seam module.** Battery, thermal, alert, service install and
   sandbox become one `platform` module with macOS / Linux / Windows
   implementations behind the same functions `loop` and `host` call
   today. No `if (darwin)` scattered in the loop.
2. **Services:** systemd user units on Linux, a Scheduled Task / service
   on Windows — same `engine`/`loop` commands, same log files.
3. **Sandbox:** Linux via bubblewrap; Windows via a restricted token /
   job object where available, and an explicit `sandbox: none` recorded
   in the journal where it is not — never silently absent.
4. **Model server:** `splash serve` where supported; otherwise a
   catalogue entry pointing at any OpenAI-compatible server (the
   catalogue already supports `url`).
5. **Acceptance:** Android and browser drivers work unchanged; the
   simulator driver is macOS-only and reports `unsupported` elsewhere
   (already the `accept` behaviour).

## Tiers

- The profile follows total RAM, not the OS: a 32 GB Linux box is
  profile 24, a 128 GB Windows machine is profile 128+.

## Proof

- `test/platform.test.mjs`: each host seam returns a value on every
  platform (fake implementations); `peer doctor` prints OS, profile and
  sandbox mode.
- CI: `npm test` green on macOS, Linux and Windows runners.

## Done when

`peer loop` runs unattended on a 16 GB Linux box and on Windows, with
the same journal and the same gates as on the Mac.
