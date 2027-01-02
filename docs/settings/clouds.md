# Models that are elsewhere

Peer works with the model of this machine, and no code goes to a model vendor. That changes when you name a model of a provider, and only for what you name it for. The provider may be commercial or not, or a gateway of your own.

```bash
peer keys add mistral                                     # you type the key, which is not shown
peer models add large --provider mistral <model>          # written in the catalogue, and used by nothing yet
peer models test large                                    # five questions: does it call a tool right
peer config set use.mind large                            # it decides, and the model of this machine writes
```

The third command is the first one that sends anything but your key: five short questions, with nothing of your projects. The last one is where your work starts to leave.

## What leaves, and for what

An agent sends what it reads: the issue, the files it opens, what the commands print. `peer models` and `peer doctor` say for each project which model is elsewhere and for what, and the page shows the same lines in its check-up.

| You write | What goes to that model |
|---|---|
| `use: { text: large }` | every step, and what Peer itself asks: the documents, the studio, the comparison of its tools |
| `use: { mind: large }` | [what decides after each step](../engine/mind.md): the request, the plan, the files that it looks at, what the steps found |
| `use: { document: large }`, `diagram`, `vision` | the documents, the diagrams, or the pictures, pages and films that are looked at |
| `agents: { reviewer: { model: large } }` | the steps of that agent |
| a step of the flow with `model: large` | that step |
| the same under `projects.<name>` | that project alone |

`grants: { cloud: false }` refuses them all, for this machine or [for one project](peer-yaml.md#what-the-agents-of-a-project-may-use). A repository says the same for itself with [`tools: { cloud: false }`](project.md#what-agents-may-use). One "no" is enough, whoever says it. The work then waits and says which model was refused, and by whom.

A server of your own network that asks for no key is not elsewhere: nothing leaves for a stranger. One that asks for a key counts as elsewhere, because it is often a gateway to somebody else. Peer cannot recognise a gateway without a key that sends your code further.

## The providers

| Name | Speaks | Name | Speaks |
|---|---|---|---|
| `anthropic` | anthropic | `xai` | responses, openai |
| `openai` | responses, openai | `cerebras` | openai |
| `google` | openai | `deepinfra` | openai |
| `mistral` | openai | `fireworks` | openai |
| `openrouter` | openai, responses | `huggingface` | openai |
| `deepseek` | openai | `minimax` | anthropic, openai, responses |
| `groq` | openai | `moonshot` | openai, anthropic, responses |
| `together` | openai | `zai` | openai |

The addresses were read on 2 January 2027 in the packages that the providers, or the makers of the AI SDK, OpenCode and OpenRouter, publish at npm. That of `google` in this language is in none of them: it was asked of Google itself, which wanted a key there and answered "not found" beside it. None of them has answered a question of Peer with a real key yet. The models and their prices are not here: they change every month, and your provider lists them.

Another one is added by its address, and a built-in one is changed the same way:

```yaml
providers:
  work:                                        # a gateway of your company
    url: https://models.example.com/v1         # what comes before /chat/completions, /responses or /messages
    speaks: openai                             # or a list, the preferred one first
    key: { command: "op read op://work/models/key" }
    header: api-key                            # where it goes; without it, where this language expects it
models:
  large: { kind: text, provider: work, model: vendor/large-model, context: 400000, vision: true, price: { in: 3, out: 15 } }
currency: EUR
```

`context` is how many tokens the model reads; without it, that of `engine`. `vision: true` says that it reads pictures. `peer models add` asks the provider for its list, so that a wrong name is refused at once, and takes the context from there when the list has it.

### Which tool goes with which

| `speaks` | The tool |
|---|---|
| `openai` | OpenCode, and any [tool of your own](peer-yaml.md#tools) |
| `responses` | Codex |
| `anthropic` | Claude Code, OpenCode |

What Peer asks by itself is in `openai` or `anthropic`. OpenCode takes the one that the provider prefers. A tool and a model that do not speak the same language are refused when the settings are read, with the tool that fits. Peer translates nothing between them: a gateway that does is one more provider.

Peer uses the keys of an API. Whether a subscription to a coding tool allows this is between you and its provider.

## The key

It is never written in `peer.yaml`, and never given as an argument, which your shell would remember.

| Where it is | How |
|---|---|
| in `~/.peer/keys.json`, readable by you alone | `peer keys add <provider>`, or `pass show models \| peer keys add <provider>`. `peer keys remove <provider>` forgets it here; at the provider it still works until you revoke it there |
| in a variable | `key: { env: WORK_KEY }`. The loop is a service: it does not see the variables of your terminal |
| said by a command of yours | `key: { command: "…" }`. Its answer serves for 15 minutes, in the memory of the program alone |

`peer keys` says which ones are there, never what they are. A key is not in what Peer prints, in its journals, in its errors, nor in what it gives to a command of your project.

The sandbox holds code that nobody has proven, so no key enters it, nor the address of the provider. An agent speaks to **a door** of Peer on `127.0.0.1`, behind a long word that serves for one call:

- It lets through the questions to the one model you chose, whatever model the agent asks for, and answers the list of models itself. Any other path is "not found".
- It adds the key outside. Nothing else of what the agent sends in its headers goes further, but the version and the options of the language `anthropic`.
- It leaves out of a question what would call something else: another model to fall back on, a faster price, a program or a server run by the provider, its web when the agent has none. Peer says what it left out.
- It closes with the call, whatever the end, and when the money is used.

Claude Code, Codex and a tool of your own receive that word on a command line: while the call lasts, another account of the same machine could read it in the list of processes, and ask questions to that model at your expense. OpenCode reads it in a file of `~/.peer`. Take that one on a machine that you share with people you do not trust.

## Money

With a `price`, for a million tokens in `currency`, Peer counts money; without one, tokens alone. `cached` is what is read again from the memory of the provider (without it, the price of `in`), `written` what is put there (without it, a quarter more).

```yaml
models: { large: { kind: text, provider: mistral, model: vendor/large-model, price: { in: 3, out: 15, cached: 0.3 } } }
limits: { spend: { day: 10, work: 4 } }        # 0, the default: no limit
```

- **Over the day's**, Peer waits for the next one, as it does for a low battery. `peer status` says so, and raising the limit starts it again.
- **Over a work's**, that work stops and says so. It counts since you last spoke of it: `peer retry` gives it as much again.

Both are looked at before each question, so the answers under way may pass them. `peer models` shows the last days, by role: the one that decides (`mind`), the one that makes (`hand`), the one that verifies (`judge`). `~/.peer/spend.json` keeps 92 days, and the journal of a work says what each of its steps used.

It is an estimate from what the provider says of each answer, and its invoice is what counts. What it bills beside the tokens, such as its searches on the web, is not seen from here. Where a server counts nothing, or an answer is cut before its end, Peer guesses from the length and says so. Set a limit at the provider too.

## When it does not answer

Too many requests, or a server that breaks: Peer waits as long as the provider says and asks again, six times at most, within `limits.agent_minutes`. Then it is a provider that does not answer: no task pays for it, and Peer tries again by itself. A key that is refused, a model that does not exist or an empty account waits for you, with what to do.

Nothing goes from one model to another by itself. You may name several that decide. The next one is asked only when the one before does not answer, or cannot be asked because its key is missing or the repository refuses it, and Peer says so:

```yaml
use: { mind: [large, default] }
```

The money of the day is not such a case: Peer waits for the next one.

To see whether a provider is there, Peer reads its list of models, which is free, and remembers the answer for ten minutes. It never buys a word for that.
