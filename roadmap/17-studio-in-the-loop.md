# 17 — The studio in the loop: software, music and film at the same time

## Goal

The loop carries the three branches. You ask for a film or a track as you ask
for a feature, and Peer advances it between two tasks.

## Where it stands (25 December 2026)

Written, with `test/studio-loop.test.mjs` and fake generators. Not yet run
with real ones. `src/productions.mjs` links a request to its folder; `turn`
in `src/loop.mjs` alternates. One change to the design below: a studio turn
is counted in time (`limits.studio_minutes`, 60), not in groups of assets. A
film has about six groups, and some last a minute: one software task between
each would have made a film wait for days.

30 December 2026: `peer approve r3 --to <path>` has the loop open a pull request
with the approved file (`test/studio-loop.test.mjs`, a film and a track).

## Before (read in the code)

- `turn` in `src/loop.mjs` knows issues and requests only. `peer produce` is
  typed by hand and holds the machine until it ends.
- `peer talk` and the API create software requests only.
- `peer status` does not show productions.

## Design

1. **At the same time means taking turns on one Mac.** Two heavy models do not
   fit in 48 GB, so memory is shared in time. One turn = one hour at
   most, cut between two assets, then the loop goes back to the issues. Two branches in the
   same minute take a second machine (`03-fleet.md`).
2. **A production is a request.** `peer talk --film "…"` and `--music "…"`,
   and `kind` in the API, reach the same conversation: questions, plan,
   `peer go`, work, `peer approve`. `production.yaml` stays the plan.
3. **Fair turns.** At least one software turn between two studio turns.
   `limits.studio_hours` may keep the studio for the night.
4. **Same states** in `peer status`: waiting for you, working, refused, done.

## Proof

- `test/studio-loop.test.mjs`: with one issue and one film accepted, turns
  alternate; a cut production goes on from its last asset; an unapproved
  plan makes nothing.

## Done when

In one night on a 48 GB Mac, with no command typed after the approvals, the
loop delivers a pull request, a track and a 30 s film.
