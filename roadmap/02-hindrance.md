# 02 — Hindrance: know *why* the loop is waiting, wait only when it must

## Goal

The loop never waits blindly. Every wait has a named cause, a probe, and
a remedy — and the loop waits only for causes that actually block work.

## Today (measured)

- `src/loop.mjs` `hindrance({ limits })` returns a string for exactly
  three causes: `paused`, free disk < `limits.free_disk_gb` (40), battery
  < `limits.battery_percent` (40) on battery power. Then `wait(reason,
  minutes)` polls.
- `SICK` file: two consecutive host failures pause the loop and alert.
- Nothing probes: network reachability, GitHub API, model server health,
  thermal pressure, or a stuck acceptance driver. A dead model server
  looks like a slow turn; a GitHub outage looks like an empty issue list.

## Design

Replace the string with a structured probe list, each entry
`{ cause, blocking, probe, remedy }`:

| Cause | Probe | Blocking? | Remedy |
|---|---|---|---|
| paused | `paused` file | yes | `peer resume` |
| disk | `statfsSync` (today) | yes | purge `derived`, then wait |
| battery | `pmset` (today) | yes, only on battery | wait / plug in |
| network | DNS + `gh api` heartbeat | yes for claim/PR, no for local checks | retry with backoff, keep local work going |
| model | engine health endpoint | yes for agent calls | restart engine once, then `SICK` |
| thermal | `pmset -g therm` / power state | soft: degrade one profile down (e.g. 96 → 48), never below the 24 floor | shed parallel work first |
| driver | acceptance port responds | only that target | mark target unverifiable, continue others |

`hindrance` returns the first *blocking* cause; soft causes are recorded
in the journal and surfaced by `peer status`, never blocking. Network
loss pauses only the GitHub-facing steps (claim, PR, fetch) — local
checks and the bench keep running.

## Tiers

- Profile 24: thermal probe degrades to single-task serial (already
  the default).
- Profiles 96+: thermal/memory pressure sheds parallel writers first
  (see `04-parallel-tasks.md`), then pauses.

## Proof

- `test/loop.test.mjs`: each probe returns its cause with fake
  `run`/`statfs` seams; a network-down state still runs a local check.
- `peer status` names the current hindrance and its remedy.

## Done when

Unplugging the network mid-turn does not stop local work, and the status
line says `network down — GitHub steps deferred` instead of silence.
