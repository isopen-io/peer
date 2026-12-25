# 08 — Security review per folder: a pass before merge, scoped to what changed

## Goal

Every change gets a security read of the folders it touches — before the
PR, by a model that is not the one that wrote the code.

## Today (measured)

- Flow steps include `review` kinds (`missingReview` in `rules.mjs`):
  a review must accept before a PR opens. Reviews are generic, not
  security-scoped.
- `project` file declares `sensitive` patterns and `zones` (paths +
  `affects`); `skip_labels: ['/security|\\bci\\b/i']` already marks
  security work as never-auto-skippable.
- No dedicated security pass exists; `sensitive` paths only gate
  claiming.

## Design

1. **A `security` review kind.** Steps of kind `security` run only when
   the changed paths touch a zone flagged `security: true` in the
   project file (auth, payments, crypto, uploads, admin routes).
2. **Different model, narrower brief.** The security step runs on the
   strong model with a fixed checklist (authz, injection, secrets,
   untrusted input, crypto misuse) and sees only the changed files +
   their callers, never the whole repo.
3. **Findings block the PR.** A `security` verdict of "findings" returns
   the task to the code step with the findings as feedback (same
   mechanism as review findings today). It never auto-approves.
4. **Per folder, not per repo.** The pass names the folders it reviewed;
   untouched folders are not re-reviewed on every PR.

## Tiers

- Profiles ≤ 32: security pass on the serving model, only when a
  sensitive zone is touched (cheap, rare).
- Profiles 48+: strong model, parallel with the generic review.

## Proof

- `test/security.test.mjs`: a change in a flagged zone requires the
  security step; an unflagged change does not; a finding returns the
  task to code with feedback.
- A planted secret in a flagged zone is caught by the pass.

## Done when

Touching an auth route without a security verdict cannot open a PR,
on any profile.
