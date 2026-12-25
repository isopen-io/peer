# 00 — Machine tiers: 32 GB to 128 GB+

## Goal

Peer adapts to the machine it runs on by **profile**, not by fork. The
profile decides memory caps, which model serves which kind of work, and how
many tasks may run at the same minute. The checks, the journal and the
acceptance tests are identical on every tier.

## Today (measured)

- `src/config.mjs` defaults: engine `memory: '28G'`, context 131072,
  `--max-concurrent-requests 1`. On a 32 GB machine 28 GB leaves nothing
  for the sandbox, the acceptance drivers or the OS — the default does
  not fit the smallest tier.
- `docs/platform.md`: ~36 GB usable GPU on a 48 GB Mac; the default model
  is 15.7 GB, Qwen4-35B is 35.2 GB (48 GB+ only), NemoChonk Nano ~32 GB
  of GPU (64 GB comfortable). One heavy model at a time.
- `src/host.mjs`: `want`/`served` note files, `alone` PID lock, `serve()`
  waits up to 30 min and falls back to the default model. All of it is
  single-machine, single-model by construction.
- Model catalogue entries already carry `memory`, `context`, `vision`,
  `url` (`src/config.mjs` shape) — a remote model server is a catalogue
  entry, not a new mechanism.

## Design

A tier is a named block in `peer.yaml` (new key `tier`, default auto-detected
from total RAM: ≤32 GB → S, ≤64 GB → M, else L). It sets:

- `engine.memory` cap: S = 20G, M = 28G, L = unset (catalogue value).
- `models` allowed: S = default only; M = default + Qwen4; L = all,
  including NemoChonk and remote servers.
- `parallelism`: S/M = 1 writer; L = up to 3 writers + read-only
  investigators (see `04-parallel-tasks.md`).
- `limits.free_disk_gb` stays 40; S may lower it to 25 (purge of `derived`
  first, as today).

Model routing by difficulty (the speed lever): simple steps (format, tests
nearest a change, first draft) go to the fast model when the tier has one;
difficult steps and reviews go to the strong model. Routing is a setting,
never a verdict: the same hidden checks judge both.

## Proof

- `test/config.test.mjs`: each tier resolves its caps and refuses a model
  whose catalogue `memory` exceeds the tier cap.
- `peer doctor` prints the detected tier and the model it will serve.
- Bench (`11-bench.md`) runs on S and M and reports tokens/s per model;
  L reports the same numbers plus tasks finished per hour.

## Done when

`peer doctor` on a 32 GB machine says S, serves the default model with a
20 GB cap, and refuses Qwen4 with a reason. On 128 GB it says L and may
load a big model without changing any check.
