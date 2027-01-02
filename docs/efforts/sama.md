# The effort "sama"

The most determined way to work, and the only one that starts and merges by itself. You say what you want, about any subject: a product, a study, an offer, a course, an event, a film. Peer takes the whole of it, cuts it into small pieces, makes them in order, merges what is proven, compares the result with your goal, and goes on until it is reached.

```bash
peer talk "people must be able to take their data away and close their account" --effort sama
peer talk "should we open a second workshop in Lyon: the study, the numbers and the slides for the bank" --effort sama
peer config set effort sama                    # for all that this machine does
```

On the page, choose it under **Effort**. In your words, "sama mode" or "effort sama" does the same.

## What happens

1. **Looked up.** What the world knows of your subject is [read on the web](research.md) first, then, before each kind of step, how that step is done best today.
2. **Cut.** A session that only reads the repository writes your goal with its criteria (40 at most), and the pieces that reach it (12 at most, 7 criteria each). [It asks you only what is ambiguous](#what-it-asks); what it decides in your place is written under `Assumptions`. Each piece says its kind, which criteria it serves and which pieces it needs.
3. **Sorted, by a program.** Two pieces that say the same thing are joined, and nothing that one of them asks for is lost. They are ordered: what others need first, then by kind (study, base, fix, new, document, film, music, proof, tidy). The session has to write again a piece that is too large, pieces that wait for each other, a criterion that no piece serves, and work already under way, asked for or open as an issue.
4. **Started.** Nobody presses anything. [When it waits for you](#when-it-waits-for-you) says the exceptions.
5. **Made one after the other**, and some of them elsewhere at the same time when [other Peers may be given work](#with-other-peers). Each piece is then a request of its own, with its proofs, its pull request and its specialist. It starts once the pieces it needs are delivered. A request that you ask for in one piece goes before those that wait.
6. **Merged by itself**, even with `merge: draft`, under [the same conditions as `merge: auto`](#what-it-merges).
7. **Compared with your goal.** When no piece can go on any more, the reviewer reads the whole result and says, for each criterion, where it is met or what is missing. A program checks that the files it names exist.
8. **Completed.** What is missing becomes new pieces, 6 at most each time, for the criteria of your goal and no others, by another way than the one that was not enough. Then it compares again.

```bash
peer talk r1                                   # the pieces, what each waits for, what is still missing
peer hold r1 "I want to think about it"        # stops it, with what it has under way
peer retry r1                                  # goes on from there
peer drop r1                                   # gives up the pieces that nobody has begun
```

The page has the same: **Stop for now**, **Go on** and **Give up what is left**, on the conversation of the request.

## What it asks

It asks when your subject is ambiguous: two readings of your words lead to different results, and neither the repository, nor the web, nor good sense says which one you mean. Or when something is missing that only you have. Everything else it settles alone.

Before it asks, it looks for the answers itself. Each question comes with those it found, the best one first and why. Once you have answered, it starts.

Later, a choice that appears during the work is treated the same way: it finds the possible answers, weighs them, takes the one that serves your goal best and is easiest to undo, and writes it in the plan. It comes to you only for what touches security, personal data, money, or cannot be undone.

With `questions: decide`, it never asks.

## With other Peers

`peer config set team.give '[tower]'` names the [neighbours](../work/team.md) that may make a part of it. The pieces that wait for nobody and have files of their own then go to those that are free, while this machine makes one. What comes back is proven again here, like the work of any session, before it is merged.

[A mind](../engine/mind.md#the-mind-of-a-goal) leads the goal. When something has happened (a piece ended, stopped or came back, a neighbour asks, you spoke), it may give a piece to the one it names, take one back, answer a neighbour, have a piece that is badly cut set aside and cut again at the next look, ask you, or stop. It changes none of your criteria, and never says that the goal is reached: the session that compares does. `peer mind r1` shows what it chose, and `peer tell r1 "the prices come first"` speaks to it.

## For any subject

What is delivered is what the subject needs, and [the model chooses the steps](../work/steps.md) of each piece:

| You ask for | What its pieces deliver | What judges them |
|---|---|---|
| software | code | tests that failed before, the checks, the screen, the reviews |
| a study, an offer, a plan, a course | a text in the repository, or [documents](../work/documents.md): slides, workbooks, diagrams | the judges that its plan chose, the program that reads the file, the specialist of documents |
| anything else that a file can hold | what its plan says | the judges that its plan chose |
| a film, a piece of music | [a production of the studio](../work/studio.md), outside the repository | the measures of the studio, and the model that sees when you have one |

One goal may hold all of these. A film or a piece of music asked for with `--film` or `--music` is such a goal too: the film is one of its pieces. Its plan is written when its turn comes, from what was delivered before it.

## When it stops

No number ends it. It stops:

- **when your goal is reached**;
- **when you say so**: `peer hold r1`, or `peer drop r1`;
- **when it goes round, or is about to**: the session that compares says so itself, with its reason, each time it looks;
- **when it drifts**: the work grows or becomes finer, and your criteria are no closer;
- **when its mind says that it cannot be reached**, and why. `peer tell r1` or `peer retry r1` has it go on.

It may judge its own course badly, so a program also counts, without asking it. It stops the goal when three looks in a row reach nothing new and miss the same things, when six reach nothing new although what is missing changes, when the same criterion was reached and lost twice, or when each of the last two looks reaches less than the one before.

A goal that stops tells you why, what is reached and what is not. `peer retry r1` goes on, and the looks before your word no longer count against it. Since your criteria are counted and each one is reached once, a goal that moves comes to its end. It may take weeks or months: a hard subject is refined look after look, each piece that failed is cut finer, and the next one begins with the smallest thing that shows whether the new way can work.

Each piece has its own bounds, so that it does not turn around one idea:

| | The other efforts | `sama` |
|---|---|---|
| Ways to write the code, for one plan | 2 | 3 |
| Plans | 1 | 3 |
| Returns to the plan when its reader refuses it | 2 | 3 |
| The same failure twice, or a try that changes nothing | goes on until the tries are spent | goes to the next way at once |
| What the next way is told | what the last one ran into | every way that was tried, and why each failed |
| [The specialist](../work/specialist.md#effort) | up to 4 returns | 6 returns, one session for each trade, until two readings in a row find nothing |

A piece that used all of them does not end the goal: it is put aside with its reason, its pull request is closed if it has one, and the next look takes another way.

Your own limits speak over these: "at most 2 reviews" in a request, a line `Loops:`, or [`loops`](../settings/peer-yaml.md#loops).

## What it merges

With `sama`, Peer merges whatever `merge` says, except `merge: never`. Two conditions of [the automatic merge](../settings/peer-yaml.md#the-automatic-merge) fall, since you chose not to be asked: the choices it made in your place, and the media that nobody has looked at. All the others hold: the tests and the checks, the CI, the reviews, the security review, the secrets, the sensitive and protected files, the native approval, and what a person wrote on the pull request.

A repository that has no workflow at all has no CI to wait for: Peer then merges on its own proofs, once two minutes have passed without any check on the pull request. Any other effort waits for you there.

To keep the merge for yourself, write "do not merge" in your request, or the line `Merge: no`. The pieces that need another one then wait until you have merged it.

## When it waits for you

- **You ask to read first**: "show me the plan before", "wait for my word". It proposes, and `peer go r1` starts it.
- **You ask for a merge without a safeguard**, such as "without waiting for the CI": you accept that once.
- **It changes a task under way, or an issue** of somebody: same.
- **Peer had the idea itself** ([`lead: idle`](../settings/peer-yaml.md)): nobody asked for it yet.
- **Whoever asks has no right to `control`**: a person or a link that may only talk starts nothing that merges by itself.
- **A decision or an approval that no model may take**: a program to run outside the sandbox, a file that only a human changes, a plan that says it is blocked. The goal waits with that piece, and `peer status` says it.

## Limits

- It takes much longer, and nobody can say how long: a goal goes on as long as it moves.
- Whether a criterion is reached, and whether the work goes round, is a model's opinion, on top of the proofs of each piece and of what a program counts. How often it is wrong is not measured.
- Nobody judges whether a film or a piece of music is good: the session that compares cannot watch or listen, and reads what was measured. The finished file waits for you in `peer status`, and the goal does not.
- An issue with the line `Effort: sama`, written by somebody who may merge, is developed this way and merges by itself, but is not cut. When its tries are used up, [the difficulty is seen again](max.md#when-it-is-hard), as with `max`. `peer talk <issue>` makes it clear, `peer design` cuts an idea into issues.
- The loop opens the pieces and looks at the goal: it must run (`peer start`).
