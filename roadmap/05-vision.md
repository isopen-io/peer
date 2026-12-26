# 05 — Vision: the model sees screens, not only trees

## Goal

When a screen is the evidence, the model looks at the screen, and a model
that cannot look is never taken for one that did.

## Written

- On every driver, simulator included, the model is told to take a picture of
  each changed screen with `shot` and to open it. It speaks to Peer and no
  longer to the driver (`src/eyes.mjs`): Peer takes the picture, keeps a copy
  with the task, makes it smaller when it is large, and hands it over.
- **The trace.** Peer draws a random number under each picture and says it
  nowhere else. The verdict must give it back (`"looked"`). Reading the
  agent's log was set aside: each tool writes its own, and a model can print
  anything there.
- **No vision, no lie.** A model that cannot see, takes no picture or gives
  back no number leaves an `unverifiable` line in `acceptance.json` and in the
  pull request. The screen is then "NOT VERIFIED", and `merge: auto` waits.
- The Android driver runs outside the sandbox and wrote a picture wherever it
  was told to. It no longer writes any.

## Changed from the first design

- No `see: shot` step: the screens worth looking at depend on the task, so the
  model chooses them. Screens known in advance are the subject of lot 06.
- Nothing goes to the journal: the finding is in the verdict, which the pull
  request already shows.
- At most 20 pictures for each target, instead of one for each step.

## Limits

- The number shows that something read the picture, not that it judged well.
  A model with a shell could decode the file with a script.

## Proof

- `test/visual.test.mjs`, `test/eyes.test.mjs`: the number, a model that is
  blind, lazy or lying, the pull request; through a program that imitates
  `adb`, and through a real Chromium when Playwright is installed globally.
- **Not proven**: a real model reading the number, a real simulator or phone,
  the macOS sandbox around the new local port.

## Done when

A visual bug (wrong colour, clipped text) is caught by the acceptance step
from the screenshot, not by a human reading the tree. The way there is
written; only a real model can show it.
