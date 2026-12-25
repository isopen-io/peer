# peer.yaml

`~/.peer/peer.yaml` describes this machine and what you allow. `peer config` prints it with every default filled in. `peer config set <key> <value>` changes one value and keeps your comments.

A mistake is refused with the exact key. If you break the file by hand, Peer waits and says why; it never falls back to a default.

## engine

The server that runs the model.

| Key | Meaning |
|---|---|
| `model` | the model's name, as the server and the tools know it |
| `port` | local port |
| `context` | context size in tokens |
| `memory` | memory limit, passed to `serve` |
| `serve` | the command that starts it; `{model}`, `{port}`, `{context}` and `{memory}` are replaced |

Any server with an OpenAI-compatible API works with OpenCode. Codex also needs the Responses API, and Claude Code the Anthropic Messages API. A change here restarts the model.

## tools

`opencode`, `claude` and `codex` are built in. Any other program that drives a model is described by its command:

```yaml
tools:
  aider:
    run: aider --yes-always --no-git --model openai/{model} --openai-api-base {url}/v1 --openai-api-key local --read {rules} --message {prompt}
    env: { AIDER_ANALYTICS: "false" }
    read: [~/.local/share/uv]        # folders it needs, opened read-only
```

`{prompt}`, `{title}`, `{model}`, `{url}`, `{context}`, `{rules}` and `{box}` are replaced, already quoted. `{rules}` is the file of instructions, `{box}` the only home folder the sandbox lets it write to. The aider command is an example, not a tested integration: `peer test-agent` tells you whether a tool works.

## agents

| Key | Meaning |
|---|---|
| `tool` | the program that drives the model |
| `edit` | `false`: reads, does not change files |
| `web` | `true`: may search the web and read pages |
| `deny_commands` | shell commands it may not run, such as `rm -rf *` |
| `mcp` | MCP servers: `{ name: { command: [...], env: {...} } }` or `{ name: { url: "...", headers: {...} } }` |
| `instructions` | text added to its rules |
| `env` | environment variables |
| `model`, `url`, `context` | another model or another server, such as a second machine on your network |

`edit`, `web` and `deny_commands` are applied by OpenCode and Claude Code. Codex applies only `web`; a tool of your own applies what its command says. Whatever the tool does, the sandbox holds, and Peer undoes the changes left by a plan, a review or an acceptance test.

An MCP server started by `command` runs inside the sandbox too. Do not put a secret in `headers` or `env`: the model could read it.

## flow

A list of steps, in order.

| Key | Meaning |
|---|---|
| `step` | its name |
| `kind` | `plan`, `test`, `code`, `review` or `acceptance`; not needed when the name says it |
| `agent` | who plays it |
| `prompt` | your own prompt: an absolute path, or a path in the project's base branch |
| `tries` | attempts before the task stops |
| `minutes` | longest call to the model |
| `when` | for a review or an acceptance test: only when a changed file matches |

There is exactly one `code` step. `plan` and `test` come before it, reviews after it, and acceptance tests last. Peer always adds the claim at the start, the final checks on the merged tree, and the pull request. A task is merged automatically only if each of its test files failed on what it expects before the code, and if every review accepted that code. A test corrected on the way counts when its new version was proven the same way. If you change the flow while a task is under way, it goes back to its code, or to the review you added.

## What Peer may do alone

| Key | Values |
|---|---|
| `pick` | `label`: only labelled issues · `auto`: any ready issue it can check by itself |
| `merge` | `draft`: you merge · `auto`: it merges what is proven, not sensitive, and changes no existing test |
| `native` | `ask`: you approve each native build, once everything else passes · `auto`: they run outside the sandbox without asking |

## limits

`open_prs`, `free_disk_gb`, `battery_percent`, `agent_minutes`, `agent_silence_minutes`, `check_minutes`, and `build_lock`, a file that other builds on this Mac can share through `lockf`.

## projects

```yaml
projects:
  shop:
    repo: me/shop
    base: main
    enabled: true
    merge: draft                     # each project may override pick, merge, native, agents and flow
    agents: { reviewer: { tool: codex } }
```

Projects take turns, one task each.
