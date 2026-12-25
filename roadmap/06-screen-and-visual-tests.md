# 06 — Screen and visual tests: launch programs, observe, diff screens

## Goal

Acceptance means watching the program run — on simulator, browser or
Android — and proving the screen changed the right way.

## Today (measured)

- `src/acceptance.mjs`: `openSimulator`, `openBrowser`, `openAndroid`
  (added, fake-`adb` proven, no live test on this Mac), `playSteps`,
  `accept`, `smoke`. Drivers speak the same verbs over TCP
  (`tools/screen.mjs`: `tree`, `tap`, `tapc`, `xy`, `press`, `drag`,
  `type`, `key`, `url`, `sleep`, `shot`).
- `accept()` treats `unsupported` targets as `unverifiable` findings —
  a target without a driver never passes silently.
- No baseline: a screenshot today is only ever eyeballed by a human.

## Design

1. **Baselines.** A project file may declare `visual: [{ target, steps,
   baseline }]`; the first run stores the shot as the baseline in the
   project, later runs diff pixel-wise and report the changed region
   (bounding box + percentage), not just "different".
2. **Diff is a finding, not a verdict.** A visual diff above tolerance
   produces a finding with the before/after shots attached; the review
   step decides (real regression vs. intended change). Tolerance is a
   project setting, default 0.5% of pixels.
3. **Launch and observe.** Every target gets a `launch` step (already
   `before`/`start` in drivers) followed by `tree` + `shot` observation
   before any interaction — the program must be seen running before it
   is driven.
4. **Host failure stays loud.** Missing `adb`, simulator or browser is a
   host failure (`HostFailure`), never a skip.

## Tiers

- Profiles 24/48: one target at a time, baselines stored locally.
- Profiles 96+: baselines may be diffed by several drivers in parallel
  (disjoint ports, see `04-parallel-tasks.md`).

## Proof

- `test/visual.test.mjs`: diff of identical shots = 0%; a moved element
  reports a bounding box; tolerance suppresses sub-threshold noise.
- `accept` on a browser target with a baseline fails on a deliberate
  layout change.

## Done when

Changing a padding value in the app turns the acceptance run red with
the exact region highlighted, on all three drivers.
