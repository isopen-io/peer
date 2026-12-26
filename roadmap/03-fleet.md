# 03 — Fleet: several machines, one claim per task, big models where they fit

## Goal

Add machines without adding confusion. One task, one claim, one writer —
but the fleet may hold several models and run several tasks at once.

## Written

- `fleet` in `peer.yaml` (`src/fleet.mjs`), `peer fleet`, lines in `peer doctor`. A served model is a catalogue entry.
- The claim is still the push. The race test found a defect that was there before: two machines with the same git
  identity, claiming in the same second, made the same commit, and git told both that they had it. Each claim now
  carries a random line.
- An issue another machine took is left for six hours, without a notice.
- Checks played by another machine, through `refs/peer/ask/*` and `refs/peer/verdict/*` (`src/handoff.mjs`). What asks
  for them, a check that names its system, is not part of this lot: `ask` and `verdictFor` are ready for it.
  The project file is read from the base as it was just fetched. A failure of the machine that plays is not an answer:
  three tries, then a refusal that is asked again after an hour, three times in all.

Proven with real git repositories and simulated models, on one Linux machine: `test/fleet.test.mjs`,
`test/handoff.test.mjs`.

Not proven: two real machines, a real served model, macOS, and that GitHub accepts refs under `refs/peer/`. A failure
over there is not compared with the base branch. Two pushers of the same repository trust each other's verdicts.

## Today (measured)

- Everything is single-machine: `HOME` (`~/.peer`), `alone` PID lock in
  `src/host.mjs`, `PORTS` fixed (8130/8140/8150), LaunchAgents in
  `src/services.mjs`, model catalogue entries already support `url`
  (remote server = a catalogue entry, not a new mechanism).
- Claim is by push: `ready` stage claims the task before work starts.
  The clone is never edited; work happens in work trees.

## Design

1. **Fleet registry.** `peer.yaml` gains `fleet: [name, role, models]`.
   Roles: `writer` (may claim tasks), `bench` (read-only replay),
   `model` (serves a big model, no tasks). A machine with a big model
   serves it; other machines use it as a catalogue entry with `url`.
2. **Claim is still the push.** The claim stays git-based (a pushed
   branch + `task.json` in the shared state). Two machines racing on one
   issue resolve exactly as today: the loser sees the pushed claim and
   moves on. No new coordination service, no lock server.
3. **Work distribution.** `loop` picks from `candidates()` as today, but
   only among unclaimed issues; a `model`-role machine never claims.
   Big-model reviews (the `review` steps) may be routed to the machine
   serving the big model via its catalogue `url`.
4. **State stays local per machine** (`~/.peer` per host); only git and
   GitHub are shared. A machine joining or leaving changes nothing for
   the others.

## Tiers

- Profiles 24/48: `fleet` absent → exactly today's behaviour.
- Profiles 96+ / 128+: 2+ machines, one `model` role, writers claim
  independently.

## Proof

- `test/fleet.test.mjs`: claim race — two simulated claimants, one wins,
  the loser picks the next candidate.
- `peer doctor` lists fleet roles and which machine serves each model.

## Done when

Two machines run `peer loop` against the same repository and never work
the same issue twice, while a 128 GB machine serves the big model for
both.
