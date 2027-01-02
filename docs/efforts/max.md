# The effort "max"

Each step starts from what is done best today, the result is read until nothing new is found, and a difficulty is taken up again until it is solved. For what is hard to take back: payments, health, personal data, a contract, a launch. And for what is hard to solve, even if it takes weeks.

```bash
peer talk "people pay by card, and can be refunded" --effort max
peer talk "the safety notice of the machine, for the whole of Europe" --effort max
peer review 42 --effort max                    # only the readings, on a pull request that exists
```

## What happens

It is [`high`](high.md), and:

- **The subject is looked up before you are asked anything.** The questions and the criteria that Peer proposes already hold what the trade knows.
- **Each step has its own research.** Before the plan, the test, the code, the review, the security review, the acceptance test and the specialist, a session reads [up to 16 sources](research.md) on how that very step is done well today for such a subject. It goes in rounds: wide first, then to the source, then for what would prove it wrong.
- **Every trade reads**, one session for each, however many there are. Another one reads the whole.
- **Then others read again**, up to three, each told what was found before it, until one finds nothing that was missed.
- **Four returns to the code** from the pull request, then it is [seen again](#when-it-is-hard).

For [a film or a piece of music](../work/studio.md), each part has 6 tries, and the model that sees looks at each shot when you have one.

You stay in the work: it asks, you accept, and you merge, or Peer does under [`merge: auto`](../settings/peer-yaml.md#the-automatic-merge).

## When it is hard

The other efforts stop when their tries are used up. `max` does not: it goes on for weeks or months if the subject needs it, in rounds.

1. **The tries of the round are used up**: the checks still fail, a judge still refuses, or the specialist has sent it back four times.
2. **Another session sees the difficulty again.** It made none of it. It gets your request, the last plan and the last change, how the round ended, every way that was taken in it, and the rounds before. It says what really holds the work and what the tries have shown. Then it looks for several answers, in the repository and on the web, weighs them and keeps the best, with the smallest thing that shows early whether it can work.
3. **A program reads what it wrote**, and refuses a way that was already taken.
4. **The work goes back** to its plan, or to its code when little is left to correct. Its tries start again. When the plan is written again, [how others solved exactly this](research.md) is looked up first.

Nobody is called meanwhile. `peer status` says at which round it is and what holds it, `peer graph 42` counts the times it went back, and the journal of the page tells each round. Between two rounds, the other work of your project gets its turn: a hard subject does not take the machine for itself.

It stops:

- **when it is solved**;
- **when you say so**: `peer hold 42`;
- **when it needs you**: two readings of your request lead to different results, or something is missing that only you have. It says the question, the answers it sees and the one it prefers. Answer with `peer tell 42 "<your answer>"`, or with `peer back 42 plan "…"` to have it planned again;
- **when it goes round or drifts**. The session says it itself. A program also counts, without asking it: five rounds in a row that end on the same failure, or that are held by the same difficulty, each by another way.

`peer retry 42` goes on from there, and the rounds before your word no longer count against it.

## The difference with "sama"

| | `max` | [`sama`](sama.md) |
|---|---|---|
| What it takes | one piece of work | a whole goal, cut into pieces |
| Who leads | you: it proposes, and you start and merge | Peer: it decides, starts and merges |
| Its questions | what only you can say, then it waits for your word to start | only what is ambiguous, then it starts |
| When an idea fails | another way as your flow says, then the difficulty is seen again | another way, then another plan, then the goal is looked at again and other pieces are made |
| Its end | it is solved, read, and nothing new is found | your goal is reached |

## Its limits

- It is long. A piece of work that goes through every step has up to eight researches of up to 30 minutes each, and a dozen readings or more.
- Whether a round brings something new is a model's opinion, next to what the program counts. Nobody has measured how often a subject that failed three rounds is solved by the tenth.
- The program compares failures without their figures. A measure that improves a little at each round, and is still refused, looks the same to it: after five rounds it asks for your word, and `peer retry 42` gives it.
- It costs the work of your machine, or of the model that you pay for, as long as it goes on. Put `peer hold` on what you no longer want.
- More readings find more, and nobody has measured how much is left. What a model cannot see, ten models of the same kind may all miss: the tests and your own eyes stay.
