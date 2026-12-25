# 14 — Remote control: start, pause and read Peer from anywhere, the model stays local

## Goal

From a phone or another machine: see what Peer is doing, pause it, and
answer its questions — without moving the model or the code.

## Today (measured)

- `config` has `api: { port: 0 }` — nothing listens by default.
- `src/api.mjs` serves the agent API; `src/loop.mjs` `pause`/`resume`
  are file-based (`paused` file in `HOME`); `src/clarify.mjs` handles
  questions; `src/requests.mjs` holds unanswered requests.
- `peer sync` already moves commits between machines; state is local
  per machine (`03-fleet.md`).

## Design

1. **A bridge, not a server.** `peer bridge` opens an outbound,
  authenticated tunnel to a relay the user controls (or a Tailscale /
  SSH tunnel). No inbound port is ever opened; the machine dials out.
2. **Read first.** The bridge exposes the same read-only data as
   `07-dashboard.md` (tasks, stages, hindrance, journal head).
3. **Writes are explicit and journaled.** Pause, resume and answering a
   clarification go through the same file/state mechanisms as the CLI
   and are journaled as facts. No new write path.
4. **The model never leaves.** Remote control sends commands and reads
   state; model inference stays on the host machine (or the fleet's
   `model` role). Nothing is proxied through the relay except state.
5. **Off by default.** `bridge: { enabled: false }`; enabling it prints
   exactly what leaves the machine (state only, no code, no secrets).

## Tiers

- All profiles: identical bridge. Fleets bridge each machine locally;
  the relay only aggregates read views.

## Proof

- `test/bridge.test.mjs`: with the bridge off, nothing listens; a
  pause issued remotely writes the same `paused` file as the CLI and is
  journaled.
- `peer doctor` shows bridge state and what it exposes.

## Done when

From another network, a human pauses a stuck loop and answers a
question — and the machine's model and code never left the host.
