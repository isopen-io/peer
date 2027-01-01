# 00 — Machine profiles: 24, 48, 96, 128+ GB

## Goal

Peer adapts to the machine it runs on by **profile**, not by fork. The
profile is the machine's total RAM, in one of four buckets. It decides
memory caps, which model serves which kind of work, and how many tasks
may run at the same minute. The checks, the journal and the acceptance
tests are identical on every profile.

**Development priority is profile 48, then profile 96.** Every lot is
proven first on 48 and on 96; profile 24 is the correctness floor
(everything must stay correct there) and 128+ is the fleet/scale tier.
A lot that only works on 128+ is not done.

## Written on 26 December 2026

`src/tiers.mjs` holds the profiles. The defaults of `engine.memory` and `limits.free_disk_gb` follow them, `peer doctor`
prints the profile, the model it serves and a verdict for each text model, and `host.serve` refuses a chosen model that
exceeds the memory of the machine. Differences from the text below, on purpose:

- the cap bounds a **default**, not a value written by hand: that one is served, and `peer doctor` says it is above;
- the default model stays at 28G on 48 GB and more. The caps of 36 and 64 GB are what another model may ask for;
- NemoChonk is counted at 40 GB (34.1 of weights and its context), an estimate, not a measure;
- `peer doctor` says there is room for 2 or 3 tasks at a time. Working on them together is `04-parallel-tasks.md`;
- **routing by difficulty: refused.** No step is simple by its name: the tests and the code are the hardest of them, and they
  are what the text below called simple. No bench has shown on a real machine that a faster model keeps the same rate, so any
  rule would be a guess that lowers the quality without a word. One model is in memory at a time, and changing it costs
  minutes at each step. You choose, where you know: `model` on a step, `use.text` on a part whose issues are simple. `peer
  bench` compares the two. This stays closed until its figures show a gain at the same rate;
- a hot, unplugged or full machine allows less: the other tasks (`src/lanes.mjs`) stop between two steps, and the work beside
  the main task (`src/beside.mjs`) waits before its next call. The main task goes on. It is not a lower profile: the model and
  its cap stay, since loading another one would only heat more.

Not proven: no real machine of 24, 48 or 96 GB has run it. The tests give the sizes.

## Today (measured, before this lot)

- `src/config.mjs` defaults: engine `memory: '28G'`, context 131072,
  `--max-concurrent-requests 1`. On a 32 GB machine 28 GB leaves nothing
  for the sandbox, the acceptance drivers or the OS — and on 16 GB the
  default model (15.7 GB) does not fit at all. The default fits no
  profile below 48 GB.
- `docs/engine/platform.md`: ~36 GB usable GPU on a 48 GB Mac; the default
  model is 15.7 GB, Qwen4-35B is 35.2 GB (48 GB+ only, 11.5 GB read
  from the SSD), NemoChonk Nano ~32 GB of GPU (64 GB comfortable). One
  heavy model at a time.
- `src/host.mjs`: `want`/`served` note files, `alone` PID lock, `serve()`
  waits up to 30 min and falls back to the default model. All of it is
  single-machine, single-model by construction.
- Model catalogue entries already carry `memory`, `context`, `vision`,
  `url` (`src/config.mjs` shape) — a remote model server is a catalogue
  entry, not a new mechanism.

## The four profiles

| Profile | RAM | `engine.memory` cap | Models allowed | Writers at one minute |
|---|---|---|---|---|
| 24 | 16–40 GB | 20G, clamped to RAM − 8 GB | 32 GB: the default model (15.7 GB) · 16 GB: a small model ≤ 12 GB or a remote server | 1, serial |
| 48 | 41–56 GB | 36G | default + Qwen4-35B (SSD-assisted) | 1, serial; read-only investigators beside it |
| 96 | 57–112 GB | 64G, clamped to RAM − 8 GB | default + Qwen4-35B + NemoChonk Nano + remote servers | 2 writers + read-only investigators |
| 128+ | > 112 GB | catalogue value, no cap | all, including remote servers | 3 writers + read-only investigators |

Detection is by total RAM (`os.totalmem()`): ≤ 40 GB → 24, ≤ 56 GB → 48,
≤ 112 GB → 96, else 128+. A manual override is available in `peer.yaml`
(`tier: 48`). The clamp (RAM − 8 GB) reserves headroom for the OS, the
sandbox and the acceptance drivers; it only bites inside profile 24
(16 GB → 8G) and at the bottom of profile 96 (64 GB → 56G).

A profile never changes a verdict: the same hidden checks judge every model.
A model whose catalogue `memory` exceeds the effective cap is never chosen by
Peer. Chosen by hand, it is served with a warning, and refused only when it
exceeds the memory of the machine.

`limits.free_disk_gb`: 25 on profile 24, 40 from profile 48 up (purge
of `derived` first, as today).

Model routing by difficulty (the speed lever): simple steps (format,
tests nearest a change, first draft) go to the fast model when the
profile has one; difficult steps and reviews go to the strong model.
Routing is a setting, never a verdict.

## Proof

- `test/config.test.mjs`: each of the four profiles resolves its cap
  (including the RAM − 8 GB clamp at 16 and 64 GB), warns about a model
  above it, and refuses one above the memory of the machine.
- `peer doctor` prints the detected profile and the model it will serve.
- Bench (`11-bench.md`) is measured first on 48 and 96, then on 24;
  128+ reports the same numbers plus tasks finished per hour.

## Done when

`peer doctor` on a 48 GB machine says profile 48, serves the default model,
allows Qwen4-35B, and warns about NemoChonk with a reason. On 96 GB it says
profile 96, allows two writers, and changes no check.
