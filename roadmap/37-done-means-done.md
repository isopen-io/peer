# 37 — Done means done

## Goal

**Every operation that Peer leads ends in a state that an industrial project can accept, or it is not finished.** Opening a pull request is not an end. It is finished when
it holds the latest version of the main branch, has no conflict, is green, and nobody waits for an answer there. The same holds for each thing that Peer does: a program
says what its end state is, reads whether it holds, and the mind works until it does.

## What was missing, read in the code on 2 January 2027

| | Today | What is wrong with it |
|---|---|---|
| A pull request with `merge: draft`, the default | once its specialist has accepted it, `lookToMerge` stops at "it is yours to merge" | a red run of its CI, a conflict or a base that moved **after that** is followed only for the jobs that other machines owe. The person finds it out |
| With `merge: auto` | a red check of GitHub's that is not a job of Peer holds the merge, and says so | nobody corrects it |
| A base that moved | joined only when it touches the same zones, or conflicts (`baseMoved`) | the pull request stays behind, and "proven" speaks of a version that is no longer there |
| A limit of joinings that is reached | the merge is held | it waits without a way out |
| Ready for review | said when the specialist accepts | its CI may still be running, or red |
| After the merge | a red base is written down (`noteRed`) | nobody repairs it |
| The other operations | each one ends where its step ends | nothing says what state it must leave behind |

## An end state for each operation

`src/done.mjs`, a program. No model is asked whether something is finished.

```js
// → { done: true, proof: [...] } or { done: false, owes: [{ what, by: 'peer' | 'person' | 'others', remedy }] }
export const doneOf = (operation, facts) => { … };
```

| Operation | It is done when |
|---|---|
| **Pull request** | it holds the last commit of the base · no conflict · every check green on that very commit, here and in the CI · each criterion proven · no blocking finding · each remark and each thread answered · no secret, nothing left over · its text says what is true now · out of its draft |
| **Merge** | the base is green with it · the branch and its tree are gone · what waited for it goes on |
| **Mission, goal** | each deliverable is done, all on the same version · they agree with each other · the goal was compared with what is there · nothing that it opened stays open |
| **Document, study, picture, sound, film** | it opens, passes the gate of its craft, was judged by somebody else, says where it comes from, and stands in its place, private |
| **Research** | each claim has a source that was really read, with its date · what was not found is said |
| **Work given to a neighbour** | taken in or refused, and it knows · nothing stays booked, no branch nor copy is left |
| **Release** | one version, its changes written, what is delivered was installed on a clean place, and the way back was played |
| **Something that runs** | it answers, its health is read, and the way back was played |
| **A project made or linked** | a fresh clone installs, its checks are green, its first commit is there on both sides |
| **A stop, by anybody, at any moment** | what is finished is kept and pushed, the tree is clean, and it says why, what is left and how to go on |

A craft ([35](35-any-kind-of-project.md)) adds what its own trade wants. It never takes anything away.

## How it is kept

1. **An eighth law**: *nothing is called done before a program has read its end state.* `next`, `stop`, a delivery and the words "finished" and "delivered" on the page, in the
   command line and in a notification all come from `doneOf`, never from the name of a step.
2. **What Peer can do, it does.** Each thing owed by Peer is an obligation in the scene of the mind, which chooses how: join the base, settle the conflict, correct what the CI
   refuses, answer the remark, write the text again. Whatever `merge` says: leaving the merge to a person is no reason to leave them a red pull request.
3. **What only a person can do is asked once**, with one gesture that does it. What others must do (a slow CI, a provider that is down) is waited for, and looked at again.
4. **It stays done.** Until it is merged or closed, a pull request is looked at again each time its base moves, a run ends or somebody writes. The base is joined at once when it
   conflicts or touches the same zones, and otherwise together, at most once an hour and always before a person or Peer merges, so that a busy branch does not have everything played all day.
   What is joined is proven again: the checks that the change concerns here, the whole in the CI.
5. **It ends.** Joinings and corrections stay counted. When a count is spent, the mind sees the difficulty again ([32](32-an-agent-that-decides.md)), or the person is told what holds it, in
   one sentence. A check that was already red on the base is not the fault of the change: it is said, and opened as work of its own.
6. **After the merge, a red base is Peer's work first**: correct it, or propose to take the change back. Nothing else is merged there meanwhile.
7. **Never green by cheating**: no test taken out, skipped or weakened, no check removed, no `push --force` on what others read, no base merged by leaving one side out. These are refused by a
   program, in a correction as in the first code.

## The words

| Shown | Means |
|---|---|
| Being finished | the work is there, and Peer still owes something: it says what |
| **Finished** | the end state holds, now |
| Waits for you | one thing that only a person can do, and the gesture for it |
| Waits for others | the CI, a provider, another work |
| Delivered | merged or handed over, and its place is still green |

## Decisions

| Question | Decision | Why |
|---|---|---|
| Join the base by a merge or a rebase? | A merge | A rebase needs a forced push, and loses what people read |
| Another setting? | No. `merge` keeps its meaning: who merges. The state it is left in is no longer a choice | |
| A project without a CI | the checks that Peer plays on the joined tree are the proof, and it says so | A green that judged nothing is worse than a red |
| May an order of a person pass over it? | Yes, those that exist (`without ci`, `without tests`): the words then say "merged without…", never "finished" | |

## Proof

- Pure: each operation, each thing owed, one by one and together; no state without a way out.
- The engine, with an imitated GitHub, real git and scripted agents, with `merge: draft` and with `merge: auto`: a base that moves without a conflict, then with one; a CI that turns red after the
  specialist has read; a check of somebody else that refuses; a remark written at the end; a base that is red by itself; a base that turns red after the merge; a count that is spent; a
  correction that takes a test out; a stop in the middle of each.
- The same with [a project that lives on this machine](../docs/work/projects.md), without GitHub.
- Left: a real repository where several people push all day.
