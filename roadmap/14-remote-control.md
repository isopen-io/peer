# 14 — Remote control: start, pause and read Peer from anywhere, the model stays local

## Goal

From a phone or another machine: see what Peer is doing, pause it, and
answer its questions — without moving the model or the code.

## Today (measured)

- `config` has `api: { port: 0 }` — nothing listens by default.
- `src/interfaces/api.mjs` serves the agent API; `src/loop.mjs` `pause`/`resume`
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

## Written, 26 December 2026

The design above asked for a bridge to a relay. It was replaced: a relay is one
more server to run and trust. Peer reads its messages at an operator instead,
and still dials out only. The web page from outside belongs to `07-dashboard.md`.

- `src/interfaces/remote/channels.mjs`: SMS and WhatsApp through Twilio's list of messages, SMS
  through a USB modem. The secret comes from a variable, the keychain,
  `secret-tool` or a file of mode 600, never from `peer.yaml`.
- `src/interfaces/remote/remote-rules.mjs`: who speaks (known number, pairing, a code taken once),
  the fixed words, the limits, what may leave. No input or output.
- `src/interfaces/remote/remote.mjs`: beside the loop. Each word calls what the command line
  calls: `pause`, `resume`, `openRequest`, `answer`, `accept`, `cancel`,
  `remind`. `peer remote` pairs, unpairs, tests and shows.
- `remote.approve` is `never`. With `totp`, two codes approve one commit, and
  never a change with suspect lines. Media and merging have no word.
- [docs/interfaces/remote.md](../docs/interfaces/remote.md): the setup, what leaves, what it costs in trust.

Differences from the design of the lot, and why:
- `go` needs every page of the proposal to have been sent: 600 characters do
  not hold one. Hence the word `read`.
- Message ids are kept a day, not seven: what is older than ten minutes is
  refused by its age.
- A code is judged at the time the operator received the message, or a slow
  network would refuse good ones.
- The notices use the ledger of the screen, through a small file, because
  another program than the loop may speak.

`test/remote.test.mjs` and `test/channels.test.mjs` play this with an operator
and a modem that are only functions.

**Not proven**: no real SMS, WhatsApp message, Twilio account, authenticator app
or modem. Unknown: how long Twilio takes to list a message, what its limit on
reading is, and whether `mmcli` answers on a given version as its manual says.
The secret has not been read from a real keychain or keyring.
