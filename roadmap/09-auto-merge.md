# 09 — Proven automatic merge: merge only what is proven

## Goal

A PR merges by itself only when every proof Peer can run has run green
on the merged tree — and never otherwise.

## Today (measured)

- `policy.merge: one('draft', 'auto')` exists; `pipeline` `merge` stage
  merges the base, re-runs hidden checks on the merged tree, and loops
  back to code on failure (max 3 rounds).
- `native: one('ask', 'auto')` gates native changes; `skip_titles`
  excludes production/deploy/migration/CI work from auto paths.
- `limits.open_prs: 8` caps open PRs. CI is a project setting
  (`ci.workflow`, default `ci.yml`) but Peer does not wait for it.

## Design

1. **Auto-merge requires all of:** hidden checks green on the merged
   tree (today), every review step accepted (today), acceptance green
   for every declared target, and the project's CI green on the PR.
2. **CI is awaited, not assumed.** `pipeline` polls the CI run for the
   PR head; a red or missing run keeps the PR open and says why.
3. **Never auto for:** `skip_titles`/`skip_labels` matches, native
   changes under `native: ask`, security findings open, or any
   `unverifiable` acceptance target.
4. **Draft by default.** `merge: draft` stays the default; `auto` is a
   per-project opt-in, recorded in the journal when it fires.

## Tiers

- All profiles: the gate is identical. Profiles 96+ may wait for CI in
  parallel with the next task instead of idling.

## Proof

- `test/auto-merge.test.mjs`: each missing proof keeps the PR open;
  all proofs green merges; a `skip_titles` match never merges.
- `peer status` shows why an auto-merge did not fire.

## Done when

Setting `merge: auto` on a project merges only PRs whose CI, reviews
and acceptance all passed — and a single red check holds the merge.
