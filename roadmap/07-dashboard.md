# 07 — Dashboard: a local web view of the loop, read-only by default

## Goal

See what Peer is doing — tasks, stages, hindrances, PRs — in a browser,
without giving the browser power over the machine.

## Written on 26 December 2026

`peer dashboard`, `src/interfaces/console/dashboard.mjs` and `templates/dashboard/`. The page also writes when `dashboard.write` is on (pause,
resume, ask, answer, accept, give up), through the functions of the command line. From a tunnel each change asks for the
code of a paired person. `docs/settings/peer-yaml.md#dashboard` says who may do what.

- Beside the loop it lives in a thread of its own, because `picture()` changes the current project of its process.
- "Recent entries" are the last facts of the journals of the ten tasks that moved last. The chain is not verified there.
- The page shows its key only after a proof, asked before each request, that Peer holds the port. Seen in Chromium with
  another program taking the port. A page loaded again while Peer is off would still come from that program.
- The way of a task and the graph of the issues came with `25-graph.md`.
- One task is shown under "Now". The page already takes a list, for `04-parallel-tasks.md`.

Seen in Chromium at 390 and 1280 px, light and dark, with invented data. Not proven: Safari, a real phone, a real tunnel,
a screen reader, a real loop with a real model. `peer remote pair` (`14-remote-control.md`) pairs a person; without one, a
tunnel only reads.

## Today (measured, before this lot)

- `src/status.mjs` `statusText` renders a plain-text status; `loop`
  prints progress to stdout. `src/interfaces/api.mjs` exists but serves the agent
  API, not a UI.
- `config` has `api: { port: 0 }` — "0: nothing listens".
- `peer status` is the only view; it is terminal-only.

## Design

1. **Read-only first.** `peer dashboard` serves a local page (bound to
   `127.0.0.1` only) reading the same sources as `peer status`:
   `task.json` files, journal chains, hindrance state, open PRs.
   No write endpoints in v1.
2. **One page, three panels.** Running tasks with stage and age; the
   current hindrance with its remedy; recent journal entries. Live
   refresh by polling the JSON endpoint every 2 s — no websockets.
3. **Opt-in writes, later.** Pause/resume and "take next task" arrive
   only behind an explicit `dashboard: { write: true }` setting and a
   fresh confirmation; never by default.
4. **No external listener.** The server refuses non-loopback binds; a
   fleet dashboard is a *local* page per machine (see `03-fleet.md`).

## Tiers

- All profiles: identical page; profiles 96+ show parallel tasks side
  by side (see `04-parallel-tasks.md`).

## Proof

- `test/dashboard.test.mjs`: the JSON endpoint returns tasks, hindrance
  and journal head; a request to a non-loopback address is refused.
- `peer dashboard` opens the page and shows a running task's stage.

## Done when

A human can watch a task move through stages in the browser and read
why it is waiting, without touching the terminal.
