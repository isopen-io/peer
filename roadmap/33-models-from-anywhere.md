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

OpenCode also speaks `anthropic`, by a package of its own, and takes it where the provider prefers it. A tool and a model that do not speak the same
language are refused when the settings are read, with the one that fits. Peer translates nothing between them: a gateway of the trade that does is one more
provider, by its address. [The page for people](../docs/settings/clouds.md) names the providers and says where each address was read.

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

- It opens for every model of a provider, with a key or without: the address is not for the sandbox either.
- A question is a list of fields that it knows, for each language. The others are left out, and said: a fallback to another model, a faster price, and the
  tools that the provider would run itself, its web included unless the agent was given the web.
- The headers of the box stay there, but `anthropic-version` and `anthropic-beta`, without which Claude Code loses what it asks for.
- It knows who is behind, and the agent does not: it gives the longest answer the name that this provider reads.
- A key refused, an empty account and an unknown model end the call and go to the person. An agent whose provider went away has failed at nothing.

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
| `src/models/wire.mjs` | one request with its key, a stream read event by event, and what an answer says it used: for the two below |
| `src/models/talk.mjs` | `converse`: one exchange with tools, in the two languages, in one form for whoever calls |
| `src/models/door.mjs` | the door |
| `src/models/spend.mjs` | what was spent, by day, by work, by role |
| `src/models/reach.mjs` | whether a provider answers, without buying a word of it |
| `src/models/away.mjs` | what leaves for a model, for each project: `peer doctor`, `peer models` and the page |
| `src/ask.mjs` | `ask` for the studio and the documents; `minds` and `converseWith` for who decides |

```js
// src/models/talk.mjs. `agent` is what resolveAgent gives, with `speaks` and `provider`.
// messages: { role: 'user', text } · { role: 'model', text, calls } · { role: 'result', id, text, bad }   tools: { name, does, args: <JSON schema> }
// → { text, calls: [{ id, name, args, problem? }], usage: { in, out, cached, written }, stop: 'end' | 'calls' | 'length' | 'refused', kept? }
export const converse = async (agent, { system, messages, tools, minutes, most, role, signal }) => { … };
```

- The answer goes back as it came, `messages.push({ role: 'model', ...answer })`. `kept` holds the thoughts of a model that wants them back: whoever shortens
  the conversation takes `kept` out of all its messages.
- `problem` says why the arguments of a call cannot be read. The caller shows it to the model instead of playing the call.
- A conversation that is too long throws a `Stop` with `tooLong: true`. A provider that does not answer throws a `HostFailure`, which no work pays for.
- `speaks` and `provider` are there only with a provider: without one, nothing changes of what an agent is.

## Decisions

| Question | Decision | Why |
|---|---|---|
| Translate between the APIs? | No | Gateways of the trade do it, and a translation that is a little wrong is a model that looks stupid |
| A SDK for each provider? | No: two small clients over `node:http`, next to `yaml`, the only dependency. Not `fetch`, which gives up when a model thinks for five minutes before its first word, and follows a redirection with the key | The mind needs one exchange with tools, and nothing else |
| The day's money with a second model named? | Peer waits all the same | A limit that only changes the model would not hold what it was written for |
| Fall back from one model to another by itself? | Only to one that the person names (`use: { mind: [large, default] }`) | From here to the cloud is a decision of a person |
| Your subscription to a coding tool? | Peer uses keys of an API. What a subscription allows is between you and its provider | |

## Proof

- Two imitated providers, one for each language, and a third for the door: tools called, several at once, cut, refused, too many requests, a server that
  breaks, a key that is refused, and prices (`test/models-from-anywhere.test.mjs`, `test/door.test.mjs`, `test/models-commands.test.mjs`).
- The door, with a program in the real sandbox of Linux: it reads its environment, the processes and the files, and the key is nowhere. Another model is
  replaced, another path is refused, the limit ends the agent, and the door is closed after each call (`test/door-sandbox.test.mjs`).
- By hand, on 2 January 2027, in the real sandbox of Linux and through the door to an imitated provider that answers with a tool call, then a text: OpenCode
  2.7.0 in `openai` and in `anthropic`, Codex 0.180.0 in `responses`, Claude Code 2.1.358 in `anthropic`. The first two wrote the file they were told to write. Claude
  Code refuses to work without its permissions as root, which this machine is: with one command allowed (`grants.shell`), it ran that one and finished. The
  settings of `templates/opencode.json` are those of OpenCode 2, `@opencode/cli` at npm: `opencode-ai`, still at 1.19.6, does not know the command line of Peer.

## Left

- A real key at a real provider: none was there. Each may refuse a field that its packages do not tell of.
- The door on a Mac and on Windows: nono and WSL2 reach `127.0.0.1` as they reach the model of the machine, and nobody has looked.
- What a provider bills beside the tokens, such as its searches on the web. Its invoice is what counts.
- Claude Code, Codex and a tool of one's own receive the word of their door on a command line, where another account of the same machine can read it while
  a call lasts. OpenCode, looked at during its call, does not.
- A machine whose every work goes to a provider still installs and starts its own model server; `peer doctor` no longer asks for it.
- A gateway of your network that asks for no key and sends your code further is not recognised as elsewhere.
