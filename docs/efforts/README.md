# The efforts side by side

An effort says how far Peer goes for what you ask, about any subject. There are five:

| Effort | In one line | Choose it for |
|---|---|---|
| [`low`](low.md) | one quick pass | a word to correct, a small page, a try |
| [`medium`](medium.md) | the whole process once, read by one specialist | everyday work. This is the default |
| [`high`](high.md) | each trade reads on its own | what many people will use, or what costs money to get wrong |
| [`max`](max.md) | each step starts from what is done best today, and is read until nothing new is found | what is hard to take back: payments, health, a contract, a launch |
| [`sama`](sama.md) | a whole goal, cut into pieces, made and merged without you until it is reached | a large result that you want without following it |

With the first four, you stay in the work: Peer asks what only you can say, proposes, and starts once you accept. The merge is yours unless you set [`merge: auto`](../settings/peer-yaml.md#the-automatic-merge). With `sama`, you say the goal and Peer does the rest.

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
| Asks you questions | yes | yes | yes | yes | no |
| Starts and merges | when you say so | same | same | same | by itself |

An effort is a number of sessions, of tries and of sources. It is not how long the model thinks: that is set in the tool or the model. A longer one costs more time on your machine, and nobody has measured by how much the result is better.

## Where to choose one

The closest to the work wins:

| Where | How |
|---|---|
| this machine, a project | `peer config set effort high`, `projects.<name>.effort` |
| a request | `peer talk "…" --effort high`, **Effort** on the page, `"effort"` in the [API](../work/requests.md#from-another-program), or in your words |
| an issue | a line `Effort: high` |
| a pull request | "effort max" or "go all the way" in a comment, or `peer review 42 --effort max` |

On a pull request, the effort changes only what is left to do: its specialist.

Your own limits speak over the effort: "at most 2 reviews" in a request, a line `Loops:`, or [`loops`](../settings/peer-yaml.md#loops).
