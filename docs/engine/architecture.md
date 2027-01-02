# Interfaces and backend

Peer has two sides. The **backend** does the work, on as many machines as you have. The **interfaces** are what people and programs use to follow it and to give it orders. In the code, a folder separates them: what is under `src/interfaces/` is an interface, and the rest of `src/` is the backend.

```mermaid
flowchart LR
  subgraph I[src/interfaces]
    cli[cli: the command] ~~~ console[console: the page, people]
    api[api.mjs: your programs] ~~~ remote[remote: SMS, WhatsApp, Telegram]
    links[links: from one instance to another]
  end
  subgraph N1[a node: src/]
    loop1[loop] --> steps1[steps, checks, sandbox] --> git1[(git)]
  end
  subgraph N2[another node: src/]
    loop2[loop] --> steps2[steps, checks, sandbox]
  end
  I --> N1
  links -. signed requests .-> N2
  git1 <-. branches, asked checks, verdicts .-> steps2
```

| Folder | Holds |
|---|---|
| `src/interfaces/cli/` | the commands you type, their help, the chat and the state in the terminal |
| `src/interfaces/console/` | the server of the page, the console of a fleet, the people who have their own address |
| `src/interfaces/remote/` | a phone: the channels, who speaks, what they may ask |
| `src/interfaces/machine/` | [the machine](../interfaces/sonde.md) an instance runs on: Sonde, and the terminals |
| `src/interfaces/links/` | the right of one instance to read and instruct another |
| `src/interfaces/team/` | the address that listens for agents of somebody else, its keys, and `peer team` |
| `src/interfaces/api.mjs` | the local API for your own programs |
| `src/` | the backend: the loop, the graph, the steps, the checks, the sandbox, the models, the studio, the documents |
| `src/mind/` | [who decides](mind.md): `acts`, `laws`, `moves`, `ledger` and `scene` without input or output, `mind` the conversation, `memory` the facts of a project, `said` your words to it, `work` the mind of one task with its acts played for real, `goal-rules` and `goal` those of [a goal](mind.md#the-mind-of-a-goal) |
| `src/team/` | [what Peers give to each other](../work/team.md): `contract` and `a2a` without input or output, `desk` what was agreed, `give` and `answer` the two sides, `parcel` the commits, `share` what goes to a neighbour and what comes back, `taken` a work that somebody else gave |
| `src/models/` | [the models that are elsewhere](../settings/clouds.md): who answers in which language, the keys, one exchange with tools, the door of an agent, what is spent |
| `tools/sonde/` | what reads and changes a machine, for that page and for the [application](../../examples/sonde/) of its own: [three parts](../interfaces/sonde.md#three-parts-that-evolve-apart) |
| `src/node.mjs` | what the services start on a node: the model server, the loop, a turn of work, the checks played for others |

**An interface may use the backend; the backend never imports an interface.** Two files name one: `src/cli.mjs`, the entry of every process, which loads the command line only when the words are not those of a node; and `src/seams.mjs`, the list of what lives beside the loop. `test/architecture.test.mjs` checks it, then removes the folder and starts a node without it.

## The backend on several nodes

Nothing central is needed. Each machine runs the same backend with its own `peer.yaml`, and they share only what git and GitHub hold:

- **Who does what.** A task belongs to whoever pushed its branch first. A machine that joins or leaves changes nothing for the others.
- **A check that needs another system** is asked and answered by git ([fleet](../settings/peer-yaml.md#fleet)).
- **A model on another machine** is one more name of the catalogue: `role: model`.
- **A part of a heavy work** goes from one Peer to another under a [contract](../work/team.md): a goal, a commit, the files that may change. What comes back is examined, then proven again here, as the work of a hand.
- **Several tasks on one machine** each have their slot, folder and ports.

A node opens no port by itself, except to its own machine: for its model, and for [the door of an agent](../settings/clouds.md#the-key) to a model that is elsewhere, while that call lasts. The page, the API and the phone are closed until `peer.yaml` opens them, so a node may work without any of them.

## Who decides

**The model chooses the way, the laws keep the gate.** Between two steps, `advance` of `src/pipeline.mjs` asks [the mind](mind.md) of the work what comes next:

```mermaid
flowchart LR
  step[a step ends] --> note[what it gave is written with the task]
  note --> mind{{the mind: looks, then one act}}
  mind -- refused, with the reason --> mind
  mind --> laws[the laws] -- allowed --> move[its move, written before it is played] --> next[the next step]
  mind -. no answer .-> flow[the step that the flow foresaw] --> next
```

`src/mind/work.mjs` is given what only the pipeline can do, and never imports it. It writes nothing of a task: the pipeline does, with the move that `src/mind/moves.mjs` gives. So there is one place where a decision becomes a state, and a mind that is silent, wrong or hostile leaves the engine as it is without one.

Why it is made like this: [an agent that decides](../../roadmap/32-an-agent-that-decides.md), [models from anywhere](../../roadmap/33-models-from-anywhere.md), [Peers that work together](../../roadmap/34-peers-that-work-together.md).

## A piece that is made elsewhere

The loop is the one that gives, at each of its turns and between two steps of another work (`share` of `src/team/share.mjs`): it hears its neighbours, brings what they say to the tasks, asks [the mind of each goal](mind.md#the-mind-of-a-goal), then offers what is due. It waits for nobody.

```mermaid
flowchart LR
  piece[a piece that is due] --> offer[offer, bids] --> award[award] --> away[the task is away: the loop goes on with another]
  away -- no news, refused, peer hold --> piece
  away -- a delivery --> examined{{examined aside}} --> adopted[adopted: tests without the code, then the code and the checks] --> judges[its first judge after the code, and all that follow] --> pr[pull request]
  adopted -- refused, once --> award
```

A task says where it stands in one field, `given`, which the loop alone writes; `~/.peer/team/` says what was agreed. Each thing is written before the next one is done, so a Peer that is killed finds the same thing to do. `carried` of `src/pipeline.mjs` plays the other side too: a request that came from an offer goes through the same steps, and ends with a delivery where the others open a pull request.

## The interfaces somewhere else

The page of one machine can follow and command the others, by [links](../interfaces/links.md): that machine is then the interface, and the others are the nodes. The [console](../interfaces/console.md) says which addresses exist, and who may do what.

The pictures of the README are taken from what runs, by `node docs/images/make.mjs`.

## Add one

1. Put it in `src/interfaces/`, in its own folder.
2. It reads the state with what `src/loop.mjs`, `src/requests.mjs` and `src/status.mjs` give, and orders what the command line can order: it has no way of its own to start work.
3. If it must live beside the loop, it exports `keep(settings)`, and its file goes in `src/seams.mjs`. It listens to nothing until a setting says so.
