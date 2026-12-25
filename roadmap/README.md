# Peer roadmap

One engine, every machine. The same Peer runs on a 16 GB machine and on a
fleet of 128 GB machines; what changes is **how fast a result comes back**,
never what the result must prove. A check that passes on 16 GB passes on
128 GB; a 128 GB machine simply does more of them at the same minute.
**Development priority is profile 48, then profile 96** — lots are proven
there first; profile 24 is the correctness floor, 128+ the scale tier.

Each plan in this folder is one lot: what exists today (measured in the code),
the design, how it behaves on each profile, and the proof that it is done.
Plans are written in English, like the rest of the repository. Nothing here
is a promise: a lot is done when its proof runs green.

## The profiles (by total RAM)

| Profile | RAM | Model in memory | Work at one minute |
|---|---|---|---|
| 24 | 16–40 GB | default model (15.7 GB) on 32 GB; small model ≤ 12 GB or remote on 16 GB | one task, serial |
| 48 | 41–56 GB | default + Qwen4-35B | one task, serial + read-only investigators |
| 96 | 57–112 GB | + NemoChonk Nano + remote servers | 2 writers + investigators |
| 128+ | > 112 GB | all models | 3 writers + investigators, one writer per file set |

`00-tiers.md` defines the profiles: memory caps, model routing by difficulty,
and the rule that a profile never changes a verdict, only its speed.

## Order

Continuity first — a lot that loses work is worse than a lot that is slow:

1. `01-journal-and-compaction.md` — resume without losing what a stage learned.
2. `02-hindrance.md` — know *why* the loop is waiting, and wait only when it must.
3. `03-fleet.md` — several machines, one claim per task, big models where they fit.
4. `04-parallel-tasks.md` — parallel work beside the main task, writers never colliding.

Then the eyes and the face:

5. `05-vision.md` — the model sees screens, not only trees.
6. `06-screen-and-visual-tests.md` — launch programs, observe, diff screens.
7. `07-dashboard.md` — a local web view of the loop, read-only by default.
8. `10-notifications.md` — be told when a human is needed, and only then.

Then trust and speed:

9. `08-security-review.md` — a security pass per folder, before merge.
10. `09-auto-merge.md` — merge automatically only what is proven.
11. `11-bench.md` — a reference rate, then route by difficulty.
12. `12-agent-tools.md` — more tools for agents, all denied by default.

Last, the widest moves:

13. `13-windows-linux.md` — the same engine on Windows and Linux.
14. `14-remote-control.md` — start, pause and read Peer from anywhere, model stays local.

## Rules for every lot

- **Proof before claim.** A plan ends with a test that runs in `npm test`
  (or a bench number), not with a description of intent.
- **Priority: 48, then 96.** Every lot is proven first on profile 48 and
  profile 96. **Profile 24 stays correct** as the floor; bigger profiles
  add speed, never new behaviour that profile 24 cannot express.
- **No secret, no vendor.** Nothing leaves the machine except what the
  project file already sends (GitHub, the web search the user enabled).
- **One idea per commit**, tests green, then `peer sync`.
