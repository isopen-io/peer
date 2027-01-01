# Following a project

A digital project is more than its code: a reason, designs, tests, a delivery, people who use it. Peer follows the whole of it, phase by phase, and proposes what comes next. You decide.

```bash
peer design "customers save a cart"   # from an idea: a product description, then ordered issues, on your disk
peer project                          # where the project stands, phase by phase
peer lead                             # the next steps that bring the most, each with its reason
peer lead "we demo it on Friday"      # the same, from what matters now
peer lead take 1 3                    # these become requests
```

![The phases of a project on the page: where it stands, what comes next with a button to ask for it, and the file seen for each line](../images/phases.png)

## The six phases

| Phase | What Peer looks for |
|---|---|
| Frame | who it is for · what is done first, and what is not done |
| Design | the architecture · the screens and their states · the contract of an API |
| Build | how to install it · dependencies at exact versions · conventions |
| Verify | tests · CI · the product used on screen · dependencies watched for known flaws |
| Release | licence · what each version changed · one way to deliver · a guide |
| Operate | a runbook · signs that it works, and an alert · where users report a problem |

`peer project` reads the tracked files of the base branch. No model is asked, nothing is run. It names the file it saw for each line, and only looks for what your kind of product needs: a command has no screens, a library has no runbook.

What it says has a limit: a file that exists is not a file that is good, and what it does not see may be elsewhere. Say so in `.peer/project.yaml`:

```yaml
practices:
  elsewhere: { runbook: "https://wiki.example.org/runbook" }   # it exists, somewhere else
  unneeded: [licence, support]                                  # this project does without
```

The names are those `peer project` prints. Examples, tests' own data and dependencies are never taken for the project's documents.

## The next steps

`peer lead` opens a session that only reads. It receives what `peer project` sees, the open issues, the work under way, the practices of the trade and your words, reads the project, and says where it stands. Then it proposes one to five steps: a feature, a fix, a test, a document, a presentation, a workbook, a diagram, a design, a film, a piece of music.

`take` turns the ones you choose into [requests](requests.md). Nothing changes from there: Peer makes the request clear, you read what it will do, and nothing starts before `peer go`. Alone, `peer lead` shows the last steps again until the base branch moves.

With `lead: idle` in `peer.yaml`, the loop does this by itself once it has nothing left to do. It proposes one step, and waits: for your answer, then for the delivery. Without your agreement, nothing is developed. The default is `lead: ask`.

## The practices

They are short texts, in [`practices/`](../../practices):

- `process`: how good work goes, whatever its subject, from its frame to what it teaches;
- `software`, `interface`, `service`, `document`, `study`, `media`: the trades;
- `steps`: a few lines for each kind of step, from the request to the specialist;
- `lead`: the six phases of a project.

Each step reads its own lines at any [effort](../efforts/README.md). The sessions that lead, design and plan also read the trades, and from the effort `high` on so do the test, the code and the review. A plan only gets those of what it touches. They say how to do what is asked, and never add to it.

Yours replace them, one file at a time: `.peer/practices/software.md`, on the base branch. In `steps.md`, keep one title for each step, such as `## review`: a step without a title gets nothing.

## Where it shows

On the [page](../interfaces/console.md), each project has a "Phases" button: the same reading, the last proposed steps, and a button that starts a request with the right words.
