# The effort "max"

Each step starts from what is done best today, and the result is read until nothing new is found. For what is hard to take back: payments, health, personal data, a contract, a launch.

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
- **Four returns to the code** before the pull request waits for you.

For [a film or a piece of music](../work/studio.md), each part has 6 tries, and the model that sees looks at each shot when you have one.

You stay in the work: it asks, you accept, and you merge, or Peer does under [`merge: auto`](../settings/peer-yaml.md#the-automatic-merge).

## The difference with "sama"

| | `max` | [`sama`](sama.md) |
|---|---|---|
| What it takes | one piece of work | a whole goal, cut into pieces |
| Who leads | you: it asks, proposes, and waits | Peer: it decides, starts and merges |
| When an idea fails | as your flow says, then it waits for you | another way, then another plan, then another piece |
| Its end | the pull request is read and nothing new is found | your goal is reached, you stop it, or it goes round |

## Its limits

- It is long. A piece of work that goes through every step has up to eight researches of up to 30 minutes each, and a dozen readings or more.
- More readings find more, and nobody has measured how much is left. What a model cannot see, ten models of the same kind may all miss: the tests and your own eyes stay.
