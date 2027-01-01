# 25 — The graph: sequences and loops, seen, bounded and steered

## Goal

One description of a development, from the issues of a product to the attempts of a step, that the engine follows, that a
test proves before a task runs, and that a person sees and steers from the dashboard. `docs/engine/graph.md` is the definition.

## Written on 27 December 2026

1. **The graph** (`src/graph.mjs`, pure). `graphOf(flow)` draws what `src/pipeline.mjs` plays; `graphProblems` refuses a loop
   without a count, a step out of reach and a way around a judge; `ceilingOf` says the worst case.
2. **A loop that never ended** now stops: a check that fails only on the merged tree is corrected three times at most.
3. **Joined judges** (`join`). Several read one version, and the code gets one list.
4. **Planning again** (`restarts` on `plan`), off by default: it throws the tests and the code away.
5. **The issues** as a graph: circles are named, and the longest row of dependencies starts first.
6. **A person's way back** (`src/steer.mjs`, `peer back`, the dashboard). Never forward: no judge is skipped.
7. **The page** draws the way of a task with its counts, and what holds what among the issues.
8. **The fleet** (`src/interfaces/console/console-graph.mjs`, `templates/dashboard/way.js`). The same on an instance that this one follows: a link with
   `read` shows the graphs, one with `control` also sends a task back, and only for the repositories it names.

## Written on 28 December 2026

1. **One graph for any domain.** Five roles (start, make, judge, assemble, approve), branches that meet, `graphFrom`.
2. **Films and music** (`src/studio-graph.mjs`): the graph comes from the plan, is proved before anything is made, and
   `src/studio.mjs` stops if it leaves it. Each step counts its things, its seconds and its refusals.
3. **Limits by words, by settings, by size** (`src/shape.mjs`): read without a model, fixed with the task, each change a revision.
4. **The reading of the plan** (`spec`), before any test is written.
5. **The page and `peer graph`** show productions, and who asked for each limit.

Left, by what the literature suggests: a critic that says what to change in a refused picture or shot, instead of another
seed; a refused shot that has its key picture made again; files of generators asked for by a later step than the plan.

**An issue rewritten or closed under way** (`amended` in `src/pipeline.mjs`, `askedIn` in `src/shape.mjs`, `test/amend`). The
engine used to keep the text it read at the start, and a task taken up again was judged on the new text with the tests of
the former one.

**A message about work under way** (`src/change.mjs`, `test/change`). The model names the task, a program checks that it was
shown, Peer writes the line that says so, and the person accepts a whole text: never a second instruction beside the first,
which the judges would not read. The notes `hold.json` and `change.json` are looked for every 5 seconds during a session, which is
then ended like one that lasts too long. Left: measure how often the right task is named, on at least 30 labelled messages and
the default model; answer a message of the page beside the task, as the terminal does.

## Decisions

- One writer per task stays the rule. Only judges join, because they write nothing.
- `join` and planning again are off by default: the calculation shows cases where each costs more.
- The graph is data, proved before it is followed. Since 1 January 2027 the plan of a work chooses its steps (`src/route.mjs`): the fixed row had a study in Markdown stop at "no failing test", whatever it held. What the model chooses is read by a program, and a step changes only what comes after it, three times at most. What guards the merge is not its to choose.
- The page never writes a task: it leaves a note that the loop reads, so two writers never meet.

## Proof

`test/graph` (every accepted flow of more than a thousand is bounded), `test/steer` (the engine, with a scripted agent),
`test/shape` (limits), `test/studio-graph` (1500 plans), `test/dashboard`, `test/console*` (through a link too), and `test/graph-gains`, which holds the numbers of the page to the script. Seen in Chromium at 390 and
1280 px, light and dark, with invented data.

Not proven: any gain with a real model. `peer graph <issue>` measures the share of time spent in loops from the first real
task; two flows are compared with `peer bench` (`11-bench.md`).
