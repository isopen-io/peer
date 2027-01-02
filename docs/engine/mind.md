# The mind

A work is led by a model. At each moment it reads where things stand and says what comes next; a program answers whether that may be done. **The model chooses the way. The laws keep the gate.** Why it is made like this: [an agent that decides](../../roadmap/32-an-agent-that-decides.md).

It is on by default. `decide: flow` in `peer.yaml` turns it off: the steps then follow each other as [the graph](graph.md) says.

> **No real model has led a work yet.** All of this was proven with scripted agents, and with a server that answers what a test wants. Whether a mind delivers more than the flow is not known.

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

**When it is asked.** After each step, and when a step has used all its tries: there the work used to end. It is not asked where there is nothing to choose: for the claim at the start, for the pull request at the end, for files that a step has asked for and that come back to it, nor for [a film or a track](../work/studio.md) that you approved.

**An interruption loses nothing.** A decision is written before it is played. Cut before, it is asked again; cut after, it is played once, without asking again.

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

What these acts can reach:

- `read`, `find` and `change` read **the last commit of the work**, never the folder: no link is followed, and nothing of `.git`, of Peer or of this computer is there.
- `report` gives what a step said and the end of its log. Of the [hidden checks](../settings/peer-yaml.md#flow) it says what they verify, never their text: whoever leads would tell it to whoever writes the code.
- `try` runs in the sandbox of the checks, 5 minutes at most. The files of the repository come back as they were. What git ignores stays, such as a build folder: the checks of the merged tree start from nothing.
- `look_up` is one question to the session that [reads the web](../efforts/research.md), with its limits: nobody else gets the answer.
- `consult` asks [another Peer, or an agent of somebody else](../work/team.md). That agent is told the name of the project only when you named this repository for it.
- `give` has the next step made by [a neighbour](../work/team.md), in the files that the mind names, when one that takes work is there and this step makes something. What it delivers is proven again here, and the work goes on at its next step. What nobody takes comes back: the mind reads why, and decides again.

The acts are called as tools. A small model that writes `{"act": "next", "args": {"why": "…"}}` in its text is read too. What can mean two things is not guessed: it is told what is missing, and answers again.

## You and the mind

```bash
peer mind 42                                    # each decision: after what, what it looked at, what it chose and why, what was refused, what it cost
peer tell 42 "the export must keep the prices"  # read before its next decision, and answered
peer memory                                     # what it remembers of the project
peer memory forget 3                            # gone for good
```

`peer status` and `peer graph 42` say who chose each move: the mind, or the flow when nobody answered.

**A word is not an order that goes around a law.** After `peer tell`, what was refused stays refused. What must be done whatever the mind thinks is [`peer back`](graph.md#the-loops), `peer hold`, or a new text of the issue. Your words start the hours and the counts of the mind again, as they do with `peer back`. A session at work is not cut for them. On a task that stopped, they start it again, unless it waits for an approval or you stopped it yourself. From the page and from [a phone](../interfaces/remote.md), `tell` takes the right `control`, as sending back does on the page.

**When it asks**, the task waits with the question and the answers that it found, the best one first. `peer tell` answers. `peer retry` without a word leaves the choice to it. The same question is not asked twice. With `questions: decide`, or the effort `sama`, it is told to ask only about security, personal data, money and what cannot be undone.

## The mind of a goal

With [`sama`](../efforts/sama.md), a goal is cut in pieces, each with a mind of its own. The goal has one too: same model, same conversation, same seven laws, and other acts. It does not lead the steps of a piece. **It says who makes what.**

| To look | To speak | To remember | To move the goal |
|---|---|---|---|
| `read`, `find` in the base branch | `tell` the person | `remember`, `recall` | `next`: the program does what it foresaw |
| `report`: a piece, in full | `ask` the person | | `give` a piece to a neighbour that it names |
| | | | `take_back` a piece: it is made here |
| | | | `answer` what a neighbour asks |
| | | | `cut_again`: a piece that is badly cut is set aside, and the next look cuts again what it was for |
| | | | `stop`: the goal cannot be reached |

**When it is asked.** When a piece has failed or stopped, a neighbour asks, refuses, is gone or delivered what was refused here, or you spoke; and, when a neighbour is free and a piece could go to it, after pieces were opened or delivered. It is asked again after each of its acts, until it says `next`. In a project whose `team.give` is empty it is asked about failures and your words only.

**What is refused to it**, by programs: a piece that waits for another, or that shares files with what is under way; an answer to a neighbour that does not say which criterion, file or words of yours it comes from, or whose file does not exist; to cut again what you refused; a secret, in any of its words; a question that you have answered. `give`, `take_back` and `cut_again` are [ways of its own](#what-ends-a-work): three in a row that change nothing close them until a piece is delivered or a criterion reached.

It changes no criterion, and no act says that the goal is reached: a fresh session looks at it once every piece has ended, as before.

**Without an answer**, the program goes on as it does without a mind: it shares the pieces that stand alone, and a question of a neighbour goes to you.

Its question does not stop the goal: the pieces go on, and `peer status` shows it. `peer tell r1 "…"` answers. `peer mind r1` shows each decision.

## Its model

`use: { mind: … }` names it, here or [elsewhere](../settings/clouds.md), or several: the next one is asked when the one before does not answer. Without it, the model that writes decides too. When a step has just used another model of this machine, that one decides: a machine holds one large model at a time, and no decision is worth changing it twice.

```yaml
decide: model                  # model · flow: for the machine, or for one project
use: { mind: default }         # which one; without this line, the one that writes
mind:                          # for the machine
  acts: { low: 30, medium: 80, high: 200 }   # decisions of one work; "max" and "sama" have no number
  looks: 12                    # how often it may look before one decision
```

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
| Each look | what it brings: 6,000 characters at most, and up to 24,000 for a model with a large context |

The scene is cut to the context of the model, the least useful first. The last finding, the criteria, the laws that matter now and the words of the person are never cut: if these alone are too long, the flow goes on.

## What the journal holds

One event `decided` for each decision, in `journal.jsonl` beside the task:

```js
{ after: 'review',            // the step that had just ended
  act: 'back',                // next, steps, back, give, ask or stop; for a goal, also take_back, answer and cut_again
  why: 'the plan never speaks of negative numbers',   // null when nobody decided
  to: 'plan',                 // the step that is played now; null when the work waits or ends there
  steps: null,                // with `steps`: the names of those that it wrote, in order
  refused: [{ act: 'back', why: 'the gate is not an opinion…', law: 4 }],   // law: null when its form was wrong
  seen: ['read src/double.mjs', 'try node --test (gave nothing)'],          // each look, in 160 characters
  reflex: null,               // why nobody decided: the flow went on, and `act` is 'next'
  model: 'default',           // its name in the catalogue; null when none was asked
  tokens: { in: 4120, out: 96 }, seconds: 9 }
```

For a goal, the event also has `goal: true`, `piece`, the piece it is about, and `who`, the neighbour; `after` says in words what had happened, and `act` is one of the acts of a goal.

And one event `said` for each word: `{ by: 'person' | 'mind' | 'peer', words }`, with `asks: true` and `options: […]` when it is a question to you. `peer` is what Peer itself told it: that no answer came.

The task keeps `chosen: { by: 'mind' | 'flow', act, why, to }`, its last move, and `stopped: { course: 'ask', question, options, reason }` while it waits for you. `scene.md`, beside it, is what the mind read last.

## What is proven, and what is not

`test/mind-laws.test.mjs` tries each act against each law. `test/mind.test.mjs` plays works from their start to their end over the real functions of the graph, with random flows, plans and verdicts, led by minds that are random, stubborn, hostile, silent, or that obey every order found in a finding. For each one:

1. it ends, within the bound above;
2. nothing is delivered while a judge of the last version has not accepted it, while a check is red, without a step marked `always`, or read by judges of the mind alone;
3. a mind that only says `next` goes exactly the way of the flow.

Each run plays 1,800 works, and says which seed fails. `SEEDS=20001-30000 node --test test/mind.test.mjs` plays others. These 60,000 were played on 2 January 2027: none failed, and the longest had 250 steps. Each of the laws 1, 2, 3, 4 and 6 was then taken away in turn, and the test failed each time. Laws 2 and 3 share a part: a judge that refused was also played, so law 2 keeps it when law 3 is gone. Without both, refused work is delivered, and the test says so.

Those works are simulated. `test/mind-engine.test.mjs` plays the engine itself: a real tree, real checks, a real journal, agents that are scripts, and a server that answers in the two languages of the providers. There a mind adds a judge; goes back to the plan after two refusals of the code; asks, waits and is answered; is refused three times; falls silent; is cut in the middle, before and after its decision; finds another way for a step that has used all its tries; reads your words; looks on the web and asks an agent; and obeys a finding that orders it to merge, which changes nothing. A judge that never agrees and a mind that never gives up still end. With `max`, ways that prove nothing lead to [the difficulty seen again](../efforts/max.md#when-it-is-hard).

The mind of a goal is tried in the same way. `test/mind-goal.test.mjs` holds each of its acts against its laws. `test/team-goal.test.mjs` and `test/team-cuts.test.mjs` play it with two and three real Peers on one machine, whose sessions are scripts: it gives two pieces to two neighbours, answers a question from a criterion, passes another one to the person and their words to the neighbour, takes back a piece from a neighbour that is gone, has one cut again, stops, goes on with the words of the person, and is killed before each thing that it writes: each decision is played once.

**Not proven:**

- **No real model has led a work**, nor a goal. Whether a mind delivers more, or better, than the steps of the plan is not known. It will be measured with the [bench](bench.md), `decide: model` next to `decide: flow`.
- No real provider was asked, and no mind has worked on a Mac.
- A criterion is linked to what a judge or a hidden check says by their words: most of them have to be the same. A judge that says it otherwise proves it only by accepting the whole.
- That a model chooses well. The laws keep a bad choice from being delivered; they do not make it a good one.
- Law 7 stops a copy, word for word. A model that says in its own words what a page has ordered is stopped by the six others, when one of them is concerned, and by nothing else.
