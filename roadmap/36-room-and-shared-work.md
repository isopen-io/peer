# 36 — Every Peer takes work, gives work, and says how much room it has

## Goal

Each Peer, on each machine, is the same: it receives work from others and sends work to others, at the same moment. So each one must be able to answer, at any time:
**how many sessions can you open now, for which kind of work, and what holds the others back?** A heavy mission then spreads over every machine that has room.

No Peer is the chief of the others. The one that received the request leads that request, and may work for somebody else meanwhile.

## What was too narrow, read in the code on 2 January 2027

| | Today | What is wrong with it |
|---|---|---|
| Room | a bid says `ahead`: how many works wait | not how many could start now. A machine with room for five looks like one with room for one |
| At the same minute | `limits.writers`: 1, 2 or 3, from a table of memory (`src/tiers.mjs`) | the table thinks of a local model. With a model elsewhere, the memory for the model is free and the table still says 1 |
| Places | four (`src/slots.mjs`) | a large machine cannot open more |
| Given to one neighbour | one work at a time (`idle` in `src/team/give.mjs`) | its other places stay empty |
| Taking | `team.take: never` | a link that says `work` still takes none until a setting is changed |
| Which work | a piece of code of a project that the neighbour already has | neither a film, nor a document, nor a project it does not know |
| Who can be reached | the one that leads calls the other | a laptop behind a router cannot be given anything |

## Room

`src/room.mjs`, a program: no model answers this question.

```js
// What this machine can open now. `held`: what keeps the other places closed, in words.
{ sessions: { most: 5, busy: 2, booked: 1, free: 2 }, waiting: 0,
  crafts: { software: 2, document: 2, film: 0, … },          // how many of each could start now
  models: [{ name: 'default', where: 'here', places: 1, busy: 1 }, { name: 'large', where: 'elsewhere', places: 8, busy: 1 }],
  held: ['one generator at a time', '…'], at: 1798900000000 }
```

The number of places is the smallest of these, and each one is measured or set, never guessed by a model:

| Limit | Read from |
|---|---|
| what the model can answer at once | a local server: its own number of places (`engine.at_once`, 1 by default); a server of the network or a provider: `at_once` of its entry, lowered when it answers 429 |
| memory | what is free now, less what the system keeps, divided by what a session of this kind really took here the last times |
| processors | what the checks of the project need |
| disk, battery, heat, pause, the money of the day | what already holds the loop (`src/hindrance.mjs`) |
| what exists once | a simulator, an emulator, a graphics card for a generator |
| the person | `limits.sessions`: `auto`, or a number that is never passed; `team.keep`: places that stay for the work of this machine |

- `limits.sessions: auto` is the default. On a machine whose only model is local it still gives one, as today. With a model elsewhere it opens what the machine can carry.
- `limits.writers` keeps its meaning for those who wrote it.
- The places (`src/slots.mjs`) go from four to as many as `auto` may ever say, each with its ports, trees and lock.
- `peer room` says it, the page shows it, and a linked Peer with the right `work` reads it. Somebody from outside only learns whether there is room for their offer.

**A place that is promised is booked.** A bid that says "I can start now" holds the place for a few minutes. So two Peers that ask at the same moment are never promised
the same one. Without an award the place is free again.

## Both ways, by one gesture

```bash
peer link invite tower --may read,work --both --projects me/shop   # each of the two may give to the other and take from it
peer room                                                          # 2 of 5 sessions free here; what holds the rest
peer team                                                          # the same, for every machine
```

- **The right `work` is the yes**: `team.take` is `linked` by default. Nobody without that right gives anything.
- **What leaves is chosen by the person**: a project goes only to the neighbours named for it, and that is asked in the same gesture as the link.
- `--both` makes the two directions at once. `peer link here` does it for two Peers of one person on one machine.
- **A machine that nobody can reach asks for work itself.** It calls those it is linked to: "I have two places for these crafts". It receives offers, and later
  calls again with its news, its questions and its deliveries. So a laptop behind a router, or a machine that starts for the night, works like the others.

## Any work, any project

- **Any craft** ([35](35-any-kind-of-project.md)): an offer says the craft. What comes back is commits, or files with their hash: a shot, a voice, a document, a study, an answer.
  They are examined like commits are: what they are, their size, nothing that runs, no secret; then judged here.
- **A project that the neighbour does not have** comes with the offer: from a shared remote, or the files themselves. It becomes **a guest**: kept apart, without any approval
  of native commands, never merged nor pushed from there, removed when it is over. A project of the neighbour itself is never touched.
- A parcel may be large: it travels in parts, each with its hash, up to `team.parcel_mb`.

## Who gets what

`src/team/placing.mjs`, pure: the works that are due and the rooms that were said → who makes what, and why.

1. Able: the craft, the models, the system, the memory, the project allowed there.
2. A place that is free now, here included. When nobody has one, the work waits here rather than in a queue elsewhere.
3. Where it goes fastest: a model that nobody else waits for, the project already there, the time that such works really took there.
4. Several at once to the same neighbour, up to its free places. Never two works that share files at the same moment, wherever they are.
5. Looked at again at each turn: a place that opens, a neighbour that leaves, work that has not begun.

The mind reads this list and may choose otherwise, among those who are able. Two Peers may give to each other at the same moment; the circle and the depth of
[34](34-peers-that-work-together.md) stay, so a work never comes back to the one who gave it.

**Each machine is the master of its own room.** Nobody opens a session on another one: it is asked, and it answers. Its person's own work comes first, its limits are its own, and
`peer pause` or `peer hold` there ends what it does for others, who are told at once.

## Settings

```yaml
limits: { sessions: auto }     # how many works at the same minute: auto, or a number never passed
engine: { at_once: 1 }         # how many answers the local server gives at once
providers: { gateway: { at_once: 8 } }
team: { take: linked, keep: 1, parcel_mb: 200 }    # keep: places that others never get
```

## Decisions

| Question | Decision | Why |
|---|---|---|
| A central scheduler? | No | It would be one more machine to keep alive, and one that owns the others |
| Who says how much room there is? | The machine itself, at the moment it is asked | A number kept elsewhere is already false |
| May `auto` open ten sessions on ten cloud models? | Up to what the machine and the day's money allow, and it says why | The sandbox, the checks and the trees are still here |
| Two places for the same files? | No, never | Agents that share files succeed less often than one alone |

## Proof

- Pure: the table of limits, one by one and together; placing, with thousands of random rooms and works: never more than the places, never two works on the same files, no work lost.
- Real instances on one machine, with scripted models that take a known time: six pieces over three Peers with 1, 2 and 3 places, and the time it took next to one Peer alone;
  two that give to each other at the same moment; two that want the last place of a third; one that is full, one that fills up between the bid and the award; one that cannot
  be reached and asks by itself; a guest project; a shot of a film made by the only one that has a generator; one that is switched off with three works in hand.
- Left: machines that are really apart, real models, and how much sooner a real mission ends.
