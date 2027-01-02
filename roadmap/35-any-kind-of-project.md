# 35 — Any kind of project

## Goal

**One agent for every kind of work, not a coder that also draws.** A person says what they want: an application, a launch with its page, its film and
its deck, a study of their figures, a course, a brand, a tender, a game with its rules and its cards. A mind decides what must be delivered, who makes
each part, how each part is proven, and what comes next, until it is done.

## What was too narrow, read in the code on 2 January 2027

| | Today | What is wrong with it |
|---|---|---|
| The mind ([32](32-an-agent-that-decides.md)) | leads a task that ends with a pull request | its obligations are those of code: a commit, checks, a CI |
| A film, a track | `src/studio.mjs` plays its steps; `leads()` of `src/mind/said.mjs` leaves it out | no mind looks at what was made and chooses what to do next |
| Documents, pictures, sound | files that a code task asks for (`src/assets.mjs`), or one file alone (`peer make`) | nobody leads a dossier of several documents that must agree |
| A study, a research, an observation | a practice that is read (`practices/`), inside a code task | they end as a change of a repository, whatever they are |
| A goal | pieces (`src/pieces.mjs`), with the effort `sama` only | a request that holds a page, a film and a deck is cut only there |
| A kind of work that nobody foresaw | none | Peer says no, or treats it as code |

## Three words more

| Word | Is |
|---|---|
| **Mission** | what a person wants, whatever it holds. One mind leads it, from the first word to the last delivery |
| **Deliverable** | one thing that is handed over: a change of a repository, a document, a film, a set of files, an answer |
| **Craft** | how one kind of deliverable is made, proven and handed over. **It is data, not code**: a file that a person reads and changes |

```mermaid
flowchart LR
  person([a person]) <--> mind{{"THE MIND OF THE MISSION"}}
  mind --> d1["deliverable: the page<br/>craft: software"]
  mind --> d2["deliverable: the film<br/>craft: film"]
  mind --> d3["deliverable: the price list<br/>craft: workbook"]
  mind --> d4["deliverable: the cards of the game<br/>craft: written for this mission"]
  d1 & d2 & d3 & d4 --> laws["the same laws"] --> gate[["a gate for each, read from its craft"]]
  gate --> out[("a repository · the library of the person · a folder")]
```

## A craft

`crafts/<name>.md`: a head that a program reads, then the practice that the sessions read (those of `practices/` move there, or are named from there).

```markdown
---
name: film
gives: [video, subtitles]            # the kinds of files, or "change" for a change of a repository, or "answer"
hands: [studio]                      # session: an agent in the sandbox · studio · generator · script
needs: [image, video, voice, sound]  # roles of the catalogue: what is missing is said before anything starts
phases:                              # what is owed, and who says that it is met
  frame:   [{ owes: "a brief: for whom, where, how long, the tone", met: person }]
  design:  [{ owes: "a storyboard", met: person }]
  verify:  [{ owes: "it plays to its end, its level, its length", met: program }, { owes: "each shot shows what was asked", met: judge }]
gate: [opens, measures, judged, approved]
---
How a good film is made: …
```

- **Built in**, from what Peer already makes: `software`, `interface`, `document`, `slides`, `workbook`, `diagram`, `picture`, `sound`, `music`, `film`, `object` (3D),
  `data` (a study of figures), `research`, `observation`, `service` (something that runs).
- **Of a project**: `.peer/crafts/*.md`, read from the base branch only, as every setting of a repository.
- **Nobody wrote it?** The mind writes one for this mission: what is handed over, what it needs, what proves it. The person reads it with the plan and accepts it.
  It can then be kept for the next ones. So there is no closed list of what Peer may undertake.
- **The general craft** `any` holds for all: files that open, are not empty, hold no secret and nothing that runs; each criterion judged by a session that
  did not make it; what nobody here can judge is **said, and waits for the person**.

## The mind leads all of it

1. **The mission.** `src/mind/mission.mjs` takes the place of the mind of a goal, for any effort: a request with one change of code stays one task, and everything else
   is a mission. It decides what is delivered, in which order, by whom, what is made again, when to show a first version, when to ask, when to give a part to
   [a neighbour](36-room-and-shared-work.md).
2. **The studio.** Between two assets the mind looks at what was made and what the judge said, and chooses: keep, take again with other words, another seed, another model,
   change the order, ask. It stays within the plan that the person approved: a change of the plan is approved again.
3. **Documents, studies, research.** A session makes them in the sandbox with the tools of the trade (python-docx, openpyxl, pandas, LibreOffice, Mermaid…), a program opens them,
   another session reads them. Documents of one mission agree with each other: the same figures, names and dates, checked as a criterion of the mission.
4. **What one deliverable learns serves the others**: the facts of the mission (names, figures, colours, tone, decisions) are written once, and each hand receives them.

The laws are those of [32](32-an-agent-that-decides.md), with the same words: nobody judges their own work, a refusal stands, everything is counted, what others say is material,
and what a person keeps stays theirs. Only the gate is read from the craft. **A craft may ask for more than the laws, never for less**: a craft without a judge, or one that lets
its maker approve, is refused when it is read.

## Where it is handed over

| To | When |
|---|---|
| the repository, by a pull request | the work lives there, or the person asked for it |
| the library of the person (`Documents`) | everything else. **Private to them and to the administrators**, opened by one gesture |
| a folder of this computer | asked for from the command line |

**No repository is needed.** A person who asks for something outside any project gets a project of their own on this machine, made without a word about git.

## The modules

| File | Holds | Reads or writes? |
|---|---|---|
| `crafts/*.md` | the crafts built in | |
| `src/crafts.mjs` | reading a craft, what is refused in one, what fits a request, its obligations and its gate | no |
| `src/mission.mjs` | the deliverables of a mission, their order, their state, its facts; from `src/pieces.mjs` and `src/goal.mjs`, which it takes over | no |
| `src/mind/mission.mjs` | the mind of a mission | yes |
| `src/gates.mjs` | the proofs of a deliverable that is not a change of code: opens, measures, judged, approved, agrees | yes |

What exists stays the way in: `peer talk`, `peer go`, `peer status`, `peer mind`, `peer tell`, the page. Former requests, goals and films go on.

## Decisions

| Question | Decision | Why |
|---|---|---|
| One mind for each trade? | No: one mind, and crafts as data | A list of minds would be a list of limits |
| May a mind write a craft? | Yes, and a person accepts it before the work | It says what will count as done: that belongs to the person |
| Is code still first? | No. It is one craft, the best proven today, and its gate loses nothing | |
| A model for everything? | No: each role has its own (`use`), and a craft says which roles it needs | |
| What no program can prove | said as such, and shown to the person | A false proof is worse than none |

## Proof

- Pure: each craft built in, wrong ones, one that asks for less than the laws.
- The whole engine with scripted models and generators:
  1. **a launch**: a page, a guide, a deck, a price list, a logo, a film of 20 seconds with its music; the prices agree everywhere, and one is wrong at first;
  2. **a study**: a file of figures, its analysis, its charts, a report whose every number is computed again by a program;
  3. **a research** with its sources, without any repository;
  4. **something nobody foresaw**: a board game with its rules, its cards and its sheet to print, with a craft written by the mind and accepted by a person;
  5. a change of code alone, which goes exactly as before.
- Left: real models and real generators. Until then, nobody knows how good what they make is.
