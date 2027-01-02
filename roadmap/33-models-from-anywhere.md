# 33 — Models from anywhere

## Goal

Any model, chosen by the person for each role: on this machine, on another one of the network, at a commercial provider or a free one. Local stays the
default. **Nothing leaves the machine unless a person names a model that is elsewhere**, and a repository may refuse it.

## What exists, read in the code on 2 January 2027

`models.<name>.url` names a server elsewhere, and every call says `Bearer local`: a server that asks for a key cannot be used. An agent in the sandbox
is given its address directly.

## Providers

```yaml
providers:                       # the usual ones are built in; this adds one, or changes an address
  work: { speaks: openai, url: "https://models.example.com/v1" }
models:
  large: { kind: text, provider: work, model: vendor/large-model, context: 400000, price: { in: 3, out: 15 } }   # price: for a million tokens, in `currency`
use: { mind: large, text: default }      # a large one decides, the one of this machine writes
limits: { spend: { day: 10, work: 4 } }  # then Peer waits, or stops that work
```

| `speaks` | The API | Who uses it |
|---|---|---|
| `openai` | `/v1/chat/completions` | most servers, local ones included; OpenCode, and any tool of your own |
| `responses` | `/v1/responses` | Codex |
| `anthropic` | `/v1/messages` | Claude Code; the mind when the provider speaks it |

A tool and a model that do not speak the same language are refused when the settings are read, with the one that fits. Peer translates nothing between
them: a gateway of the trade that does is one more provider, by its address.

**The key** is never in `peer.yaml`. `peer keys add <provider>` reads it from the terminal, never from its arguments, into `~/.peer/keys.json`, readable by
you alone; or the provider names where it is: `key: { env: NAME }`, `key: { command: "op read …" }`. `peer keys` says which ones are there, never what they are.

## The door

The sandbox holds hostile code: a key must not enter it. So an agent never speaks to a provider. It speaks to **a door of Peer's own** on `127.0.0.1`, open
for the time of one call, behind an address that serves once:

```mermaid
flowchart LR
  subgraph box[sandbox]
    hand[OpenCode · Codex · Claude Code]
  end
  hand -- "http://127.0.0.1:port/word/v1/… without a key" --> door["the door: one model, one call,<br/>counts tokens, adds the key"]
  door -- https, with the key --> cloud[(provider)]
  mind[the mind] -- https, with the key --> cloud
  hand -. "a local model: no door" .-> local[(model of this machine)]
```

The door lets through the calls of a model and nothing else: the paths above, the model that was chosen, whatever the agent asks for. It counts what is
spent from what the provider says, and closes when the limit is reached. Neither the key nor the address of the provider is in what it answers.

## Who agrees that code leaves

| | Says | Wins |
|---|---|---|
| `peer.yaml`, by naming in `use` or for an agent a model that is elsewhere | yes, for this machine or for one project | |
| `grants: { cloud: false }` in `peer.yaml` or `tools.cloud: false` in `project.yaml` | no | always |

`peer doctor` and the page say, for each project, which model leaves the machine and for what. A server of the network that has no key and a private address
is not "elsewhere".

## The modules

| File | Holds |
|---|---|
| `src/models/providers.mjs` | the providers built in, what each speaks, what fits what. Pure |
| `src/models/keys.mjs` | where a key is, and reading it at the moment it serves |
| `src/models/talk.mjs` | `converse`: one exchange with tools, in the two languages, in one form for whoever calls |
| `src/models/door.mjs` | the door |
| `src/models/spend.mjs` | what was spent, by day, by work, by role |

```js
// src/models/talk.mjs. `agent` is what resolveAgent gives, with `speaks` and `provider`.
// messages: { role: 'user', text } · { role: 'model', text, calls } · { role: 'result', id, text, bad }   tools: { name, does, args: <JSON schema> }
// → { text, calls: [{ id, name, args }], usage: { in, out, cached }, stop: 'end' | 'calls' | 'length' | 'refused' }
export const converse = async (agent, { system, messages, tools, minutes, most }) => { … };
```

## Decisions

| Question | Decision | Why |
|---|---|---|
| Translate between the APIs? | No | Gateways of the trade do it, and a translation that is a little wrong is a model that looks stupid |
| A SDK for each provider? | No: two small clients over `fetch`, next to `yaml`, the only dependency | The mind needs one exchange with tools, and nothing else |
| Fall back from one model to another by itself? | Only to one that the person names (`use: { mind: [large, default] }`) | From here to the cloud is a decision of a person |
| Your subscription to a coding tool? | Peer uses keys of an API. What a subscription allows is between you and its provider | |

## Proof

- Two imitated providers, one for each language: tools called, several at once, cut, refused, too many requests, a server that breaks.
- The door, with a program in the real sandbox: the key is nowhere in the box, another model is refused, another path too, the limit closes it.
- OpenCode, for real, through the door to an imitated provider.
- Left: a real key at a real provider.
