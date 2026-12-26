# 06 — Screen and visual tests: launch programs, observe, diff screens

## Goal

Acceptance means watching the program run, on simulator, browser or Android,
and proving the screen changed the right way.

## Written

- `acceptance.targets.<name>.visual: [{ name, steps, tolerance }]` in
  `.peer/project.yaml`: screens that Peer reaches by itself and compares with
  the base branch (`src/visual.mjs`, `src/acceptance.mjs`).
- The comparison gives a percentage and one box around everything that
  differs. A change of size always counts.
- **A finding, not a verdict.** The reviews come before the acceptance test, so
  the session that plays it judges: it gets both pictures side by side, framed,
  and says whether the request asks for the difference. "No" sends the task
  back to its code with the region. No answer, or a model that did not open the
  picture, leaves it to a human in the pull request.
- The PNG is read in Peer with `node:zlib`, about a third of a second for a
  phone's screen: a software task does not need ffmpeg.
- A missing `adb`, simulator, browser or picture stops as a failure of the
  machine, as before.
- The browser forgets the service workers and cached files of the version it
  showed before: they could show one branch in the place of another. This also
  corrects the ordinary acceptance test.

## Changed from the first design

- **No stored baseline.** Peer opens the base branch and photographs it, once
  per task and base commit. A picture kept in the repository grows old, depends
  on the machine that made it, and would have to be changed by the very branch
  it judges. The price is a second start, and a second build on a simulator or
  Android, only for projects that list screens.
- **Tolerance 0.05 % and not 0.5 %.** In Chromium, 4 more pixels of padding on
  a button are 0.47 % of a 402×600 screen: 0.5 % would have hidden the very
  case below. Both pictures come from the same machine, so noise is low.
- Targets are not played in parallel.

## Limits

- Two distant changes give one large box.
- Data that changes on the test server between the two pictures is a
  difference. There is no way yet to leave out a region.
- The task's own server runs beside the browser, in the same sandbox: code
  written to deceive could show something else during the comparison. What an
  earlier version stored in the page (`localStorage`, cookies) stays with the
  session, and the base is opened with it too.

## Proof

- `test/visual.test.mjs`: identical pictures, a moved element, a tolerance,
  another size, a broken or oversized file.
- `test/eyes.test.mjs`: in a real Chromium, a changed padding is found, framed
  and refused, even after a hostile service worker; the same through a program
  that imitates `adb`. The Chromium test is skipped where Playwright is not
  installed globally, which is the case of the CI.
- **Not proven**: a real simulator, a real Android device, a real model as the
  judge.

## Done when

Changing a padding value in the app turns the acceptance run red with the
exact region highlighted, on all three drivers. Shown in a browser with a
scripted judge; the other two wait for a Mac.
