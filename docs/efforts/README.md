# The efforts side by side

An effort says how far Peer goes for what you ask, about any subject. There are five:

| Effort | In one line | Choose it for |
|---|---|---|
| [`low`](low.md) | one quick pass | a word to correct, a small page, a try |
| [`medium`](medium.md) | the whole process once, read by one specialist | everyday work. This is the default |
| [`high`](high.md) | each trade reads on its own | what many people will use, or what costs money to get wrong |
| [`max`](max.md) | each step starts from what is done best today, and a difficulty is taken up again until it is solved | what is hard to take back: payments, health, a contract, a launch. Or what is hard to solve |
| [`sama`](sama.md) | a whole goal, cut into pieces, made and merged without you until it is reached | a large result that you want without following it |

**All of them ask questions**, after looking for the answer themselves: a question comes with the answers Peer has found. `sama` asks only when your subject is ambiguous, and settles the rest.

With the first four, Peer proposes, and starts once you accept. The merge is yours unless you set [`merge: auto`](../settings/peer-yaml.md#the-automatic-merge). With `sama`, you say the goal and Peer does the rest.

**They do not go on for the same time.** When a subject is too hard for `low`, `medium` or `high`, Peer stops within hours and says what holds it. `max` and `sama` go on for weeks or months if it takes that: see [how long it goes on](#how-long-it-goes-on).

## What every effort does

The process is the same for all, and is the one of the trade: frame, learn, design, make, verify, deliver, learn again. An effort changes how deep each stage goes, never whether the work is proven.

- The request becomes criteria that somebody else can check.
- The failing test comes before the code, and the proofs are played by Peer, not told by the model.
- Another session than the one that wrote reads the result.
- Each step gets [the practices of its trade](../../practices/steps.md), and the plan those of your product.
- The secrets, the security review, the sensitive and protected files and the native approval hold at every effort.

## What changes

| | `low` | `medium` | `high` | `max` | `sama` |
|---|---|---|---|---|---|
| [Research on the web](research.md) | the subject, 3 sources | the subject, 6 | the subject, 10 | the subject and each step, 16 each | the subject and each step, 24 each |
| Practices of your product | the plan | the plan | also the test, the code and the review | same | same |
| Plans, ways to write the code | as [`restarts`](../settings/peer-yaml.md) says: 1 plan, 2 ways | same | same | same | 3 plans, 3 ways each |
| A reader of the plan | for 8 criteria or more | same | same | same | always |
| Readings of the pull request | 1, by the first trade | 1, up to 4 trades at once | 1 for each trade (4 at most), then the whole | 1 for every trade, the whole, then up to 3 more | the same, then up to 6 more |
| Returns from there to the code | 1 | 2 | 3 | 4 | 6 |
| Tries for each part of [a film or a track](../work/studio.md) | 1 | 3 | 4 | 6 | 8 |
| The model that sees looks at each shot | as the plan says | same | same | yes | yes |
| Asks you questions | yes | yes | yes | yes | when the subject is ambiguous |
| When all its tries are used up | stops, and says what holds it | same | same | sees the difficulty again and goes on | same |
| Hours of work on one subject | 2 | 8 | 24 | no end | no end |
| Starts and merges | when you say so | same | same | same | by itself |

An effort is a number of sessions, of tries and of sources. It is not how long the model thinks: that is set in the tool or the model. A longer one costs more time on your machine, and nobody has measured by how much the result is better.

## How long it goes on

One task has its tries, its corrections and its ways, all counted ([the graph](../engine/graph.md)). What happens once they are used up, and the work is still not proven, depends on the effort.

**`low`, `medium` and `high` stop there.** They also stop after 2, 8 and 24 hours of work on one subject, even with tries left. Only the time that Peer works is counted, and it starts again each time you speak: a word with `peer back`, a new text, `peer retry`. The stop says what holds the work, and you choose:

```bash
peer retry 42                                  # the same effort, from the step where it stopped, with its hours again
peer retry 42 --effort max                     # goes on until it is solved
peer back 42 plan "start from the old export"  # goes on with your words
```

The hours are yours to set: [`limits.effort_hours`](../settings/peer-yaml.md#limits).

**`max` and `sama` do not stop there.** Another session looks at what really holds the work, and it starts again by another way, as often as it takes: [seen again](max.md#when-it-is-hard).

A call to the model that has begun ends before the hours are looked at, so a stop may come up to `agent_minutes` later. A film or a piece of music made alone keeps the tries of its effort, whatever it is, and then waits for you.

## Where to choose one

The closest to the work wins:

| Where | How |
|---|---|
| this machine, a project | `peer config set effort high`, `projects.<name>.effort` |
| a request | `peer talk "…" --effort high`, **Effort** on the page, `"effort"` in the [API](../work/requests.md#from-another-program), or in your words |
| an issue | a line `Effort: high` |
| a pull request | "effort max" or "go all the way" in a comment, or `peer review 42 --effort max` |
| a task that stopped | `peer retry 42 --effort max`, or **Go on until it is solved** on the page |

On a pull request, the effort changes only what is left to do: its specialist, and what happens when that one still refuses it after its last return.

Your own limits speak over the effort: "at most 2 reviews" in a request, a line `Loops:`, or [`loops`](../settings/peer-yaml.md#loops).
