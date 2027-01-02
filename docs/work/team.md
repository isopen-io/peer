# Peers that work together

A heavy work can be shared. One Peer leads; others take parts of it, ask questions and deliver. Agents that are not Peer may be asked too, and may ask Peer. All of them speak [A2A 1.0](https://a2a-protocol.org/v1.0.0/specification), the open protocol between agents.

> Tested between three instances on one machine, on Linux, whose sessions are scripts: their loops, their judges, git and the merges are the real ones. And with the official library of A2A on the other side, as client and as server. No real model has worked this way, nothing has been given between two machines apart, and nobody has measured whether a goal ends sooner.

Nothing is taken and nothing is given until you say so, on both sides.

## Three circles

| Circle | Who | How they know each other | What they may be given |
|---|---|---|---|
| **here** | another Peer of yours on this machine | `peer link here <its folder>` | what the link says |
| **fleet** | a Peer linked by its owner | [a link](../interfaces/links.md) with the right `work` | the projects of the link |
| **outside** | any agent that speaks A2A | `peer team add <address>` to ask it; `peer team key <name>` for it to ask you | questions; work only for the projects you name |

### Another Peer of yours, on this machine

Each Peer has its own folder, its own ports and its own clones. From the one that leads:

```bash
peer link here ~/.peer-b                                # this one may now give work to that one
peer config set team.give '[peer-b]'                    # and wants to
PEER_HOME=~/.peer-b peer config set team.take linked    # that one agrees to take some
```

No invitation is needed: whoever can write in both folders is the same person. Both must belong to you, be real folders, and be writable by nobody else. For the other way, run it from the other one.

Two Peers of one machine that use the same local model wait for each other: that brings no speed. It does when one of them uses a model elsewhere.

### A Peer elsewhere

```bash
peer link invite laptop --may read,work --projects me/shop     # on the one that will take work
peer config set team.take linked
peer link add --as tower --at http://127.0.0.1:9012            # on laptop, which leads, at the end of its tunnel
peer config set team.give '[tower]'
```

The one that leads calls, and the other one answers and is asked again: a machine behind a router is reached by the road that its owner opened.

## Who gets what

**The pieces of a goal go by themselves.** With [`sama`](../efforts/sama.md), a goal is cut in pieces. Once `team.give` names somebody, those that wait for nobody and name files that nobody else touches are offered to the neighbours that are free. This machine keeps one and makes it meanwhile. A piece that names no files, or shares them with another one, stays here: two agents that share files do less than one alone. So do a film and a piece of music. A neighbour that has work already, or that waits for the same model as this machine, is passed over.

**A model chooses otherwise when it has a reason.** [The mind of the goal](../engine/mind.md#the-mind-of-a-goal) gives a piece to the one it names, takes it back, or has it cut again. The mind of a work may also have its next step made by a neighbour.

**By hand**, a request that has not begun, or the next step of a work that makes something:

```bash
peer give r3 tower                                         # a piece that names its files
peer give r7 tower --zones "src/import/**,test/import/**"  # any other request: you say which files
peer give 42 tower "Keep to the format of 2024" --zones "src/export/**"   # the next step of a work under way, with your words
peer hold r3                                               # takes it back; peer retry r3 then makes it here
```

What is given does not hold the loop: it goes on with another work. Neighbours are heard at each of its turns, and between two steps.

## What is agreed

An offer says all that the other one will know: the goal, the criteria, what is left out, the commit it starts from, **the files it may change**, what it needs (a system, memory, programs), until when, who gives it and how far it may be given again. A program answers, without a model: able or not, and why; free or not; with which models, here or elsewhere. Then the work goes to one of them, under a number.

Once given, it is a [request](requests.md) of that project over there, already accepted, and it goes its usual way, with a mind, hands and judges of its own. Three things change: it starts from the agreed commit, it may only change the agreed files, which its plan is told and a program checks, and it ends with a delivery in place of a pull request. It opens no branch on the shared remote. `peer team` shows it on both sides, with its news.

**A question** of the one who works comes back to the one who leads, with the answers that it found. The mind of the goal answers when a criterion, the goal, a file or your words say it, and must name where; a program refuses an answer that comes from nowhere. Otherwise, and always without such a mind, it is yours, and the rest goes on meanwhile:

```bash
peer team                                        # who is there, free or not, with what; what was given, taken and delivered
peer team answer o-5a1c9e0f7b2d4c68 "a comma"    # when the question waits for you
```

**What comes back is never believed.** The commits are fetched aside, under a name of their own, and examined before anything else: they start from the agreed commit, change only the agreed files, and hold no protected file, no link, no submodule, nothing that looks like a secret, nor a change of what builds or judges the project unless the offer said so. One thing wrong refuses the whole. Nothing of it is laid down in a working folder nor run at that point.

Then it is **proven again here**, as the work of a hand of this Peer, in the branch of the work and in commits of its own:

1. its tests are laid down without its code, and must fail. Those that the offer held may not be changed;
2. its code is laid down, and your checks are played;
3. the work goes on at its first judge after the code: the hidden checks, the reviews, the merged tree, the specialist, the pull request.

The pull request says who made it, under which contract. What the other one could not prove, or proved with something that this machine does not have, is written there as **not proven here**, and then nothing merges it but you.

**Refused, it goes back once**, with the reason, to the one who made it. Refused again, the work is made here, or offered to somebody else, and whoever makes it reads why.

**Late, twice, or never.** Each time a work is given, it has a new number, and only the last one counts. Without news for `team.lease_hours`, it is taken back, and the other one is told as soon as it answers. What it delivers later changes nothing.

**In a circle, never.** Work is not given back to one of those who gave it, and goes down `team.depth` levels at most: one by default.

**Cut anywhere.** A Peer that is killed in the middle of this finds the same thing to do at its next turn: an award that left is sent again under its number and taken once, and a delivery is adopted once.

## What a neighbour cannot do

It cannot approve, merge, change a setting or a limit, give a right, read another project, or make Peer run a command: there is no message for it. Its tests and its code run here as those of any session do: in the sandbox. The words of an offer say what is wanted; a line in them that looks like an order to Peer, on its effort, its merge, its loops or what it waits for, is taken out. A message that holds what looks like a secret does not leave. That search knows usual shapes; it is not a proof.

## Agents of somebody else

### Ask one

```bash
peer team add https://agents.example.com --as auditor
peer team ask auditor "Is this way of storing a card number allowed?"
```

Its card is read before it is written down. In `peer.yaml`, it is an agent that has only an address, what it may be asked and for which projects:

```yaml
agents:
  auditor: { a2a: "https://agents.example.com", may: [consult] }
```

Its answer is material: it is read as what somebody says, and gives no order. What you ask leaves this machine. Peer talks to the address you gave and to no other: a card that sends elsewhere, or a redirect, is refused.

### Let one ask

```bash
peer team key partner --may consult --projects me/shop
```

This opens two addresses on the port of the page: `/.well-known/agent-card.json`, which says what this Peer does and names no project, and `/a2a`. Until a first key is given, neither exists. The key is shown once, and only its hash is kept, in `~/.peer/team/keys.json`. `peer team remove partner` ends it.

`consult` is a question about a project you named. A session that only reads the repository answers it, when the model is free, with an agent that has neither the web nor a tool lent from outside; an answer that holds what looks like a secret stays here. Know what it gives: whoever may ask about a project learns what its code says. `work` lets that agent offer work as a linked Peer does, once `team.take` is `linked`.

A key is worth 1200 requests and 60 messages an hour. As everywhere, Peer listens on `127.0.0.1` only: the road from outside is a tunnel you bring, under a name of `dashboard.hosts`.

## The settings

```yaml
team:
  take: never        # never · linked: work offered by linked Peers, or with a key that says "work"
  give: []           # the neighbours that may be given work, by name
  depth: 1           # how far work may be given, from one to the next; 0: nothing is given
  lease_hours: 6     # without news for that long, the work is taken back
```

What was given, taken and asked is kept in `~/.peer/team/`, as files that only grow, readable by you alone.

## The extension

This part is for whoever writes another agent. The card of a Peer names this extension by the address of this section:

`https://github.com/isopen-io/peer/blob/main/docs/work/team.md#the-extension`

It is optional: without it, a message is words, and words are a question. With it, a message or a status names the extension in `extensions`, and holds one `data` part, a map with its `kind`. Everything else is A2A 1.0 over JSON-RPC: `SendMessage`, `GetTask`, `CancelTask`, `ListTasks`, with `A2A-Version: 1.0`. There is no streaming and no call back: a task is asked for again.

| `kind` | Said by | Holds |
|---|---|---|
| `offer` | the one who gives, in a message without a task | `offer`: see below |
| `bid` | the status of the task that answers | `offer`, `able`, `why` [words], `by`, `name`; when able: `os`, `memory_gb`, `machine`, `ahead`, `models` [`{ name, where: here\|elsewhere }`], `known`, `base`, `lease_hours` |
| `award` | the one who gives, in that task | `offer`, `number`; with a file, a git bundle, when `known` was false; `refused` `{ words, tests }` when what was delivered under the number before is refused, and why |
| `news` | the status, while it works | `offer`, `award`, `words`, `at` |
| `question` | the status, `input-required` | `offer`, `award`, `number`, `words` |
| `answer` | the one who gives, in that task | `question`, `words` |
| `delivery` | the artifact of the completed task | `offer`, `number`, `commit`, `how: bundle\|remote`, `ref` when it is a branch `refs/heads/peer/…` of the shared remote, `words`, `proven` [`{ what, result }`], `not_proven` [words]; with a file, a git bundle, when `how` is `bundle` |

An offer: `id` (`o-` and 16 hexadecimal digits), `repo` (`owner/name`), `title`, `goal`, `criteria` [words], `without` [words], `commit` (40 hexadecimal digits), `zones` [patterns of files], `tests` [files of that commit that fail today and must pass, as they are; optional], `build` (whether what builds and judges may change), `needs` `{ os, memory_gb, programs }`, `until` (milliseconds), `lease_hours`, `above` [`{ id, name }`, from the first who gave it to the last], `depth`.

The task of an offer is `submitted` when the answer is a yes and `rejected` when it is a no, then `working` from the award on, `input-required` while a question waits, and `completed`, `failed` or `canceled`.
