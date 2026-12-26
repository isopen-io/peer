# 04 — Parallel tasks: work beside the main task, writers never colliding

## Goal

Several tasks at the same minute — without two writers ever touching the
same file, and without the main task ever starving.

## Written

- `limits.writers`, 1 by default on every machine, 3 at most, capped by the profile of the machine. The tiers below are
  what may be allowed, not what is done: one writer stays the rule until two are measured to be faster.
- Slots (`src/slots.mjs`): each has its lock, sandboxes, trees, build products and ports, a hundred apart. Slot 0 has
  the names and ports of before.
- Which tasks go together (`src/lanes.mjs`): asked before every step, from the zones and files of the plan. The later
  one waits, and `peer status` says for what.
- One model for all, which differs from point 4 below: with one served model at a time, another one for the parallel
  tasks would take it away from the main task. Tasks that need two models do not go together.
- Heat, battery and disk hold the other slots back first.

Proven with real processes, real git and simulated models on Linux: `test/parallel.test.mjs`.

Not proven: any gain of time, which "Done when" asks for. Checks still take turns through `build_lock`, and the model
server answers one request at a time by default. Neither the closed ports of macOS, nor the simulator, nor a real model
serving two tasks were tried.

### Investigators (point 2)

- `peer design`, `peer draft` and the new `peer review <branch>` go on beside the task under way (`src/beside.mjs`). They claim
  nothing, and work in a tree, sandboxes and notes of their own. `peer talk` already did.
- They never have the model changed: they use the one the task put in memory, whatever their step names, even once that task
  has ended. When the task changes it and cuts them, they start again, three times at most.
- They give way before each call: memory lent to a generator, a model about to change, heat, battery, disk, a server that does
  not answer. A call that has begun is not cut.
- None on profile 24, one at a time elsewhere, which differs from "unlimited" below: the server answers one request at a time.
- **A bench replay does not run beside a task: refused.** It writes code, plays every check for hours, and would measure the
  model of the task and a time that the task has lengthened. It waits its turn, as before.
- `peer review` reads the branches of the project only: the words of a fork never reach an agent.

`test/beside.test.mjs` plays them with a scripted model. Not proven: how much they slow the main task on a real machine.

## Today (measured)

- `loop` is strictly serial: one `turn` per project, one task at a time,
  `limits.open_prs: 8` caps open PRs.
- `src/host.mjs` `alone` PID lock serialises builds; acceptance drivers
  bind fixed ports (8130/8140/8150) — one driver per kind at a time.
- `checks.mjs` `judge` runs hidden checks on the merged tree; nothing
  shares a work tree between tasks.

## Design

1. **One writer per file set.** Parallelism is by *disjoint paths*:
   before claiming, a task declares its expected zones (`zonesOf` from
   `checks.mjs`); a second task may start only if its zones are disjoint
   from every running task's. Overlapping → it waits, named in status.
2. **Read-only investigators.** Bench replays, reviews and `peer design`
   may run beside the main task without claiming: they never write.
3. **Ports per task.** Acceptance drivers take a port from a pool
   (`PORTS` base + task slot), not a fixed port; `alone` becomes a
   per-zone lock, not a global one.
4. **Main task priority.** The oldest claimed task keeps the fast model;
   parallel tasks use the default model. Thermal pressure (see
   `02-hindrance.md`) sheds parallel tasks first.

## Tiers

- Profiles 24/48: parallelism = 1 writer (today's behaviour, unchanged).
- Profile 96: 2 writers + read-only investigators.
- Profile 128+: 3 writers + unlimited read-only investigators.

## Proof

- `test/parallel.test.mjs`: two tasks with disjoint zones run together;
  overlapping zones serialise; a port pool never double-binds.
- `peer status` shows each running task and its zones.

## Done when

On 96 GB+, two disjoint tasks finish in the time one used to take, and
`git log` shows no interleaved writes on the same file.
