# 08 — Security review per folder: a pass before merge, scoped to what changed

## Goal

Every change gets a security read of the folders it touches — before the
PR, by a model that is not the one that wrote the code.

## State

**Written and tested with scripted agents on Linux. Not proven: no real model has
played this review, on a Mac or elsewhere, so nobody knows yet what it finds, what
it misses, nor how often it refuses for nothing.** The first figures should come from
the bench (lot 11): a set of changes with a planted hole, and a set without.

## What was built

1. **A `security` kind of step**, in `src/trust.mjs`. A zone with `security: true`
   in the project file is enough: the step joins the flow after the reviews even when
   the machine's flow does not name it, so no profile and no old `peer.yaml` goes
   without it. The zones are read from the base branch (or your own copy on this
   machine), and the paths are those of the diff, whatever the case of their letters.
2. **A fixed list of questions** (`prompts/security.md`): access, input, secrets and
   private data, cryptography, failure. A prompt of your own adds to it. The session
   receives the guarded files and the names of the others.
3. **No agreement, no pull request.** The stages `merge` and `pr` both ask for it. A
   finding returns the task to the code. A severity the model invents blocks. An answer
   that cannot be read is asked once more, then stops the task: the code is not blamed.
4. **An agreement is kept with the change it has read.** When the base changes the lines
   around it, the review reads again; when the base moves elsewhere, it does not.
5. **Secrets are looked for by a program first**, over all the changed files, before the
   model is asked: known shapes only. One that was committed, then removed, leaves the
   branch's history before anything is pushed.

## Where this differs from the first design

- The strong model is not chosen from the profile: profiles do not exist in the code yet
  (lot 00). The model of your last review plays it, or the one you give the step. When it
  is the one that wrote the code, the pull request says so.
- "Sees only the changed files and their callers" is asked, not enforced: the session
  works in the whole tree, as every review does.
- Not in parallel with the other review: one model serves at a time.
- Built-in sensitive paths (access, payments…) do not ask for this review by themselves.
  They still never merge alone, and the pull request says it. Only a mark in the project
  asks for it, so that nothing changes for a project that says nothing.

## Known limits

- A zone reached only through `affects` is not read: mark the shared zone too.
- The list of secrets is short on purpose. An unknown shape passes it.
- No set of changes with a planted hole was written: holes invented beside the questions would only show that the two agree,
  and no model is here to answer. Real security fixes of a real project make a better set: `peer bench add` takes them.
- A secret pushed before this step, in a test for example, is only reported: revoke it.

## Proof

- `test/security.test.mjs`: a change in a flagged zone requires the step, in any flow; an
  unflagged one does not; the branch cannot take the mark away; a finding returns the task
  to its code; an unreadable answer stops it; neither `merge` nor `pr` goes round it.
- A planted key is caught although the scripted reviewer accepts, and is absent from the
  whole history of the branch.

## Done when

Touching an auth route without a security verdict cannot open a PR, on any profile.
True for a route in a zone marked `security: true`. Left: the measure with a real model.
