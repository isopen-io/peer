# 00 — Machine profiles: 8 GB to 128 GB+

## Goal

Peer adapts to the machine it runs on by **profile**, not by fork. The
profile is the machine's total RAM, in one of seven buckets. It decides
memory caps, which model serves which kind of work, and how many tasks
may run at the same minute. The checks, the journal and the acceptance
tests are identical on every profile.

## Today (measured)

- `src/config.mjs` defaults: engine `memory: '28G'`, context 131072,
  `--max-concurrent-requests 1`. On a 32 GB machine 28 GB leaves nothing
  for the sandbox, the acceptance drivers or the OS — and on 8 or 16 GB
  the default model (15.7 GB) does not fit at all. The default fits no
  profile below 48 GB.
- `docs/platform.md`: ~36 GB usable GPU on a 48 GB Mac; the default
  model is 15.7 GB, Qwen4-35B is 35.2 GB (48 GB+ only, 11.5 GB read
  from the SSD), NemoChonk Nano ~32 GB of GPU (64 GB comfortable). One
  heavy model at a time.
- `src/host.mjs`: `want`/`served` note files, `alone` PID lock, `serve()`
  waits up to 30 min and falls back to the default model. All of it is
  single-machine, single-model by construction.
- Model catalogue entries already carry `memory`, `context`, `vision`,
  `url` (`src/config.mjs` shape) — a remote model server is a catalogue
  entry, not a new mechanism.

## The seven profiles

| Profile | RAM | `engine.memory` cap | Models allowed | Writers at one minute |
|---|---|---|---|---|
| 8 | ≤ 12 GB | 6G | remote server or a micro model ≤ 6 GB only — no local heavy model | 1, serial |
| 16 | ≤ 24 GB | 12G | a small quantized model ≤ 12 GB, or remote | 1, serial |
| 32 | ≤ 40 GB | 20G | the default model (15.7 GB) | 1, serial |
| 48 | ≤ 56 GB | 36G | default + Qwen4-35B (SSD-assisted) | 1, serial; read-only investigators beside it |
| 64 | ≤ 80 GB | 44G | default + Qwen4-35B + NemoChonk Nano | 1, serial; read-only investigators beside it |
| 96 | ≤ 112 GB | 64G | big model + remote servers | 2 writers + read-only investigators |
| 128+ | > 112 GB | catalogue value, no cap | all, including remote servers | 3 writers + read-only investigators |

Detection is by total RAM (`os.totalmem()`), with a manual override in
`peer.yaml` (`tier: 32`). A profile never changes a verdict: a model
whose catalogue `memory` exceeds the profile cap is refused with a
reason, and the same hidden checks judge every model.

`limits.free_disk_gb`: 15 on 8/16, 25 on 32, 40 from 48 up (purge of
`derived` first, as today).

Model routing by difficulty (the speed lever): simple steps (format,
tests nearest a change, first draft) go to the fast model when the
profile has one; difficult steps and reviews go to the strong model.
Routing is a setting, never a verdict.

## Proof

- `test/config.test.mjs`: each of the seven profiles resolves its cap
  and refuses a model whose catalogue `memory` exceeds it.
- `peer doctor` prints the detected profile and the model it will serve.
- Bench (`11-bench.md`) runs on 8, 32, 48 and 64 and reports tokens/s
  per model; 96 and 128+ report the same numbers plus tasks finished
  per hour.

## Done when

`peer doctor` on an 8 GB machine says profile 8, serves only a remote
or micro model with a 6 GB cap, and refuses the default model with a
reason. On 128 GB it says profile 128+, may load a big model, and
changes no check.
