# 34 — Peers that work together

## Goal

> How many sessions each Peer can open, work of any kind, and machines that nobody can reach: [36](36-room-and-shared-work.md).

A heavy work is shared. One Peer leads; others, on the same machine, in the fleet or elsewhere, take parts of it, ask questions, and deliver. Agents that
are not Peer may be asked too, and may ask Peer.

## What exists, read in the code on 2 January 2027

- `src/handoff.mjs`: another machine plays a *check*, by git. It can neither be given work nor asked a question.
- `src/interfaces/links/`: an instance follows another, with a key, signed requests and rights. A person uses it from a page; no agent does.
- `src/pieces.mjs`: a goal is cut into pieces that know what they wait for. They are made one after the other, here.

## One language, three circles

The language is [A2A 1.0](https://a2a-protocol.org/v1.0.0/specification), the open protocol between agents of the Linux Foundation: a card that says what an
agent does, messages, and tasks that are `submitted`, `working`, `input-required`, `completed`, `failed`, `canceled` or `rejected`. Peers speak it with each
other too, with one extension for what makes a contract. So there is one way to work together, and only trust changes:

| Circle | Who | How they know each other | What they may be given |
|---|---|---|---|
| **Here** | another Peer of the same person on this machine | `peer link here <its folder>`: whoever can write in both folders is that person | what the link says |
| **Fleet** | a Peer linked by its owner | [a link](../docs/interfaces/links.md), with the right `work`; every request is signed | the projects of the link |
| **Outside** | any agent that speaks A2A | `peer team add <address>` to ask it, `peer team key <name>` for it to ask Peer | questions; work only for the projects you name |

```mermaid
sequenceDiagram
  participant M as the mind that leads
  participant L as its laws
  participant B as neighbour B
  M->>L: give "the import" to whoever fits
  L->>B: offer: goal, criteria, zones, commit, what it needs
  B-->>L: bid, by a program: able, free, with which model (or rejected, and why)
  L->>B: award
  Note over B: its own mind, hands, judges and sandbox
  B-->>M: input-required: "two formats exist, which one?"
  M->>B: the answer, or the one of the person
  B-->>L: delivery: commits, and what was proven
  Note over L: believes nothing: zones, secrets, tests without the code, checks, judges
  L-->>M: accepted, or refused with the reason
```

## The contract

| In the offer | Why |
|---|---|
| the goal, the criteria, what is left out | the other one knows nothing else |
| the commit it starts from, and how to have it (a shared remote, or the commits themselves) | both work on the same thing |
| the **zones** it may change | two agents that share files succeed less often than one alone ([CooperBench](https://arxiv.org/html/2601.13295v1)): a part that cannot be separated is not given |
| what it needs: a system, programs, memory, a project known | a program answers, without a model |
| until when, and the lease: no news for that long, and the work is taken back | a neighbour may be switched off |
| who is above, and how deep | nobody gives work back to one of those who gave it; one level by default |

**What comes back is never believed.** A delivery is a set of commits and a claim. The leader fetches them aside, refuses them whole when one file is outside
its zones, protected, a link, or looks like a secret, then plays everything again at home: the tests must fail without the code, the checks pass on the merged
tree, and its own judges read. What it did not prove itself is said in the pull request, and never merges alone.

**A late or double delivery** changes nothing: each award has a number, and only the last one counts.

## What a neighbour may not do

It cannot approve, merge, change a setting or a limit, give a right, read another project, or make Peer run a command: a message holds words, a contract and
commits. Its questions go to the mind, and to the person when the mind may not answer. What leaves with an offer is what the link already lets that neighbour
read; anything that looks like a secret holds the message back.

Its words stay words: in the request that an offer becomes, a line that would be an order (an effort, a merge, a limit on the loops, what it waits for) is taken
out, and no title of it opens a section.

## The settings

```yaml
team:
  take: never            # never · linked: work that a linked Peer offers, within its rights
  give: []               # the neighbours that may be given work, by name
  depth: 1               # how far work that was given may be given again
  lease_hours: 6         # without news for that long, the work is taken back
agents:
  auditor: { a2a: "https://agents.example.com", may: [consult] }    # a foreign agent, for questions; with `projects`, it may have "work" too
```

```bash
peer link invite laptop --may read,work --projects me/shop    # on the one that will take work
peer link here ~/.peer-b                                      # two Peers of one person, on one machine
peer team                                                     # who is there, free or not, with what; what was given, taken, delivered
peer team add https://agents.example.com --as auditor         # an agent of somebody else, then: peer team ask auditor "…"
peer team key partner --may consult --projects me/shop        # the other way: it asks this Peer
peer team answer o-5a1c9e0f7b2d4c68 "a comma"                 # a question of a neighbour that waits for the person
peer give r3 tower                                            # by hand
```

## The modules

| File | Holds |
|---|---|
| `src/team/contract.mjs` | offer, bid, award, delivery: their form, what fits, what is refused. Pure |
| `src/team/a2a.mjs` | the card, the messages, the states, the envelope of A2A 1.0. Pure |
| `src/team/neighbours.mjs` | who can be reached, and by which carrier. The links bring theirs through `src/seams.mjs`, so the backend still imports no interface |
| `src/team/desk.mjs` | what was offered, taken, asked and delivered, both ways: `~/.peer/team/` |
| `src/team/parcel.mjs` | the commits: wrapped, fetched aside, examined. It lays down and runs nothing: adopting them as the work of a hand belongs to the goal |
| `src/team/answer.mjs` | the one who takes: the card, each message of A2A answered by a program, the delivery handed in |
| `src/team/give.mjs` | the one who gives: offer, award, hear, answer, take back, judge |
| `src/team/consult.mjs` | a question about a project, answered by a session that only reads |
| `src/team/outside.mjs`, `src/team/away.mjs` | the road to an agent of somebody else, and what "it does not answer" is |
| `src/interfaces/links/link-here.mjs` | `peer link here`: both folders must belong to the one who runs it |
| `src/interfaces/team/` | the address that listens: `/.well-known/agent-card.json` and `/a2a`, on the port of the page; they do not exist until a first key is given. Its keys, and `peer team` |

## Decisions

| Question | Decision | Why |
|---|---|---|
| A protocol of our own? | No: A2A, with an extension | Agents of others speak it, and its official library tests ours |
| Its library at run time? | No, only in the tests | One dependency, `yaml`. The part we need is small, and the library plays the other side in `npm test` |
| Who calls whom? | The one that leads calls; the other answers and is asked again | A link has one direction, and a machine behind a router is reached by a tunnel that its owner opens |
| Several hands in the same files? | No | See the zones |
| Does it go faster on one machine with one local model? | No: both wait for the same model. It does with a model elsewhere, or a second machine | The bid says it |

## Proof

- Pure: contracts that are wrong in every field, late, double, in a circle.
- Two and three real instances on one machine, with scripted agents: a goal whose pieces go to two neighbours, a question, one that is switched off in the
  middle, one that lies about its tests, one that writes outside its zone.
- The official A2A library calls Peer, and Peer calls an agent made with it.

## Built so far

Everything above this line but what "Left" says. [Peers that work together](../docs/work/team.md) is the page of whoever uses it, and holds the extension field by field.

Seen on Linux, on 2 January 2027: three instances on one machine, each with its own folder, port and clone, through real links: an offer to two, a refusal in
words, an award whose commit travels with it, an accepted request, a question and its answer, news, a delivery by bundle and by a branch of the shared remote;
refused whole: a file outside the zones, a protected one, a secret, a link, a hook; one neighbour switched off and its work given to another, its late delivery that
changes nothing, a circle refused on both sides. The library `@a2a-js/sdk` 1.3.0 asked Peer and Peer asked an agent made with it.

## Left

- The mind of a work may ask a neighbour (`consult`, [32](32-an-agent-that-decides.md)). For the rest, goals and tasks do not use it yet: nobody decides by itself what to give, nobody plays again what was delivered nor adopts it, `peer give r3 tower` does not exist, `hearAll` is called by no loop, and a request that
  came from an offer is made like any other. It must start from the given commit, keep to its zones, ask the one who gave it and end by a delivery, not by a pull request.
- The answer of a question of a neighbour by the mind that leads; today a person answers it (`peer team answer`).
- A key for a foreign agent that asks for one: it waits for the keys of [33](33-models-from-anywhere.md).
- Two machines apart, a real model on either side, macOS and Windows, and a measure: does a goal end sooner?
