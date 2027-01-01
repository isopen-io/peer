# The specialist of a pull request

When Peer has opened a pull request, it makes a specialist for that very one. The specialist reads the change, where the pull request stands and what your team wrote there. Then it sends the change back to its code, or takes the pull request out of its draft, and Peer merges it if you allow that.

```bash
peer review 42                                             # now, or between two tasks when Peer is busy
peer review 42 --effort max
peer review 42 "merge it if the logic holds, do not wait for the unit tests"
```

## What it does

1. **Who it is.** Its trades come from the files of the change: interface, service, data, software, tests, delivery, dependencies, document, media, and security first when a [guarded or sensitive](../settings/project.md) file is in it. Each trade has its own questions, and the [practices](hub.md#the-practices) of its trade. From the effort `max` on, it also reads [what the web says](../efforts/research.md) of such a delivery.
2. **What it reads.** The issue, the diff, the state of the pull request (draft, conflict, behind its base, CI, changes asked for), its own former findings, and the comments, line comments and reviews of the team. It answers each remark: done, or not.
3. **What it decides.** A blocking finding, or a remark that is not done, sends the task back to its code with both. Otherwise the pull request leaves its draft: it is ready for review.
4. **What Peer does then.** With `merge: auto`, it merges under [these conditions](../settings/peer-yaml.md#the-automatic-merge). With `merge: draft`, the default, the merge is yours, unless the effort is [`sama`](../efforts/sama.md#what-it-merges).
5. **What it says.** One comment on the pull request for each round: who read, with which effort, what was found, what became of each remark, and which orders were understood.

A new commit, a new comment of the team or a higher effort owes a new reading. If the base moved, it is joined and everything is judged again first. A film or a track that you approved has no specialist.

The specialist can only add a reason not to merge. It never takes one away: only a person does.

## Effort

Below is what an effort changes for the specialist. [The efforts side by side](../efforts/README.md) says what it changes for the rest.

| Effort | Who reads | Returns to the code |
|---|---|---|
| `low` | one quick reading, by the first trade | 1 |
| `medium` | one full reading, up to four trades at once (the default) | 2 |
| `high` | one session for each trade, up to four, then one for the whole | 3 |
| `max` | one for every trade, one for the whole, then up to three more, until one finds nothing new | 4 |
| [`sama`](../efforts/sama.md) | one for every trade, one for the whole, then others, until two in a row find nothing | 6 |

When the returns are spent, the pull request goes back to its draft and waits for you, and you are told. With `max` and `sama`, it does not wait: [the difficulty is seen again](../efforts/max.md#when-it-is-hard), and the work goes on by another way. A trade that the effort left out is named in the comment. The effort is the number of readings, not how long the model thinks: that is set in the tool or the model.

The closest to the work wins:

| Where | How |
|---|---|
| the machine, a project | `peer config set effort high`, `projects.<name>.effort` |
| a request | `peer talk "…" --effort high`, the choice on the page, `"effort"` in the [API](requests.md#from-another-program), or in your words |
| an issue | a line `Effort: high` |
| a pull request | "effort max" or "go all the way" in a comment, or `peer review 42 --effort max` |

## Your orders

In a request, in a comment of the pull request, or with `peer review`, in English or in French. A program reads them, never a model, and the comment of the specialist says what was understood.

| You say | Peer |
|---|---|
| "do not merge", "wait for my go", `Merge: no` | has it read, and never merges it until somebody says the contrary |
| "do not wait for the CI", `Merge: without ci` | merges without a run. One that is red still holds it |
| "merge if the logic holds, without the unit tests", `Merge: without ci, tests` | also merges what its tests left unproven; the specialist is told to judge the logic closely |

- An order that takes a safeguard away counts only from somebody who may write to the repository. Others are named in the comment, and not followed. In a request, accepting one from the page or a phone takes the right `control`.
- With `merge: draft`, a comment does not have Peer merge, except one of a person who may merge that says "effort sama". `peer review 42 "merge it"`, on this machine, does, for that pull request alone.
- In an issue, only the lines `Effort:` and `Merge:` are read: the rest of its text is about your product.
- Whoever speaks, these always hold it: another commit than the one that was proven, a red CI, what looks like a secret, a security finding or an owed security review, a sensitive or native change, changes asked for by a person, a label that the project leaves to people.

## Who is heard

Only the owner, the members and the collaborators of the repository. What others write on the pull request reaches no model: the comment only says how many there were. What the team writes is given to the specialist as remarks to answer, which change neither its rules nor yours.

## Settings

`specialist: auto` (the default) has every pull request read; `ask` only those you name with `peer review`. `loops.limits.specialist`, or "at most 5 reviews by the specialist" in a request, speaks over the returns of the effort: 5 readings, so 4 returns.

## Limits

- It is a model's opinion, on top of the proofs. How often it finds what the reviews before it missed is not measured.
- It reads between two tasks: a comment written while a task runs is answered after it.
- The page and the phone have no button for `peer review`. From there, write a comment on the pull request.
