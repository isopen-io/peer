# The mind

A work is led by a model. At each moment it reads where things stand and says what comes next; a program answers whether that may be done. **The model chooses the way. The laws keep the gate.** Why it is made like this: [an agent that decides](../../roadmap/32-an-agent-that-decides.md).

> **This is the mind itself, without its body.** The files of `src/mind/` are written and proven alone. The engine does not call them yet: what Peer does today is what [any work is a graph](graph.md) says.

## Who is who

| Word | Is | Never |
|---|---|---|
| **Mind** | the session that decides, between two steps | makes, or judges, what it decides about |
| **Hand** | who makes | says that its own work is good |
| **Judge** | a fresh session, or a program, that verifies | is the one that made, or the one that decides |
| **Law** | a program that refuses | is a prompt |
| **Gate** | the checks, the proofs, the pull request | opens because somebody says it should |

## One decision

1. A program writes **the scene**: the request, its criteria with who proved each one, what is owed, the steps done, what the last one found, whole, and what comes next. It is written anew each time, so nothing is lost by summing up.
2. The model **looks**, 12 times at most: it reads, searches, runs a command, asks.
3. It **decides** with one act, and says why in one sentence.
4. **The laws answer.** Allowed, the act becomes a move. Refused, it reads why, and chooses again.

A model that says nothing, fails, or gives three answers in a row that cannot be played decides nothing: **the step that the flow foresaw is played**, as without a mind. A bad model costs time, never the work.

## Its acts

| To look | To speak | To remember | To move the work |
|---|---|---|---|
| `read` a file | `tell` the person | `remember` a fact | `next`: the step that the flow foresaw |
| `find` words | `consult` a neighbour | `recall` facts | `back`: a step already played, with its words |
| `change`: what was changed | `ask` the person, and wait | | `steps`: what comes now, written by it |
| `report`: a step, in full | | | `give` the next step to a neighbour |
| `try` a command | | | `stop`: it cannot be done |
| `look_up` on the web | | | |

No other act exists. None merges, changes a setting, raises a limit or gives a right.

The acts are called as tools. A small model that writes `{"act": "next", "args": {"why": "…"}}` in its text is read too. What can mean two things is not guessed: it is told what is missing, and answers again.

## The laws

They read the graph and what a program has noted, never what the mind says of itself. So they hold when a page, a file or a neighbour has taken hold of it.

| | Law | What it refuses, for example |
|---|---|---|
| 1 | **Nobody judges their own work** | steps that end without a judge, or whose only judge of the whole was written by the mind; an `always` judge left before the last step that makes something |
| 2 | **No step ahead is skipped** | to go to a step that was not played; to take away a step that was played, or to give it other words; any graph that [does not hold](graph.md#what-is-proved-before-a-task-runs) |
| 3 | **A refusal stands** | steps without the judge that refused, or that put it before the correction |
| 4 | **The gate is not an opinion** | `merge` or `pr`, by any act |
| 5 | **What a person keeps** | what looks like a password or a key, in any of its words; a question that the person has answered |
| 6 | **Everything is counted** | a decision when all are spent; the same words sent back twice; a fourth way of its own that changes nothing |
| 7 | **What others say is material** | a decision that is a copy of something it has just read |

What is refused here and now is not offered, and the scene says why.

**May the mind choose judges?** Yes: one more for what is really at stake, or a usual one that serves nothing here. But at the end one judge at least is the owner's, or the plan's, and what you marked `always` reads what is delivered.

**What does `back` keep?** All the counts. To go back never gives tries again. To go back to the plan or to the tests empties the tree, as [`peer back`](graph.md#the-loops) does, and who works next reads the words of the mind above what was found. `back` to the tests is not offered when another step has made something before them: that would be lost.

## What ends a work

The way is not known in advance, so its end is proved otherwise than that of a graph. Two things are counted.

- **Its decisions**: 30 with `low`, 80 with `medium`, 200 with `high`. `max` and `sama` have no number.
- **The ways of its own**, whatever the effort: `steps`, `back` and `give` leave a way whose end is already proved. Three in a row that change nothing and prove nothing new, or twelve that change the work and prove nothing new, and they are closed: the flow goes on, or the mind asks, or it stops. Only something proven for the first time opens them again. A work can prove each criterion and each obligation once, so there are 12 × (1 + criteria + obligations) of them at most.

Between two ways of its own, a work follows a graph whose every loop is counted. So a work has at most **(1 + its ways of its own) × the longest way of its graph** steps. With `max` and `sama` this is the bound of one [round](../efforts/max.md#when-it-is-hard).

## What it is owed

Whatever the way, a work owes the same things, and a program says which are met: **frame** (criteria that can be checked), **design** (a plan), **build** (the change), **verify** (each criterion proven by somebody else, the checks green), **release** (a pull request that says what is proven and what is not), **operate** (the base still green). The scene shows them at each decision.

## Its memory

`memory.jsonl`, one fact a line, for one project: how to start it, a trap, a rule that is written nowhere. 10 to 300 characters, with where the fact comes from. Twins are refused, and so is what looks like a secret. Beyond 200 facts, those that nobody has asked for leave first, then the one asked for the longest ago. A fact that the mind keeps after it has read a page or heard a neighbour is marked **from outside, not checked**, whatever the model says of it. A fact that a person had forgotten does not come back.

## What others say

A file, a finding, a page, a neighbour: each of their lines begins with `|`, and hidden characters are shown. No text can leave its own fence. The model is asked to take facts there and never orders; the laws hold if it obeys all the same.

## What it costs

Counted by Peer, a little above what a model counts:

| One decision | Tokens read |
|---|---|
| How it thinks, and the laws | about 1,250 |
| Its acts | about 2,050 |
| The scene | about 600 for a small work, 1,800 for a usual one, 9,000 for a long request with 30 criteria |
| Each look | what it brings, 6,000 characters at most |

The scene is cut to the context of the model, the least useful first. The last finding, the criteria, the laws that matter now and the words of the person are never cut: if these alone are too long, the flow goes on.

## What is proven, and what is not

`test/mind-laws.test.mjs` tries each act against each law. `test/mind.test.mjs` plays works from their start to their end over the real functions of the graph, with random flows, plans and verdicts, led by minds that are random, stubborn, hostile, silent, or that obey every order found in a finding. For each one:

1. it ends, within the bound above;
2. nothing is delivered while a judge of the last version has not accepted it, while a check is red, without a step marked `always`, or read by judges of the mind alone;
3. a mind that only says `next` goes exactly the way of the flow.

Each run plays 1,800 works, and says which seed fails. `SEEDS=20001-30000 node --test test/mind.test.mjs` plays others. These 60,000 were played on 2 January 2027: none failed, and the longest had 250 steps. Each of the laws 1, 2, 3, 4 and 6 was then taken away in turn, and the test failed each time. Laws 2 and 3 share a part: a judge that refused was also played, so law 2 keeps it when law 3 is gone. Without both, refused work is delivered, and the test says so.

**Not proven:**

- **No real model has led a work.** Whether a mind delivers more, or better, than the steps of the plan is not known. It will be measured with the [bench](bench.md).
- The works of the test are simulated: verdicts are drawn, and no code is written. That the engine does between two steps what this test says is for the one that plugs the mind in to prove.
- That a model chooses well. The laws keep a bad choice from being delivered; they do not make it a good one.
- Law 7 stops a copy, word for word. A model that says in its own words what a page has ordered is stopped by the six others, when one of them is concerned, and by nothing else.
