# The bench

Peer's checks say that a task is ready. The bench says whether that was true. It does closed issues again, and has the tests that people wrote for them judge the result.

```bash
peer bench fill 10              # finds ten recent closed issues that can be judged here
peer bench add 142              # finds the pull request that closed it; or give the commit: peer bench add 142 <sha>
peer bench list
peer bench run --passes 3       # cut in the middle, it goes on from there
peer bench                      # the report
```

## How an issue enters

`add` accepts an issue only if, on this machine, at least one test file of its fix fails before the fix and passes after it. It refuses issues whose fix brings no quick test, or that need a native build, or whose pull request was merged in several commits. `fill` tries the most recent closed issues in turn, up to 500, under the same rules, and leaves out those that Peer would not take today. It prepares the project twice for each one, so it can take hours; cut, it goes on from there. `bench/refused.json` says why each one was left out: empty the file to have them tried again. Fixtures and helpers kept in test folders come with the tests.

## How it is played

- In a repository made for the run, with one commit: the project as it was before the fix. The fix is not in its history.
- With today's flow, agents, models and `project.yaml`, up to the pull request, without the screen test.
- Nothing is pushed to GitHub, no issue changes, no pull request is opened. Your own clone and tree are not touched.
- The proposal and its logs stay in `~/.peer/projects/<name>/bench/kept`.

## What the report says

| Word | Meaning |
|---|---|
| solved | Peer delivered, and the people's tests pass |
| delivered wrong | Peer delivered, and one of those tests fails: the number to bring to zero |
| not judged | Peer delivered, but those tests could not load, for example because the fix had chosen another file name |
| stopped | Peer gave up and asked for a person |

Results are grouped by setup: version of Peer, flow, agents, models and `project.yaml`. Change one thing, run again, and compare the two lines on the same issues. Below them stands the last speed measured here for each model of today's flow (`peer models test <name>`). The interval beside the rate is wide with few issues, and passes of the same issue are not independent, so the truth is wider still.

## Its limits

- The people's tests may demand a name or a wording that the issue does not give. A few "delivered wrong" are then unfair: read them.
- The agent has network access. If the repository is public, it could find the fix there. A model may also have learned it.
- 30 to 50 issues, three times each, take days on one Mac. Start with ten.
- `fill` keeps recent issues whose fix came with a test: they may be better written than the others, and flatter the rate.

## Music

No program can say whether a song is good. This bench asks you, without telling you which model made it.

```bash
peer config set use.transcript whisper          # otherwise nothing is learned about the words
peer bench music run                            # one track for each of the twenty briefs, with use.music
peer bench music run --model my-music-model     # the same briefs, with another model of the catalogue
peer bench music listen                         # prints the address of a page, open on this Mac only
peer bench music                                # the report
```

- **The briefs** never change: ten songs, five of them in French, and ten pieces without words. They were written for Peer, and `src/music-briefs.mjs` holds them.
- **The page** gives the title, what was asked and the sound, in an order drawn at random. It names neither model nor settings, and the report stays closed until every track is judged. For a song it first asks whether you understood the words, and only then shows them.
- **The answers** are keep, make it again, or unusable. A track the checks refused counts against its model. A program that failed is tried again at the next `run`.
- **Two models** are compared on the same briefs. The report says how often two equal models would differ as much.
- **The limit of words** is the share of different words that best parts the songs you understood from the others. The report gives it with its table; you copy it in `production.yaml`. Ten songs give a rough limit: a second model gives ten more.

Twenty tracks do not make a rate of quality: fifteen kept means between 53 % and 89 %. The tracks and answers stay in `~/.peer/bench-music`; remove it to start again. **No real model has been through this bench yet**: it was tested with programs that hum.

## Faces

In a film with `judge: true`, the model that sees says whether each character kept the face of their reference picture. Nobody knows how often it is right, so its answer is only a note. This bench has you answer the same question.

```bash
peer bench faces add keeper     # after "peer produce keeper": every face the model compared, refused takes included
peer bench faces judge          # one sheet for each pair, to open yourself: the character, then three pictures of the shot
peer bench faces                # the report
```

You answer y, n, or ? when you cannot tell. What the model said stays hidden until every pair is judged. The report gives, for each model, how often it agrees with you, how many of the faces you found different it saw, and how many shots it would have refused for nothing.

It calls a model reliable from 50 pairs, with 9 answers out of 10 like yours, and more than half of at least 10 different faces seen: a model that always says "yes" agrees with every face that stayed the same. Even then Peer refuses nothing by itself: no real film has given a pair yet. The sheets and the answers stay in `~/.peer/bench-faces`. A film looked at by an older Peer gives no pair.
