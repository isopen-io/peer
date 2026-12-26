# 09 — Proven automatic merge: merge only what is proven

## Goal

A PR merges by itself only when every proof Peer can run has run green
on the merged tree — and never otherwise.

## State

**Written and tested on Linux with a scripted GitHub. Not proven: no real pull request
has been merged this way, and the answers of `gh` were imitated from its documentation.**
To do on a real repository: one pull request whose CI is green, one red, one without CI.

## What was built

1. **One list of holds** (`mergeHolds` in `src/trust.mjs`): the merge happens only when it
   is empty. Checks green on the merged tree, tests proven to fail first, hidden checks,
   every review on this very change, no security finding left, screen verified, nothing
   sensitive, no media, no test changed or corrected, no choice made for you, no secret,
   nothing you had to approve natively, no title or label left to people.
2. **The CI is awaited** (`ciVerdict`): the last run of `ci.workflow` on the proven commit
   must end with `success`, from a `pull_request` or `push` event, and no other check of
   the pull request may be red or running. Missing, skipped or cancelled is not a pass.
3. **Nothing waits in front of it.** The task is `open`, the loop does other work, and each
   turn looks once at the pull requests it follows (`src/proven.mjs`).
4. **The exact commit.** Every fact is about one sha; GitHub receives it
   (`--match-head-commit`) and refuses when the branch has moved.
5. **Everything is read again at each look**: your setting, the issue and its labels, the
   flow, the zones, the pull request. Turned back into a draft, or refused by a person, it
   stays open.
6. **`peer status` gives every reason**, and the pull request those known when it opened.
   The journal records the merge with its commit and its CI run.
7. `merge: draft` stays the default. A draft opened under it stays yours even if the
   setting changes later.

## What changes for whoever already uses `merge: auto`

- A project whose CI does not run on pull requests no longer merges by itself.
- A check that fails like the base holds the merge: it used to pass.
- A native change under `native: ask` holds it: you agreed to run it, not to deliver it.

## Known limits

- A few seconds remain between the last look at the base and the merge by GitHub.
- The CI is looked at when the loop turns: at most ten minutes late when it is idle, later
  when a long task is under way.
- A red CI holds the merge; it does not send the task back to its code.
- A workflow limited to some paths does not run for the others: that pull request waits,
  then says that no run started.

## Proof

- `test/auto-merge.test.mjs`: each missing proof holds, alone, with its reason; a title or a
  label left to people never merges; a push after the proofs, a red or missing CI, a
  refusal of GitHub hold it; a base that moved has everything judged again; all green
  merges that commit and no other.
- `test/auto-merge.test.mjs` also reads the reasons in `peer status`.

## Done when

Setting `merge: auto` on a project merges only PRs whose CI, reviews and acceptance all
passed, and a single red check holds the merge. Left: seen on a real repository.
