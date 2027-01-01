# 18 — Music to maturity: judged by ears, with calibrated checks

## Today (read in the code)

The whole chain exists: plan, takes, checks, mastering, stems, provenance.
Its limits are guesses (`word_errors` 0.5). Tempo and key are asked for and
never verified. No real track has been made.

## Design

1. `peer bench music`: 20 fixed briefs (10 sung, of which 5 in French; 10
   instrumental), one track each. The page of results hides the model and the
   settings; the person answers keep, redo or unusable.
2. **Calibrate** `word_errors` on the 10 songs: the threshold is the one that
   best separates words the person understood from those they did not.
3. **Verify** tempo and key by a measure, as notes until they are shown
   reliable: a note never refuses a track.
4. Compare the default with a second model of the catalogue on the same briefs.
   Every model stays replaceable.

## Done when

- At least 15 of the 20 tracks are "keep", in blind listening. With 20 briefs
  that means a true rate between 53 % and 89 %, 19 times out of 20: enough to
  leave the prototype stage, not to claim a quality rate.
- The threshold of words comes from the measures and its table is in
  `docs/work/studio.md`.

## Written, 26 December 2026

- `peer bench music`: the 20 briefs, the page that hides model and settings,
  the three answers, the limit of words drawn from what was understood, two
  models on the same briefs. See `docs/engine/bench.md`.
- Tempo and key estimated on every take, as notes.

## Not proven

- Nothing was heard: no music model has run, on a Mac or elsewhere. The chain
  was tested with programs that hum, so no rate and no table exist yet.
- `word_errors` is still the guess of 0.5, and ten songs will only give a
  rough limit.
- The tempo and the key were only estimated on sounds drawn by ffmpeg. The
  bench counts how often they agree with what was asked, which mixes the
  mistakes of the model with those of the estimate.
- The catalogue holds one music model: the second is yours to describe, and
  none was chosen here because none could be tried.

Point 4 needs no more code: `peer bench music run --model <name>` plays the same briefs with any model of the catalogue, and the
report compares two on the briefs they share. What is missing is a second open model that somebody has run on a Mac.

Left to do, on a Mac: run the bench, listen, then set the limit and copy its
table in `docs/work/studio.md`.
