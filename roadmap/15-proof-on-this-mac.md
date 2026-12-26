# 15 — Proof on this Mac: every model run once for real, before anything rests on it

## Goal

One command says which models of the catalogue work on this machine, how fast,
and with how much memory. Every later lot rests on these figures.

## Today (read in the code)

- No generator has been run by Peer on a Mac. The chains of `src/studio.mjs`
  were tested with programs that draw test patterns and hum.
- `peer models try <name>` says that a text model answers; it measures nothing
  and refuses generators.
- `peer bench` measures correctness on closed issues. No reference rate exists.
- Issue #3 asks for the sheet: this machine, the models that suit it, and
  figures that say where they come from.

## Design

1. `peer models test <name>` or `all` runs one small job for each model, checks
   the file with the same measures as the studio, and records time, peak
   memory, the machine and Peer's version in `~/.peer/measures.jsonl`.
   A failure is a result: it is recorded with its reason.
2. A text model gets a fixed set of requests: speed, first token, and tool
   calls that must be well formed.
3. `peer models` prints the machine and, beside each model, its last
   measure **on this machine**, or "never run here". A figure that
   is not measured is not shown.
4. `peer bench fill 10`, then `peer bench run --passes 3`: 30 runs, the first
   reference rate. Then 30 issues.

The 3D kind has its small job since 26 December 2026: one object from a picture that Peer draws. Stems, transcripts and marks
have none: `peer mark test` measures the marks, on files of yours.

## Proof

- `test/measures.test.mjs`: a generator that works, one that lies and one that
  is not installed give three different results.
- On the Mac: the output of `peer models`, pasted in issue #3.

## Done when

- The five default generators (image, video, music, sound, voice) and the default text model have a measure on one
  real Mac, or a recorded reason why they do not work, each with its own fix.
- One reference rate exists: 10 issues, 3 passes, with `delivered wrong` apart.
