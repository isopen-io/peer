# 01 — Journal and compaction: resume without losing what a stage learned

**As built** (commit `f596254`, merged to `main` 2026-12-25): `stageNotes`
markers, `compactPlan` pure rebuild into `plan.md`, `resumeBrief` v2, and a
loud failure on a broken journal chain.

## Goal

A cut, a crash or a restart resumes the *stage*, not the task from zero,
with everything the previous call learned still present — in facts, not in
a replayed transcript.

## Today (measured)

- `src/rules.mjs` `journalEntry` / `journalProblems` / `resumeBrief`: a
  hash-chained journal in the task folder, facts only, no model text.
  `resumeBrief` reports only the last `step-done` and last `cut`.
- `src/pipeline.mjs` line ~184: on a cut, the relaunch prompt is
  `resumeBrief(...)` + "read `git status` and `git diff`, do not start over".
- Each stage writes `${stage}.log` (line ~176) but nothing reads it back.
  `plan.md` is the only handoff between stages, written once by the plan
  step and never updated.
- `task.json` is atomic and stage-resumable; `uncommitted.patch` survives
  a cut. The loss is *knowledge*: decisions, dead ends, discovered
  constraints from the previous call.

## Design

1. **Stage transcript, bounded.** Keep `${stage}.log` as today, but add a
   distilled `notes` entry to the journal at each stage end: the agent
   appends 3–8 lines (`decided`, `rejected`, `discovered`) via a fixed
   marker in its output; `pipeline` extracts them into a `stage-notes`
   journal entry. No raw transcript is ever stored or re-sent.
2. **Compaction into `plan.md`.** After every stage, `compactPlan`
   rebuilds the journal section of `plan.md` from journal facts +
   `git diff --stat` — a pure function, no extra model call on any
   profile. `plan.md` becomes a living brief: goal, done, decided,
   rejected, next. The cut-resume prompt uses the compacted plan, not
   the bare relaunch phrase.
3. **`resumeBrief` v2.** Lists every `step-done` in order, every `cut`,
   and the latest `stage-notes` per stage. A corrupted chain
   (`journalProblems` non-empty) fails the resume loudly — never silently
   resumed from a broken chain.

## Tiers

- Every profile: compaction is a pure rebuild at the stage boundary,
  never mid-call, and costs no model call — the profile changes how
  fast the *next* stage starts, never what the brief contains.

## Proof

- `test/rules.test.mjs`: `resumeBrief` v2 includes all done steps and
  notes; a tampered entry is reported by `journalProblems`.
- `test/pipeline.test.mjs` (or existing harness): a simulated cut resumes
  with the compacted plan in the prompt and the working tree untouched.
- `npm test` green; no transcript file is ever read by `resumeBrief`.

## Done when

Killing a stage mid-call and relaunching loses no decision: the new call
starts from the compacted plan + journal facts, and `peer status` shows
the chain intact.
