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

Results are grouped by setup: version of Peer, flow, agents, models and `project.yaml`. Change one thing, run again, and compare the two lines on the same issues. The interval beside the rate is wide with few issues, and passes of the same issue are not independent, so the truth is wider still.

## Its limits

- The people's tests may demand a name or a wording that the issue does not give. A few "delivered wrong" are then unfair: read them.
- The agent has network access. If the repository is public, it could find the fix there. A model may also have learned it.
- 30 to 50 issues, three times each, take days on one Mac. Start with ten.
- `fill` keeps recent issues whose fix came with a test: they may be better written than the others, and flatter the rate.
