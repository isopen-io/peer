# Any work is a graph

Peer follows a graph, whatever it makes: a pull request, a film or a piece of music. A **node** is a step, a **move** goes from one to another. A step starts once every step before it is done: one after the other makes a **sequence**, several at once make **branches** that meet later. Moving back makes a **loop**, and somebody counts every loop.

A step has one of five roles. They do not depend on the domain:

| Role | Software | Film | Music | A domain you add |
|---|---|---|---|---|
| **Start** | claim the issue | you approve the plan | you approve the plan | what is asked |
| **Make** | plan, tests, code, media | voices, sounds, music, characters, key pictures, shots | takes, stems | the parts |
| **Judge** | reading of the plan, hidden checks, reviews, security, acceptance | listen, look | listen | who refuses a part |
| **Assemble** | merge, pull request | edit | master | put together and measured |
| **Approve** | you | you | you | you |

This graph is the way that is foreseen. [The mind](mind.md) of a work may leave it between two steps: what it writes is a graph too, proved like the first one.

What is made is always checked, by a program that measures it or by a judge that did not make it, and the end is always yours. A film is branches, since its voices do not wait for its pictures. Software is a row, since a task keeps one writer.

**What covers what.** The engine runs software, films, music, and any other work whose steps [its plan chose](../work/steps.md): a study, a procedure, a design. A program reads these steps, and the same proof applies before the first one is played.

For software, the same words describe three levels:

| Level | Nodes | Sequences | Loops |
|---|---|---|---|
| The product | its open issues | `Depends on: #12` | none allowed: issues that wait for each other are shown, and never start |
| The task | the steps of your [flow](../settings/peer-yaml.md#flow), and those Peer always plays | plan, test, code, judges, merge, acceptance, pull request | a refusal goes back to the code |
| The step | the attempts of the model | | try again, with what failed |

`peer graph` shows the graph of a project, `peer graph <issue>` the way one task went, `peer graph r3` or `peer graph <folder>` a film or a track, and the [dashboard](../settings/peer-yaml.md#dashboard) draws both.

## Why a graph

Peer already had steps in a row and corrections in loops. But each loop was written in its own place, so nobody could say whether all of them ended. One did not: when a check failed only after the merge, the task went back to its code without counting. Played with a scripted agent, that loop turned 23 times in 45 seconds and was still turning. It now stops after 3.

Written as data, the whole is checked **before** a task runs, and what the dashboard draws is what the engine follows.

## Media alone

What a task delivers decides which steps of your flow it is played by.

| It delivers | Sequence | A refusal goes to |
|---|---|---|
| software, with or without media | plan, (media), test, code, judges, merge, acceptance, pull request | the code |
| [media only](../settings/project.md#when-media-is-all-that-is-asked): images, videos, sounds | plan, assets, reviews, merge, acceptance, pull request | the plan |
| a [film or a track](../work/studio.md#to-the-repository) that you approved | assets, merge, pull request | nobody: it stops for you |

The counts are the same: `tries` of each judge, and 3 returns from the merge. The hidden checks leave with the code, since they are tests. What is proved below is proved for the three.

## The loops

A failure is corrected at the lowest level that can, and climbs only when that level has spent its tries.

| Loop | Goes to | At most | Setting |
|---|---|---|---|
| **Try** | the same step, with the error | 4 for the tests and the code, 3 for the plan | `tries` |
| **Back** | the code, with what a judge found | `tries` of that judge, minus one | `tries` |
| **Back to the plan** | the plan, with what its reader refuses, before any test | 2 when the plan is read | `loops.limits.spec` |
| **Back after the merge** | the code, or the hidden checks | 3 in the life of a task | `loops.limits.merge` |
| **Back from its specialist** | the code, with what it found and what the team wrote on the pull request | 1 to 6, by [effort](../work/specialist.md#effort) | `effort`, `loops.limits.specialist` |
| **Start again** | the code, from its proven tests, another way | 1, or 2 with [`sama`](../efforts/sama.md) | `restarts` on `code` |
| **Plan again** | the plan, told what every start ran into | 0, or 2 with `sama` | `restarts` on `plan` |
| **Sent back by the mind** | a step that was played, or the first of those that it writes, with its words | three in a row that change nothing, twelve that prove nothing new | [`decide`, `mind`](mind.md#what-ends-a-work) |
| **Sent back by you** | the plan, the tests or the code, with your words | as often as you like | `peer back`, or the dashboard |
| **The issue was rewritten** | the first step that read it: the plan, or the tests, or the code | each time its text changes | edit the issue |

Planning again throws away the tests and the code of the task, so it is off by default. To allow it once: `{ step: plan, agent: researcher, restarts: 1 }`.

What others deliver may also have a task judged again. Peer does not choose that, so it is not in the count of its own loops.

## Your limits

**In your words.** Say it in the request: "au plus 8 relectures de l'intégration ou de la spécification", "at most 2 tries for the code". Peer writes one line under its proposal, which you read before you accept:

    Loops: spec 8, merge 8

No model reads or writes that line: the same words always give the same limits. 8 reviews are 8 readings, so 7 corrections at most. In an issue, write the line yourself; the rest of its text is about your product and is not read as a limit. With `peer back`, the same words change the limits of a task under way. A number whose step is not clear is said, not guessed.

Names: `plan`, `spec` (the reading of the plan), `test`, `code`, `hidden`, `review`, `security`, `acceptance`, `merge` (the checks after the merge), `ci`, `specialist` (who reads the pull request), `moves` (others deliver in the same zones), and the steps of your flow. For a film: `voices`, `sounds`, `music`, `cast`, `pictures`, `shots`. For music: `takes`, `stems`.

**In general.** The [`loops`](../settings/peer-yaml.md#loops) section of `peer.yaml`, for the machine or for one project.

**By size.** From 8 criteria on, the plan is read by a fresh session before the tests, 3 times at most. A mistake found there costs a plan, not a code. The threshold is a choice, not a measure: `loops.large.from: 0` turns it off.

The words win over the size, and the size over the settings. Nothing goes over `loops.most` (20), and a limit that was cut is said.

**Changing, but stable.** The graph is that of your flow when the task starts, then that of its plan when it chose other steps, and it is proved with its limits each time. A step that makes something may change those that come after it, three times at most. Anything else is for a person, between two steps; each change is a numbered revision in the journal of the task, and is proved again. A step is never taken away under a task, and changing the settings does not touch what is under way.

A high limit is rarely worth it: in the [study](https://arxiv.org/abs/2607.05197) cited below, almost nothing was gained after 5 to 7 repairs.

## When the issue changes under way

Peer reads the issue again between two steps, and before each call that writes the plan, the tests or the code:

- **Rewritten**: the task goes back to the first step that read it. The former plan and code are kept in the folder of the task, the branch keeps its history, the counts start again and every judge reads again. So no code made for one text gets its verdict from the other.
- **Closed**, or no longer ready: the task stops and says why.
- **Only a box ticked, the layout, or a `Loops:` line**: nothing is thrown away.

Until its pull request is open. After that, one that would merge by itself is held and says so; for the others, `peer back <issue> code "<why>"` has the task done again from the new text. A call to the model that has begun ends first when the issue was edited on GitHub; it is cut when you change or stop the task [from a message](../work/requests.md#when-your-message-is-about-work-under-way). If GitHub does not answer, the task goes on with the text it last read.

## Judges that read together

By default each judge reads in turn, and the first refusal sends the task back at once. Give several of them the same `join`, and all read the same version before the code gets one list:

```yaml
  - { step: review, agent: reviewer, join: readers }
  - { step: api, kind: review, agent: reviewer, prompt: .peer/prompts/api.md, join: readers }
```

`hidden`, `review` and `security` steps that follow each other can join. They still take turns on the model: what is saved is a correction, not a wait. Only judges join, because they write nothing: a task keeps one writer.

## What is proved before a task runs

For any flow that `peer.yaml` accepts, `test/graph.test.mjs` builds more than a thousand of them and checks that:

1. every step can be reached, and leads to the pull request;
2. every loop holds a move that is counted, so it ends. With the efforts `max` and `sama`, a task that has used all of them may go through the graph again, by another way: each of these [rounds](../efforts/max.md#when-it-is-hard) is the same graph with the same proof, and how many there are is not counted;
3. no way to the pull request goes around the code, the merge or a judge. A judge with `when` may be skipped, only when no changed file concerns it;
4. everything that is made is judged or measured, and the last step is yours;
5. every move the engine makes by itself exists in the graph.

**With a mind, the whole way is not known before the work starts.** So the proof is in two halves. Each graph that it writes passes these five points before its first step is played. And the moves that leave a graph are its own acts, which [laws](mind.md#the-laws) refuse or count: a work has at most (1 + its ways of its own) × the longest way of its graph, in steps. `test/mind.test.mjs` plays 1,800 such works at each run, led by minds that are random, stubborn or hostile. Each one ends, and none delivers what is not proven.

`test/shape.test.mjs` asks the same of each limit, and `test/studio-graph.test.mjs` of 1500 plans of films and music. Before it makes anything, the studio also proves the graph of the very plan you approved, and stops if a step would come before what it needs.

A person or a mind can send a task back, never forward: no one skips a judge, from any screen.

With the default flow, the model is asked for code **104 times at most**: 2 starts, each visited once and 6 times back, then 12 returns from the merge, from the CI and from the specialist who reads the pull request, makes 26 visits of 4 tries. It is a ceiling, not a forecast. Your returns, those of the mind, and what others deliver, come on top.

## Which issue first

Among issues of the same rank (priority label, then milestone date), Peer takes the one that starts the longest row of dependencies. The others can wait without delaying the end; that one cannot.

## The gains

Three kinds of numbers, never mixed.

**Seen, by playing the engine with a scripted agent**

| | Before | Now |
|---|---:|---:|
| Corrections after a check that fails only on the merged tree | no end: 23 in 45 s, then cut | 3, then it stops and says why |
| Two reviews, one objection each | 8 calls, 2 corrections | joined: 6 calls, 1 correction |

**Calculated**, by `node docs/engine/graph-gains.mjs`. The probabilities are hypotheses, not measures: change them in the script. Here a correction leaves the fault in 20 % of cases and breaks something else in 5 %.

Two judges, in a row or joined. The last column says how much longer than a reading a correction must be for joining to pay:

| First version wrong for | calls in a row | calls joined | change | corrections in a row | corrections joined | worth it when a correction costs |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| neither | 3.00 | 3.00 | 0 % | 0.00 | 0.00 | never |
| 10 % each | 3.63 | 3.72 | +3 % | 0.25 | 0.24 | more than 8.5 readings |
| 30 % each | 4.85 | 4.95 | +2 % | 0.75 | 0.65 | more than 1.9 readings |
| 50 % each | 6.05 | 5.90 | −2 % | 1.24 | 0.97 | more than 0.4 readings |
| 80 % each | 7.78 | 6.81 | −12 % | 1.94 | 1.28 | anything |
| 80 %, then 10 % | 5.39 | 6.10 | +13 % | 1.13 | 1.04 | more than 9.0 readings |
| three judges, 30 % each | 7.44 | 7.54 | +1 % | 1.17 | 0.90 | more than 1.4 readings |

Joining always saves corrections, and saves calls only when judges refuse often. It costs more when only the first one refuses. This is why it is not the default: look at `peer graph <issue>` on a few tasks, and join judges that often refuse one after the other.

The same 8 tries, in one start or several, when a try succeeds 40 % of the time unless the start was a dead end:

| A start is a dead end | 1 start of 8 tries | 2 starts of 4 | 4 starts of 2 |
| --- | ---: | ---: | ---: |
| 0.0 % | 98.3 % | 98.3 % | 98.3 % |
| 10.0 % | 88.5 % | 95.3 % | 96.8 % |
| 30.0 % | 68.8 % | 84.7 % | 90.7 % |
| 50.0 % | 49.2 % | 68.1 % | 78.6 % |

Tries spent in the same dead end are lost. Starting again, then planning again, is worth more than trying longer. The starts are taken as independent, which flatters them: the same model may repeat its mistake.

Eight issues, four free and four in a row, one turn each:

| Writers | turns, oldest first | turns, longest row first |
| --- | ---: | ---: |
| 1 | 8 | 8 |
| 2 | 6 | 4 |
| 3 | 5 | 4 |

With one writer, the usual case on one machine, the order saves nothing in total: it only opens the way sooner.

**Not known yet**: the gain in success rate or in hours with a real model. Nothing here was played with one. Each task now records its moves and seconds, so `peer graph <issue>` gives the share of time spent on steps played again, and `peer bench` compares two flows on your own issues.

## What others found

Read on 27 and 28 December 2026. All are preprints, on other models and other work than yours.

| Finding | Source | What Peer does with it |
|---|---|---|
| Try, repair, then plan again as separate levels, over a graph fixed before it runs. A position, without measures | [Hu, 2604.11378](https://arxiv.org/abs/2604.11378) | the levels above |
| A repair that resets its counters may never end; checks before running can prove the bound | [Bhardwaj et al., 2609.27871](https://arxiv.org/abs/2609.27871) | counters are kept for the life of a task or of a start |
| The first 3 or 4 repairs bring most of the gain, almost none after 5 to 7 | [Reichmann et al., 2607.05197](https://arxiv.org/abs/2607.05197) | 3 and 4 tries, then another start |
| 5 of 18 published workflows had a structural fault that a static check finds | [Agentproof, 2603.20356](https://arxiv.org/abs/2603.20356) | the proof before running |
| Loops chosen by the model helped on one task (58.2 % against 33.8 %) and hurt on another (at best 71.5 % against 82.5 %), for 125 to 290 % more tokens | [Gharzeddine and Saab, 2604.22820](https://arxiv.org/abs/2604.22820) | the model that leads may leave the graph, and each time is counted. `decide: flow` keeps to it: compare the two on your own work |
| Splitting the writing without care for what belongs together was no faster on one benchmark, and cost 44 % more | [Yang et al., 2606.00953](https://arxiv.org/abs/2606.00953) | one writer per task |
| Graphs that are fixed before the work, against graphs chosen or edited for one run; the template, the graph of a run and its trace are three things | [Yue et al., survey, 2603.22386](https://arxiv.org/abs/2603.22386) | the flow, the graph of a task with its limits, and its journal |
| A film made by following what each shot depends on: as consistent as one shot after the other, in 405 s against 835 s. More than two candidates for a picture did not help | [ViMax, 2606.07649](https://arxiv.org/abs/2606.07649) | branches that meet; Peer keeps the first good one |
| Only the moves that go back have a budget, 3 each | [Hollywood Town, 2510.22431](https://arxiv.org/abs/2510.22431) | the same rule for software, films and music |
| A declared graph with cycles, which unfolds into a history without any | [WeaveMX, 2611.35783](https://arxiv.org/abs/2611.35783) | the graph, and the journal of its moves |

**Where Peer is behind.** A refused picture or shot is made again with another seed and the same words; systems such as [VOL-Agent](https://arxiv.org/abs/2611.23950) let a critic say what to change, and scored higher that way than by picking the best of six (4.206 against 4.005 out of 5, judged by a model). A refused shot never has its key picture made again. Neither is written yet.

## Limits

- For software the graph is a row with loops: a flow has one `code` step, and branches that write are refused on purpose.
- The branches of a film do not wait for each other, but Peer still plays them one at a time: one machine holds one heavy model.
- The reading of the plan has not been played with a real model: nobody knows yet what it saves.
- The proof is about the moves, not about the work: a judge can still accept a bad change. That is what the hidden checks, your CI and you are for.
- A dependency is what an issue says in `Depends on`. Peer does not guess the others.
