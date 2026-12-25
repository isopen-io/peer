# 05 — Vision: the model sees screens, not only trees

## Goal

When a screen is the evidence, the model looks at the screen — and falls
back to the accessibility tree when it cannot.

## Today (measured)

- `src/agents.mjs`: `vision` is computed per agent (`--language-only`
  turns it off; remote entries declare `vision`); the provider template
  advertises `input: ['text', 'image']` when vision is on.
- `tools/screen.mjs` + drivers (`browser`, simulator, `android`) expose
  `shot` (screenshot) and `tree` (accessibility dump) over TCP.
- Partly done: in the browser and on Android, `accept()` tells a model that
  sees to take a `shot` of each changed screen and to open it (`LOOK`).
- Left: the simulator, a trace that it did look, and a model that cannot see
  being recorded as such rather than passing silently.

## Design

1. **Screenshot as a step input.** A flow step may declare `see: shot`;
   `pipeline` captures the current screen via the driver and attaches
   the PNG to the agent call (when `vision` is on for that agent).
2. **Tree first, image second.** The tree stays the primary evidence
   (cheap, structured); the image is attached only for steps that need
   layout, colour or rendering judgement — acceptance and visual diff.
3. **No vision, no lie.** If the agent has no vision, `see: shot` is
   skipped and recorded in the journal as `vision-unavailable`, never
   silently treated as "looked fine".
4. **Budget.** Screenshots are downscaled to a fixed width before
   sending; one per step, never a stream.

## Tiers

- Profile 24: vision only if the serving model declares it;
  otherwise tree-only, recorded.
- Profiles 48+: vision on the strong model for review/acceptance steps.

## Proof

- `test/vision.test.mjs`: a `see: shot` step attaches exactly one image
  when vision is on, none when off, and journals the fallback.
- Acceptance on a simulator attaches the shot to the acceptance call.

## Done when

A visual bug (wrong colour, clipped text) is caught by the acceptance
step from the screenshot, not by a human reading the tree.
