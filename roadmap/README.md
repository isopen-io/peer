# Peer roadmap

One engine, every machine. The same Peer runs on a 32 GB Mac and on a fleet
of 128 GB machines; what changes is **how fast a result comes back**, never
what the result must prove. A check that passes on 32 GB passes on 128 GB;
a 128 GB machine simply does more of them at the same minute.

Each plan in this folder is one lot: what exists today (measured in the code),
the design, how it behaves on each tier, and the proof that it is done.
Plans are written in English, like the rest of the repository. Nothing here
is a promise: a lot is done when its proof runs green.

## The tiers

| Tier | Machine | Model in memory | Work at one minute |
|---|---|---|---|
| S | 32 GB, one Mac | one small model (default, 15.7 GB) | one task, serial |
| M | 48–64 GB, one Mac | one model up to ~35 GB | one task, serial, faster model on simple parts |
| L | 128 GB+, one or several machines | big model + parallel workers | several tasks, one writer per file set |

`00-tiers.md` defines the profiles: memory caps, model routing by difficulty,
and the rule that a tier never changes a verdict, only its speed.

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
- **Tier S stays correct.** Every lot is exercised on the smallest tier;
  bigger tiers add speed, never new behaviour that S cannot express.
- **No secret, no vendor.** Nothing leaves the machine except what the
  project file already sends (GitHub, the web search the user enabled).
- **One idea per commit**, tests green, then `peer sync`.
