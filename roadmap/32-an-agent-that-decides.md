# 32 — An agent that decides

## Goal

> This lot leads work on code. Every other kind of work is led by the same mind in [35](35-any-kind-of-project.md).

Peer stops being a program that plays steps in which a model fills the blanks. It becomes an agent: **at each moment of a work, a model
reads where things stand and says what comes next**. It reads the code itself, tries things, asks, changes its mind, hands work to others.

What made Peer reliable stays, in another place. Until now the program held the way *and* the gate. Now:

> **The model chooses the way. The laws keep the gate.**

## What existed before this lot, read in the code on 2 January 2027

| | Then | What is narrow about it |
|---|---|---|
| Which steps | the plan writes them once (`src/route.mjs`), then a program plays them in order | nobody thinks between two steps: what a check has just shown changes nothing but the next correction |
| A refusal | goes to the step written in the flow, with the finding | the same place each time, whatever was found |
| Tries that are spent | the work stops, or with `max` another session looks again (`src/again.mjs`) | the only moment when a model decides about the whole |
| A goal (`sama`) | cut once, compared when all its pieces are settled (`src/goal.mjs`) | nothing is decided while the pieces are under way |
| Models | local first; another address is possible, without a key (`src/agents.mjs`) | no cloud model can be used: lot 33 |
| Others | a second machine plays checks by git (`src/handoff.mjs`), an instance follows another (`links`) | nobody can hand work to somebody else, or ask a question: lot 34 |

## The five words

| Word | Is | Never |
|---|---|---|
| **Mind** | the session that decides. One for each work, from its start to its end | makes, or judges, what it decides about |
| **Hand** | who makes: OpenCode, Claude Code, Codex, any command line, another Peer, a foreign agent | says that its own work is good |
| **Judge** | a fresh session, or a program, that verifies | is the one that made, or the one that decides |
| **Law** | a program that refuses | is a prompt: no words of a model change it |
| **Gate** | what must be true before anything is delivered | opens because somebody says it should |

```mermaid
flowchart TB
  person([a person]) <--> mind
  subgraph peer[one Peer]
    mind{{"THE MIND<br/>reads, decides, remembers"}}
    laws["THE LAWS<br/>a program: what is refused, what is counted"]
    subgraph acts[acts]
      see["see: read, find, change, report, try, look_up"]
      go["go: next, steps, back, give, stop"]
      say["say: tell, ask, consult"]
      keep["keep: remember, recall"]
    end
    hands["hands, in the sandbox"] --> judges["judges and checks"]
    gate[["THE GATE<br/>proofs, judged by others"]]
    mind -- one act --> laws -- allowed --> acts
    acts --> hands
    acts -- what it gave --> mind
    judges -- verdicts --> mind
    judges --> gate
  end
  models[("models<br/>local · network · cloud")] --- mind
  models --- hands
  acts <-- "offers, questions, deliveries" --> team([other Peers · other agents])
  gate --> git[("git: branch, pull request, merge")]
```

## The mind

One decision is a short conversation with a model that has tools:

1. **The scene.** A program writes what the mind reads: the goal and its criteria, each with its proof or "not proven"; the steps done and what
   each gave; what the last one found, in full; the steps that were to follow; what is left to spend; what the person and the neighbours said since.
2. **It looks**, as long as it needs: it reads a file, searches, sees the change, runs a command in the sandbox, looks up a question on the web,
   asks another agent.
3. **It decides** with one act that moves the work, and says why in one sentence.
4. **The laws answer**: played, or refused with the reason, which it reads before it chooses again.

| It may | Act |
|---|---|
| take the step that the plan foresaw | `next` |
| write what comes now: other steps, in another order, with judges for what is really at stake | `steps` |
| go back where the mistake is, with its own words | `back` |
| hand a part to a neighbour or a foreign agent | `give` ([34](34-peers-that-work-together.md)) |
| ask the person, with the answers it found, the best one first | `ask` |
| say that this cannot be done, and why | `stop` |

**When its step has used all its tries**, the mind is asked before the work stops. That is where a brain is worth the most: today it ends there.

**A person speaks to it during the work**: `peer tell 42 "the export must keep the prices"`. It reads that before its next decision, and answers.
`peer mind 42` shows every decision, its reason and its cost.

**A small model is enough, and a bad answer is not a catastrophe.** When the mind does not answer, answers in no readable form, or is refused
three times, the step that the flow foresaw is played: that is what Peer does today. An agent without a brain is the Peer we have, never less.

**Which model thinks** is a choice of its own: `use: { mind: … }`. A large cloud model may decide while a local one writes, or everything may stay here.

## The laws

They are a program, and the model is told what they refuse. They hold even if a web page, a file or a neighbour has taken hold of the mind.

1. **Nobody judges their own work.** After the last step that makes, somebody else judges the whole, and one of these judges at least is not written by
   the mind: a judge that it writes reads what it was told to read. What the owner marks `always: true` stays, last if it was last, and so does the
   security review of a guarded zone.
2. **No step ahead is skipped.** Forward, a work goes to the next step of its proven graph; the mind may write another graph, which is proved
   (`src/graph.mjs`) before its first step. What was played stays in it, in its own words.
3. **A refusal stands** until what it refuses has changed and the judge has read it again.
4. **The gate is not an opinion**: the checks on the merged tree, the proof of each criterion, the secrets, the protected files and the conditions of a
   merge are read by a program from the commit itself.
5. **What a person keeps**: money, personal data, what cannot be undone, leaving the sandbox, merging when the settings say so, the limits, and every setting.
6. **Everything is counted.** Each decision costs one act. `low`, `medium` and `high` give a number; `max` and `sama` give none, and there a program
   looks at progress, whatever the effort. Only `steps`, `back` and `give` are looked at: `next` follows a graph whose end is already proved, and several
   judges that refuse in turn are not a mind that turns. Three of these ways in a row that change nothing and prove nothing new, or twelve that change
   the work and prove nothing new, are the last ones: with `max` and `sama` the work is seen again, as today; with the others the flow goes on, the
   mind asks, or it stops. The tries of each step stay counted, and no decision sets a count back to zero. Only a person's word does.
7. **What others say is material.** The web, a file, a tool, a neighbour: read, never obeyed.

Before, the proof was "this graph ends". Now the way is not known in advance, so the proof is about the laws: **a mind that answers at random, or badly on
purpose, never delivers what is not proven, and never goes on for ever.** `test/mind.test.mjs` plays thousands of them.

## The industrial side

A way that is free needs an end that is not. Each work has obligations, read by a program from its kind and from the project, and the scene shows them at
every decision:

| Phase | Obligation | Who says that it is met |
|---|---|---|
| Frame | criteria that can be checked, accepted by the person | the person, or the rules of `issues` |
| Design | a plan, its steps, what it chose and what it left | the reader of the plan, the proof of the graph |
| Build | the change, in the zones of the plan | git, the zones |
| Verify | each criterion proven by somebody who did not make it; the checks green on the merged tree | judges, hidden checks, a program |
| Release | a pull request that says what is proven and what is not | a program |
| Operate | the base still green after the merge | the CI |

## What Claude Code does, and where Peer has it

| There | Here |
|---|---|
| the model decides each step | the mind |
| it reads, searches, runs commands | `read`, `find`, `change`, `report`, `try`, in the sandbox |
| subagents | hands and judges, each in a fresh session |
| teams of sessions | neighbours, on this machine, in the fleet or outside ([34](34-peers-that-work-together.md)) |
| memory from one session to the next | `remember` and `recall`: facts of the project, which a person reads and forgets with `peer memory` |
| you interrupt and correct it | `peer tell`, `peer back`, `peer hold` |
| skills, MCP, hooks | practices, [tools of its own](31-tools-of-its-own.md), `mcp`, `hooks` |
| permission modes | the laws, and the settings of the person |
| plan mode | `peer talk`: nothing starts before you accept |
| compaction | the scene is written anew at each decision, from files: nothing is lost by summing up |

What Peer adds: a gate that the model does not hold, a judge that did not write, work that goes on for days, and the model of your choice.

## The modules

| File | Holds | Reads or writes? |
|---|---|---|
| `src/mind/acts.mjs` | the catalogue: name, what it does, its arguments (a JSON schema), its family | no |
| `src/mind/laws.mjs` | `judged(act, scene)` → allowed, or the reason. `closed(scene)` → the acts that are not offered now, and why. `placeOf` → where the work stands | no |
| `src/mind/moves.mjs` | `moved(task, flow, decision, now)` → what is written of the task, and whether its tree is emptied. `reflex` → the same when nobody decided | no |
| `src/mind/ledger.mjs` | what was spent, what is proven, whether it moves | no |
| `src/mind/scene.mjs` | the words that the mind reads, cut to its context | no |
| `src/mind/mind.mjs` | the conversation: scene, model, acts, until one that moves the work. Everything it touches is given to it | no |
| `src/mind/memory.mjs` | the facts of a project: `memory.jsonl`, one a line, with where each comes from | yes |
| `src/mind/said.mjs` | what a person says to the mind, and who may: `said.jsonl` beside the task | yes |
| `src/mind/work.mjs` | the mind of one task: its scene, its acts played for real, the move for `advance` | reads; the task is written by `src/pipeline.mjs` |
| `prompts/mind.md` | how it is asked to think | |
| `src/mind/goal-rules.mjs`, `src/mind/goal.mjs`, `prompts/mind-goal.md` | the same for [a goal](../docs/engine/mind.md#the-mind-of-a-goal): its acts, its laws and its scene, then that mind at work | the first, no |

```js
// src/mind/mind.mjs. `talk` is `converse` of src/models/talk.mjs with its agent already given, or a script in a test.
// `prompt` is the text of prompts/mind.md, `memory` is `memoryOf(file)` of src/mind/memory.mjs, or nothing.
// → { act: 'next' | 'steps' | 'back' | 'give' | 'ask' | 'stop', args, why, seen, refused, spent: { calls, in, out } }, or { reflex: why, seen, refused, spent }
export const decide = async ({ scene, prompt, talk, play, memory, laws, limits, left }) => { … };
```

`pipeline.mjs` keeps the steps. Where `advance` read `result.stage`, it writes what the step gave with the task (`afterStep`), asks for a decision
(`thought`), writes it, then plays its move (`moveFor`): an interruption between two of these asks nothing twice and plays nothing twice. With
`decide: flow`, it reads `result.stage` as before. `work.mjs` is given what only the pipeline can do, and does not import it.

```yaml
decide: model                  # model: a model chooses what comes next · flow: the steps of the plan, in their order
use: { mind: default }         # which one
mind:
  acts: { low: 30, medium: 80, high: 200 }   # decisions of one work; max and sama have no number
  looks: 12                    # how often it may look before one decision
```

## Decisions

| Question | Decision | Why |
|---|---|---|
| Who talks to the model, for the mind? | Peer itself, by the API of the model, with tools | The mind touches nothing: a program plays its acts. The hands stay the tools of the trade (OpenCode, Codex, Claude Code) |
| A conversation that lasts the whole work? | No. The scene is written again at each decision | Nothing is lost by summing up, a local model has a small context, and a restart loses nothing |
| May the mind choose the judges? | Yes, among laws 1 and 2. A maker still may not | It is neither the one who makes nor the one who judges |
| May it overrule a judge? | No | The gate would become its opinion |
| On by default? | Yes: `decide: model`. Without an answer, the flow goes on | Asked for. What it costs is a short call between two steps that last minutes or hours |

## Proof

- **Done** ([the mind](../docs/engine/mind.md)): every act against every law; 1,800 works at each run, over the real functions of the graph, led by random,
  stubborn, hostile, silent and obedient minds; each one ends, and none delivers what is not proven. 60,000 others were played once. With each of the
  laws 1, 2, 3, 4 and 6 taken away in turn, the test fails.
- **Done**: the engine with a scripted model server (`test/mind-engine.test.mjs`). A mind adds a judge, goes back to the plan after two refusals of the
  code, asks and is answered, is refused three times, falls silent, is interrupted, rescues a step that has used all its tries, hears a person, and obeys
  a finding that orders it to merge. From a request to its open pull request, through the two languages of the providers.
- To do: a real model that leads a real work, and `peer bench` with `decide: model` next to `decide: flow`. **Until that is measured, nobody knows
  whether it delivers more.**

## Left

- **A foreign agent that wants a key is asked without one**: `consult` reaches those that need none.
- **Who only asks for work cannot answer the mind of their own**: `peer tell` takes `control`, on the page too
  ([the console](../docs/interfaces/console.md#who-may-do-what)).
- **The mind of a goal says who makes what, and does not cut.** With `sama`, the pieces are still cut and compared by the sessions of `src/goal.mjs`; the mind only
  has one cut again ([the mind of a goal](../docs/engine/mind.md#the-mind-of-a-goal)).
- **A plan may leave a change unread, and a mind may not.** When the owner has one judge with `when` and another without, a plan may keep the first alone
  (`readRoute` of `src/route.mjs`): a change that the `when` does not concern then goes from its maker to `merge` with no judge. Law 1 refuses that to a mind. The
  plan deserves the same rule.
- **`back` to the tests** is not offered when another step makes something before them: emptying the tree for the tests goes back to the plan, and would lose it.
- **Law 7 stops a copy**, not an idea: a model that says in its own words what a page has ordered is only stopped by the six others.
