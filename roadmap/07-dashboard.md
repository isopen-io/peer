# 07 — Dashboard: a local web view of the loop, read-only by default

## Goal

See what Peer is doing — tasks, stages, hindrances, PRs — in a browser,
without giving the browser power over the machine.

## Today (measured)

- `src/status.mjs` `statusText` renders a plain-text status; `loop`
  prints progress to stdout. `src/api.mjs` exists but serves the agent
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
