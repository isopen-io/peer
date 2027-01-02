# The steps of a work

No list of steps fits every need. A correction of code wants a test that fails first. A study has none: it wants its sources, then its figures counted again. A migration wants a rehearsal, a campaign wants its message before its pictures.

So **the model chooses the steps of each work**, when it writes its plan, from what you asked for. Peer plays them, proves them, and brings what a model cannot do or vouch for by itself.

Then, after each step, [the mind](../engine/mind.md) of the work reads what was found and says what comes next. Most often it is the step that the plan foresaw. It may also write the steps that come now, go back where the mistake is, or ask you.

| The model decides | Peer keeps |
|---|---|
| which steps, in which order, what each one makes | the sandbox, your files, the history, the pull request |
| who judges what, by which means, and who corrects | that somebody judges the whole, in a session that did not make it |
| what it delivers, and in what form | the checks of your project, played after each step and again before the delivery |
| to change what comes next, when it finds something else | that every loop ends, proved before the first step |
| what it needs, and what it does without | the means: the web, generators, documents, a screen, other machines |
| | the merge, and what only you may approve |

## What it looks like

For "compare three prices and recommend one", a plan may choose:

    sources → facts (judges) → compare → figures (judges) → reader (judges)

For a change of an API that others call:

    contract → test → code → hidden → review → load (judges)

For a correction of code, nothing to choose: the usual steps of your [flow](../settings/peer-yaml.md#flow) fit, and the plan says nothing.

The steps are in the plan, in the pull request, on the page and in `peer graph 42`. With the efforts that have the plan read before the work, its reader judges the steps too.

## What a step may be

- **It makes** one result: code, a text, data, a design, a measure, a trial. It leaves files of the repository, or a note that only the next steps read.
- **It judges**, in a session that made nothing, by the means of its trade. It names the step that corrects what it refuses.
- **It is one of the usual ones**: `test`, `code`, `hidden`, `review`, or any other of your flow, taken as it is among the others.

A step that makes may read the web. It then leaves a note and cannot change a file. What a page says reaches the hands that write in your project only through that note, without the lines that speak to Peer's sessions, and as material, never as an order.

A step may find that what was to follow is no longer right. It writes the steps that come after it again, three times at most in one work. The judges that the plan chose stay, in the same words: nobody chooses who judges their own work.

The mind of the work, which makes nothing, may do so too, and may choose judges. What was played stays as it is, who refused reads again, and one judge at least is yours or the plan's: [the laws](../engine/mind.md#the-laws).

## What a step may ask for

A step that makes something may find that it needs what it cannot do alone. It writes its need, ends, and Peer calls it again with the answer in place:

- **A program that it lacks**: it writes it, runs it, and [leaves it to the next ones](tools.md). Peer fetches packages and languages for it, and asks you when it has to run on your computer.
- **A file**: a picture, a sound, a voice, a film, a 3D object, a document, [any other file](pictures.md#any-file-not-a-list-of-files). The list, the places and your approval are those of [the plan](../settings/project.md#media). Three times for each visit of a step; what cannot be made goes back to it with the reason, and it does without.
- **Eyes**: [what a picture, a page or a film shows](pictures.md#seeing). Judges may ask for this too.

A step that reads the web, a judge, the tests and a work of media alone ask for no file. When a step starts again from nothing, the files it had asked for go with it.

## What a program refuses

Before anything is played, a program reads the steps and sends them back to the plan when:

- nobody judges after the last step that makes something;
- a loop might never end, or a judge sends back to a step that is not before it;
- something is made between `test` and `code`, or `test` and `hidden` have no code;
- there are more than 12: that is several works;
- a step that you always want is missing.

No step names its own agent, its model, its tries or its rights. Those are your settings.

## Code without its tests

The plan may leave the tests out. Then Peer does not merge that code by itself, whatever the effort, and the pull request says why: a person reads it. For words written for people (`.md`, `.rst`, `.adoc`), the word of their judges is enough, under the other conditions of [the automatic merge](../settings/peer-yaml.md#the-automatic-merge). Tables and plain texts (`.csv`, `.txt`) are words only in a repository that holds no program: elsewhere, one may read them, as it does `requirements.txt`. What a model obeys counts as code: `CLAUDE.md`, a folder `prompts/`.

A file that no check of your project covers stops a work of the usual steps, unless it holds words. In a work that chose its own, it goes on to its judges, and the pull request says that no check covers it.

## Choosing yourself

```yaml
steps: flow                       # always the steps of `flow`, never those of a plan nor of the mind
decide: flow                      # no mind: each step is followed by the next one
flow:                             # or your own, for what this project makes
  - { step: plan, agent: researcher }
  - { step: sources, kind: make, agent: builder, what: "Find what the plan needs. Leave each source with its address and its date in sources/" }
  - { step: write, kind: make, agent: builder, what: "Write the study in studies/, from sources/ only" }
  - { step: figures, kind: review, agent: reviewer, back: write, what: "Count each figure again from its source", always: true }
```

`always: true` keeps a step in every work, whatever the plan chooses. These lines go in `peer.yaml`, for the machine or [for one project](../settings/peer-yaml.md#projects).

## What is still fixed

- A film and a piece of music follow [the studio](studio.md): the plan chooses what is made, Peer the order of its programs.
- The claim before, the merge, the use of the screen and the pull request after are always there.
