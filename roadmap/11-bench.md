# 11 — Bench and performance: a reference rate, then route by difficulty

## Goal

Measure what a model actually delivers on this machine, then spend the
fast model where it is enough and the strong model where it is not.

## Where it stands (26 December 2026)

- The speed is measured by `peer models test` (lot 15), with its memory and its tool calls. `peer bench speed` would be a
  second name for it. `peer bench` prints it below what each setup delivered.
- **Routing by difficulty (points 2 and 4) is refused** until these figures exist: `00-tiers.md` says why. The text below
  stays as the first design.
- Not proven: no reference rate and no speed was measured on a real machine.

## Today (measured, before this lot)

- `src/bench.mjs` replays closed issues in a single-commit world and
  judges them by the tests people wrote; `benchReport` in `rules.mjs`.
  It measures correctness, not speed.
- `docs/engine/platform.md` quotes tokens/s from external sources (75 vs
  187 tok/s) — none measured on a machine running Peer.
- `engine` defaults: `--max-concurrent-requests 1`, context 131072.

## Design

1. **Speed bench.** `peer bench speed` runs a fixed prompt set against
   each catalogue model and records tokens/s, time-to-first-token and
   memory peak — measured locally, stored in `~/.peer/bench/speed.json`.
2. **Difficulty routing.** Flow steps declare `difficulty: simple|hard`
   (default: plan/review/acceptance = hard, test/code = simple).
   `chooseAgents` picks the fastest model that clears a quality floor
   set by the last correctness bench; hard steps always use the strong
   model.
3. **Report, don't guess.** `peer bench` prints correctness per model
   and speed per model side by side; routing changes only when both
   numbers say so.
4. **Profile-aware.** On profile 24 the bench runs once and routes to
   the single model; on profiles 96+ it benchmarks the fleet and routes
   reviews to the big model.

## Tiers

- Profile 24: speed bench only (one model); routing = always that
  model.
- Profiles 48: two models, route simple/hard.
- Profiles 96+: fleet-wide routing, reviews on the big model.

## Proof

- `test/bench.test.mjs`: routing picks the fast model for simple steps
  and the strong model for hard steps; a model below the quality floor
  is never routed simple work.
- `peer bench speed` prints tokens/s measured on this machine.

## Done when

The same project runs 2× faster on simple steps on profiles 48 and 96 without a single
correctness-bench regression.
