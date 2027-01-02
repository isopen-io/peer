# peer.yaml

`~/.peer/peer.yaml` describes this machine and what you allow. `peer config` prints it with every default filled in. `peer config set <key> <value>` changes one value and keeps your comments.

A mistake is refused with the exact key. If you break the file by hand, Peer waits and says why; it never falls back to a default.

## mode

What Peer is on this machine. `peer setup` asks the first time; `peer setup companion` and `peer setup backend` choose it, or change it later.

| Mode | Peer | The settings it writes |
|---|---|---|
| `companion` | works by itself, day and night; you follow and steer it from its page | `dashboard.port` (8012, or the one you had), `dashboard.write: true`, `dashboard.machine: true`; the loop starts at the end of the setup |
| `backend` | does nothing by itself, and no page listens; you or your scripts give each command: `peer talk`, `peer run`, `peer make` | `dashboard.port: 0`; a loop that runs is left to you: `peer stop` |

These are ordinary settings: change any of them after, and `mode` does not put them back. Without a terminal to ask on, `PEER_MODE=companion` or `PEER_MODE=backend` answers the installer; with neither, nothing is chosen and `peer setup` says so.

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

## tier

The size of this machine: `auto` (by its memory), or 24, 48, 96, 128 to say it yourself. It changes speed, never what is checked. `peer doctor` prints it, with a verdict for each text model.

| Profile | Memory of the machine | Default `engine.memory` | Default `limits.free_disk_gb` |
|---|---|---|---|
| 24 | up to 40 GB | 20G at most, and 8 GB left free | 25 |
| 48 | 41 to 56 GB | 28G (a model may ask for 36) | 40 |
| 96 | 57 to 112 GB | 28G (64) | 40 |
| 128 | more | 28G (no cap) | 40 |

What you write yourself wins over these defaults. A model of the catalogue above the cap is served with a warning; above the memory of the machine it is refused, and the task waits for the setting. On 16 GB the default model (15.7 GB) is not expected to run: choose a smaller one, or one on another machine.

From 48 on, `peer design`, `peer draft` and `peer review` also work beside the task under way, one at a time. They only read, in a copy of the project of their own, with the model the task put in memory. They wait while it is lent to a generator or about to change, and while the machine is hot, on a low battery or short of disk. On 24, they are refused until the task ends.

## models

A catalogue, by name. `peer models` prints it, with what each project uses. Yours are added to these: `qwen4-35b`, `nemochonk-nano`, `flux2-klein`, `ltx-2.5`, `ace-step`, `stable-audio`, `qwen3-tts`, `whisper`, `demucs`, `audioseal`, `trustmark`, `c2patool`. `default` always means the `engine`'s own model.

| Key | Meaning |
|---|---|
| `kind` | `text`, `image`, `video`, `music`, `sound`, `voice`, `3d`, `diagram`, `stems`, `transcript`, `listen` or `mark` |
| `model` | its identifier |
| `context`, `memory`, `serve` | text: replaces the same key of `engine` while this model is served |
| `url` | text: it already runs elsewhere, for example on another machine; Peer then starts nothing |
| `provider`, `price` | text: [who gives it](clouds.md#the-providers), instead of `url`; and what [a million tokens](clouds.md#money) cost there |
| `vision` | text, with a `url` or a `provider`: `true` when it reads pictures |
| `run` | other kinds: the command that writes the file |
| `with_image` | the command used instead of `run` when the work starts from pictures: `{image}` holds their paths |
| `with_voice` | voice: the command used instead of `run` to lend [the recorded voice of a person](../work/studio.md#the-voices-of-people): `{voice_sample}` holds the recording, `{voice_words}` what is said in it |
| `options` | a list of pieces, each added at the end of the command, or of `config` when there is one, if every value it names is known |
| `voices` | voice: the names it accepts, each with a few words the text model reads to choose |
| `file` | other kinds: the extension it writes, such as `png` |
| `config` | a settings file for that command; its placeholders are written as JSON strings |
| `license`, `install` | shown by `peer models`, and `install` again when the program is missing |

`run` and `config` receive `{prompt}`, `{seed}`, `{model}`, `{lyrics}` (a file), `{out}` (the file to write), `{folder}` (its folder, for a program that chooses its own names) and `{config}`. In `run` they are already quoted.

`options` and `with_image` may also name `{width}`, `{height}`, `{seconds}`, `{frames}`, `{fps}`, `{voice}`, `{voice_notes}`, `{language}` (`fr`), `{language_name}` (`french`), `{bpm}` and `{key}`. [`peer produce`](../work/studio.md) fills them; its report says which settings a generator has no place for. `stems`, `transcript` and `listen` receive `{audio}`, the sound to read; `listen` also gets a `{prompt}`, what to tell of it. `run` and `config` may name them too, but the work must then give each one: otherwise Peer stops and names the model and the key. In `options`, such a piece is left out. To change a built-in command, describe your own under another name: a changed `run` would keep the built-in `options` and `with_image`.

```yaml
models:
  flash:   { kind: text, model: qwen3.8-flash-next, url: "http://192.168.1.20:8000", context: 65536 }
  z-image: { kind: image, file: png, license: Apache 2.0, model: filipstrand/Z-Image-Turbo-mflux-4bit,
             run: "mflux-generate-z-image-turbo --model {model} --seed {seed} --prompt {prompt} --output {out}" }
```

One text model is in memory at a time. When a step needs another one, Peer stops the first and starts the second; `peer models try <name>` downloads it beforehand. An issue that alternates between two models pays that change at each step, so prefer one model for a whole part. After updating from a version without this catalogue, run `peer stop` then `peer start` once.

### Programs that mark

A model of kind `mark` puts a [mark](../work/studio.md#the-mark) in a file and finds it again. It has its own keys:

| Key | Meaning |
|---|---|
| `layer` | `watermark` or `signature` |
| `run` | the command that reads `{file}` and writes `{out}` |
| `find` | the command that looks for the mark in `{file}` |
| `takes` | the formats it reads. For a watermark, `png`, `wav` or `mp4` (pictures only): Peer gives it that stream alone, then puts it back |
| `answers` | what `find` prints, as patterns: `found` and `absent`, and if it can tell, `other` and `broken`. An answer that fits none is "not checked" |

`{config}`, `{model}` and `{programs}` (the folder of Peer's own small programs, `marks/`) also work, and in `run` and `config`, `{signing_key}` and `{signing_certificate}`, the key of this machine.

### A server that already runs

`peer models add <name> <url> [<model>]` asks that server which model it holds, measures its speed, and writes the entry. Under 1 token a second nothing is written. The server must count its tokens (`stream_options.include_usage`). The address is used as you give it: over `http`, what the model reads crosses your network unencrypted.

### A model of a provider

`peer models add <name> --provider <provider> <model>` writes the entry, and nothing leaves this machine until "use" or an agent names it. `providers` adds one that is not built in, or changes its address. `currency` is that of the prices, `USD` by default. [Models that are elsewhere](clouds.md) says the rest: the languages, the keys, what leaves, and the money.

### Measures

`peer models test <name>` runs one small job, always the same, with a text model or an image, video, music, sound or voice generator. `all` takes every model in use. The result, a failure included, stays in `~/.peer/measures.jsonl`, and the file made in `~/.peer/measures/`. `peer models` shows the last one made on this machine with today's description of the model, or "never run here".

- A text model must answer five tool calls exactly; its speed comes from the server's own count of tokens. At a provider, only the five calls are played, and what they cost is said.
- A file passes the checks of the [studio](../work/studio.md): readable, not black, not still, not silent. Nobody judges whether it is beautiful: look at it.
- For a generator, memory is what the whole machine used more than before, other programs included. The first run also counts the download in its time: run it twice.

## use

Which model serves each kind of work. It may be written for the machine, for a project, and for a part of a project.

```yaml
use: { text: default, image: flux2-klein, video: ltx-2.5, music: ace-step, sound: stable-audio, voice: qwen3-tts, diagram: default }
```

The choice closest to the work wins: machine, project, part, then the `model` of a step in the flow. `use.text` applies to every agent; an agent that names its own `model` at the same level keeps it. `diagram` accepts a text model, which then writes Mermaid or UML. `document` is the text model that writes documents, presentations, workbooks and designs for `peer make`; without it, that of `text`. `vision` is the model that [sees for those that do not](../work/pictures.md#seeing); without it, that of `text` when it sees, then the one Peer comes with. `mind` is the model that decides, or several of them: the next one is asked [only when the one before does not answer](clouds.md#when-it-does-not-answer); without it, that of `text`. `transcript` is the one that [hears what you give](../work/pictures.md#hearing), and checks the words of the studio. `stems` and `transcript` have no default: `peer config set use.transcript whisper`, `peer config set use.stems demucs`. `mark` has none either, and accepts a list, so that several programs each add their layer: `peer config set use.mark '[audioseal, c2patool]'`.

### peer make

`peer make <kind> "<description>"` makes one file with the model chosen for that kind: `-p` and `--part` say for which project and part, `--model`, `--out`, `--seed`, `--lyrics <file>` and `--image <file>`, the picture to start from, do the rest. A 3D model that only reads a picture needs no description. The text model leaves the memory meanwhile. Peer checks that the file is what its kind says, never replaces an existing one, and writes a `.json` beside it with the model, its licence, the words and the seed. Pictures, sounds and videos say in their metadata that a model made them, and carry the layers of `use.mark`.

The command is a program you installed and it runs with your rights, outside the sandbox. No agent can start it. A task may ask for files with a [list](project.md#media) that you approve.

`document`, `slides`, `sheet`, `diagram`, `design` and `file`, which is any other one under the name that `--out` gives it, are written by a text model instead: `peer help documents`. `--from <file>` starts from an Office file, a script or a text that exists.

## toolbox

```yaml
toolbox:
  download: auto                 # auto, ask (peer toolbox add <name> first) or never
  packages: any                  # or listed: nothing outside the list below and yours
  computer: ask                  # or never: no program of a model leaves the sandbox
  python: [reportlab==4.2.5]     # yours, beside the list below
```

What a script or [a tool](../work/tools.md) may ask for. The list that Peer comes with, for files: `python-docx`, `python-pptx`, `openpyxl`, `matplotlib` and `pypdfium2`, which brings Pillow. The model names its need as [Python itself defines it](https://packaging.python.org/en/latest/specifications/inline-script-metadata/), Peer fetches it once from PyPI with `uv` or `pip`, and keeps it under `toolbox/` in its own folder. Nothing is installed in your system.

- Each package of the list, and each one it depends on, has its exact version and its hash in [toolbox/](../../toolbox). A package you add has its version only.
- Only built packages are taken: one that must be compiled would run its code with your rights.
- The script runs in the sandbox, in an empty folder. It reads the repository and writes one file. On Linux it has no network; the rule for macOS is written and was not run on a Mac yet.
- With `packages: any`, a name that is not in the list is fetched too: its latest version, or the one asked for, published for two weeks at least. It takes `uv`, and `npm` for a package of Node, whose own scripts never run. With `listed`, or where [agents have no web](project.md#what-agents-may-use), it is refused, and the model is told what there is. `peer toolbox` shows what was fetched, and what was asked for.
- A language or a program that is missing is fetched with [mise](https://mise.jdx.dev), if you installed it, under the same setting.
- It needs Python 3.10 or later. macOS brings an older one: `brew install uv`, and Peer has uv fetch it.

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
| `web` | `true`: may search the web and read pages. By default only the `researcher` has it: it talks with you and plans, and cannot change the project, so a hostile page never speaks directly to the agent that writes code |
| `search` | OpenCode's search engine: `exa` (default) and `parallel` need no key; `tavily`, `firecrawl` and others want theirs in `env` |
| `deny_commands` | shell commands it may not run, such as `rm -rf *` |
| `mcp` | MCP servers: `{ name: { command: [...], env: {...} } }` or `{ name: { url: "...", headers: {...} } }` |
| `instructions` | text added to its rules |
| `env` | environment variables |
| `model` | a name of the catalogue, or a model's own identifier |
| `vision` | with an identifier and a `url`: `true` when that model reads pictures |
| `url`, `context` | with an identifier: another server, such as a second machine on your network. A name of the catalogue says both itself |
| `a2a`, `may`, `projects` | an agent of somebody else, which speaks A2A: its address, `https://…` or the end of a tunnel `http://127.0.0.1:<port>`, what it may be asked (`consult`, the default, and `work`) and the repositories it may be given work for. It has nothing else and plays no step of a flow: [Peers that work together](../work/team.md#agents-of-somebody-else) |

`edit`, `web` and `deny_commands` are applied by OpenCode and Claude Code. Codex applies only `web`; a tool of your own applies what its command says. Whatever the tool does, the sandbox holds, and Peer undoes the changes left by a plan, a review or an acceptance test.

The words of a search go to that search engine, outside this machine. The rules tell the model to use public technical words only, but nothing can check it: give the project `grants: { web: false }` where that is not acceptable. [The research before the work](../efforts/research.md#what-leaves-your-machine) follows the same rules.

**Pictures.** The default model reads them. Peer fetches those that an issue shows (hosted by GitHub, 8 at most, 20 MB each) and hands them to every step; in an acceptance test the model also [looks at the screen](project.md#acceptance-test), and one that cannot is recorded in the pull request. `--language-only` in `engine.serve` turns this off and saves about 4 GB of memory. `peer doctor` shows the model a picture to be sure.

An MCP server started by `command` runs inside the sandbox too. Do not put a secret in `headers` or `env`: the model could read it.

## flow

A list of steps, in order: those of a work whose plan asks for no others. With `steps: auto`, the default, [the plan chooses the steps](../work/steps.md) that its need asks for, among these and its own. `steps: flow` always plays this list. [`decide: flow`](#what-peer-may-do-alone) leaves the steps to it between two steps as well.

| Key | Meaning |
|---|---|
| `step` | its name |
| `kind` | `plan`, `spec` (a fresh session reads the plan before the tests), `make` (makes anything, from the words of `what`), `test`, `code`, `hidden`, `review`, `security` or `acceptance`; not needed when the name says it |
| `agent` | who plays it |
| `model` | a text model of the catalogue for this step only |
| `prompt` | your own prompt: an absolute path, or a path in the project's base branch; for `security`, it adds to Peer's own |
| `tries` | attempts before the task stops |
| `restarts` | for the code: how many times the task starts again from its proven tests, another way, when its tries, the hidden checks or a review have all failed (1 in the default flow). For the plan: how many times the task is planned again once those starts have failed too, which throws away its tests and its code (0) |
| `join` | for `hidden`, `review` and `security` steps that follow each other: those with the same name read one version, and the code gets one list of corrections |
| `minutes` | longest call to the model |
| `what` | for `make` and `review`: what this step makes, or what it verifies, in your words |
| `back` | for a `review`: the step before it that corrects what it refuses (by default, the one that made something last) |
| `always` | `true`: no plan may leave this step out |
| `when` | for a review or an acceptance test: only when a changed file matches |

These steps and their loops form [a graph](../engine/graph.md), which `peer graph` shows. Peer checks that every loop ends: whatever the flow, checks that fail on the merged tree send a task back three times at most, or as often as [`loops`](#loops) says.

There is at most one `code` step, and at least one step that makes something, `code` or `make`. `plan` and `test` come before the code, hidden checks and reviews after it, and acceptance tests last. A `review` follows the last step that makes something.

A `hidden` step has another session list the requirements of the issue and write a test for each, once the code exists. Peer keeps the files that depend on the task, out of the sandbox, and plays them; the builder only learns which requirement fails. When one fails, a session first says whether it asks more than the issue does, and an unfair one is set aside. They are played again on the merged tree. The pull request lists each requirement, proven or not. Without any usable hidden check, the task goes on and the pull request says so, but it never merges by itself. Its agent must be allowed to edit: use `examiner`, not `reviewer`. **If your `peer.yaml` already lists a `flow`, add this step yourself.**

 Peer always adds the claim at the start, the final checks on the merged tree, and the pull request. A task is merged automatically only if each of its test files failed on what it expects before the code, and if every review accepted that code. A test corrected on the way leaves the pull request to you. If you change the flow while a task is under way, it goes back to its code, or to the review you added.

### The security review

A project marks the zones it guards with [`security: true`](project.md#zones-and-checks). When a changed file is in one of them, Peer adds a `security` step after the reviews, even if your flow has none: no pull request opens without its agreement. The mark is read from the base branch, never from the task's. Name the step in your flow to choose who plays it:

```yaml
  - { step: security, agent: reviewer, model: qwen4-35b }
```

- By default the agent and the model of your last review play it. Give it another model than the one that writes the code: otherwise the pull request says that they are the same.
- Peer first looks, without a model, for the secrets it recognises (private keys, tokens of well-known services, long values given to names such as `password`). A secret that was committed on the way and not pushed is taken out of the branch's history.
- The session receives the list of the guarded files that changed, and fixed questions: access, input, secrets, cryptography, failure. It is told to leave the rest alone; nothing prevents it from reading more.
- A finding sends the task back to its code, like any review. An answer that cannot be read is asked once more, then stops the task.
- If the change is no longer the one it has read, for example because the base changed the lines around it, it reads it again.

It is a model's opinion and a list of patterns, not an audit.

### The automatic merge

With `merge: auto`, or with [the effort `sama`](../efforts/sama.md#what-it-merges), a pull request merges by itself only if all of this is true of its last commit:

- every check passes on the merged tree; one that fails there as it does on the base is not green;
- its tests failed before the code, its hidden checks pass and none was doubtful, even when [its plan](../work/steps.md#code-without-its-tests) chose other steps. A change that holds only words owes neither these nor a check: its reviews judge it;
- every review of the flow has accepted this very change, and the security review left no finding, even minor;
- a screen it touches was verified, and nothing stayed unverifiable;
- it is not sensitive, brings no media, corrects no proven test, changes no existing one, made no choice in your place, adds nothing that looks like a secret;
- nothing in it needed your approval to run outside the sandbox;
- neither the title nor a label of its issue is one the project [leaves to people](project.md#issues), and the issue is still open and ready;
- [its specialist](../work/specialist.md) has read this very version, with all that the team wrote there, and accepts it; nobody said not to merge it;
- the project's CI workflow (`ci.workflow`) ended with success on that commit, from a `pull_request` or `push` event, and no other check of the pull request is red or still running. A run that is missing, skipped or cancelled is not a pass: a project without CI never merges by itself.

Peer does not wait in front of the CI: it goes on with other tasks and looks again at each turn. When the first conditions hold, it marks the pull request ready, since some projects only then start their CI. If others changed the same zones meanwhile, the base is joined and everything is judged again, three times at most. GitHub is given the proven commit and refuses the merge if the branch has moved. Turning the pull request back into a draft, or asking for changes, holds it. Your words may take some of these conditions away, never all: [your orders](../work/specialist.md#your-orders).

`peer status` gives each reason that holds a merge. `peer close <issue>` looks at once. The task's journal records the merge, with its commit and its CI run. If the CI of the base is red after it, you are told, until a later run is green. Between Peer's last look at the base and GitHub's merge a few seconds remain, during which someone else may push to the base.

## hooks

Your own commands, run on this machine in the working tree around a flow step: `before` the step, `after` it. A hook with no selector runs for every step; `step`, `kind` and `agent` narrow it, and every selector present must match. `{issue}`, `{branch}`, `{step}`, `{kind}` and `{agent}` are replaced in `run`. `minutes` bounds one hook; without it, it runs as long as it takes. A hook that exits non-zero is a failure of the machine, not of the task: the step is not written down and is played again.

```yaml
hooks:
  before:
    - run: "echo starting {step} for #{issue} on {branch}"
    - run: "make lint"
      kind: review
  after:
    - run: "peer notify done #{issue}"
      step: code
```

Hooks belong to the machine only: a repository cannot grant itself one, and `hooks` in a `project.yaml` is refused.

## What Peer may do alone

| Key | Values |
|---|---|
| `pick` | `label`: only labelled issues · `auto`: any ready issue it can check by itself |
| `decide` | `model`: after each step, [the mind](../engine/mind.md) of the work chooses what comes next, within laws that it cannot change · `flow`: the steps follow each other |
| `mind` | what a decision may cost, for the machine: `acts`, the decisions of one work or of [a goal](../engine/mind.md#the-mind-of-a-goal) (`{ low: 30, medium: 80, high: 200 }`, and no number with `max` and `sama`), and `looks`, how often the mind may look before each one (12) |
| `steps` | `auto`: the plan of each work chooses [the steps that it needs](../work/steps.md) · `flow`: always those of `flow` |
| `questions` | `ask`: a product choice stops the task until you answer, for example with `peer talk <issue>` · `decide`: Peer takes the option that is easiest to undo, says so in the pull request, and leaves you the merge. It still stops for security, personal data, money, or what cannot be undone |
| `lead` | `ask`: next steps when you say `peer lead` · `idle`: with nothing left to do, the loop reads the project and proposes its next step, one at a time. You accept, change or drop it: [following a project](../work/hub.md) |
| `merge` | `draft`: you merge, except with [the effort `sama`](../efforts/sama.md#what-it-merges) · `auto`: it merges what is proven here and green on your CI, under [these conditions](#the-automatic-merge) · `never`: you merge, whatever the effort |
| `specialist` | `auto`: each open pull request is read by [a specialist made for it](../work/specialist.md) · `ask`: only those you name with `peer review <issue>` |
| `research` | `auto`: before the work, a session reads [what the web says of it](../efforts/research.md) · `never`: no research. The plan may still read the web if its agent has it |
| `effort` | `low`, `medium`, `high` or `max`: [how far Peer goes](../efforts/README.md) · `sama`: Peer works and merges by itself, in pieces, until [your goal is reached](../efforts/sama.md) |
| `native` | `ask`: you approve each native build, once everything else passes · `auto`: they run outside the sandbox without asking |
| `assets` | `ask`: you approve the [media](project.md#media) a task asks for, before anything is made · `auto`: Peer makes them; the pull request still waits for you. The effort [`sama`](../efforts/sama.md) does not ask |

## loops

How often each loop may be played, for the machine or under one project. It speaks over the `tries` of the flow; the words of a request speak over it. [The graph](../engine/graph.md#your-limits) says how to ask in your own words.

```yaml
loops:
  most: 20                    # no limit goes over it, whoever asks
  limits: { merge: 5 }        # by step: 5 readings, so 4 corrections at most
  large:                      # for a long list of criteria
    from: 8                   # 0: never
    limits: { spec: 3 }       # the plan is read before the tests
```

The names are those of the graph; a wrong one is refused with the list. A task under way keeps the settings of the day it started.

## limits

`effort_hours`: the hours of work that one subject may take with the efforts `low`, `medium` and `high`, since you last spoke of it: 2, 8 and 24. `0` sets no end. `max` and `sama` have none: [how long it goes on](../efforts/README.md#how-long-it-goes-on).

`open_prs`, `free_disk_gb`, `battery_percent`, `agent_minutes`, `agent_silence_minutes`, `check_minutes`, `make_minutes` (one call of a generator), `studio_minutes` (the longest turn of the [studio](../work/studio.md#in-the-loop), 60), `studio_hours` (its hours, such as `"22-7"`; none by default), and `build_lock`, a file that other builds on this Mac can share through `lockf` (`flock` on Linux). It is `/tmp/peer-build.lock` on a Mac, and has your account's number in its name on Linux, where one account cannot open the lock of another in `/tmp`: a lock that cannot be opened stops the work and blames no task.

`spend: { day, work }`: the money for the models that have a `price`, in `currency`; `0`, the default, sets no limit. [Over the day's Peer waits, over a work's that work stops](clouds.md#money).

`writers`: how many tasks may be under way at the same minute, 1 to 3. The default is 1, on every machine: whether two finish sooner than one after the other has not been measured. Above 1, and never more than the memory of this machine allows:

- Two tasks go together only when their plans touch different zones, name their files, and use the same local model. The others wait, and `peer status` says for what.
- One task at a time uses the simulator, the emulator or a check marked `host`. On Linux and Windows, a project with acceptance targets runs alone: nothing there would keep one task away from the application another one is testing.
- The first slot is the main one: it alone changes the model, makes media, runs the studio and follows the pull requests. The others let go first, between two steps, when this machine is hot or short of battery or disk.
- Checks still take turns through `build_lock`, and the model server answers one request at a time unless `engine.serve` says otherwise. A model that waits for its turn writes nothing, and `agent_silence_minutes` counts that silence.
- Each slot has its own work tree, sandboxes and build products, so it needs their disk space.

## fleet

Several machines may work on the same projects. Each has its own `peer.yaml`, with the same machines and its own `name`. They share git and GitHub and, where their owner linked them, what `peer link invite` lists: a task belongs to whoever pushed its branch first, and the others take the next one. Without this section, a machine works alone.

```yaml
fleet:
  name: desk                         # this machine
  machines:
    desk: { role: writer, os: macos }
    tower: { role: writer, os: linux }
    big: { role: model, model: owner/large-model, url: "http://192.168.1.20:8010" }
use: { text: big }                   # a machine that serves a model is one more name of the catalogue
```

| Role | Does |
|---|---|
| `writer` | takes tasks, and plays the checks another machine cannot |
| `bench` | takes no task; `peer bench` runs there when you ask |
| `model` | takes no task, serves `model` at `url`; `context` and `vision` as in [models](#models). Peer does not protect that address: keep it on a network you trust |

`peer fleet` lists them, and `peer doctor` says whether the served models answer.

**A check that needs another system** goes through git: the machine that has the task pushes `refs/peer/ask/<branch>`, a writer with the right `os` looks every two minutes, and answers with `refs/peer/verdict/<branch>`. A request only names checks. The commands come from the project file of the base branch, and run in the sandbox of the machine that plays them, on the current commit of a branch of Peer. A check marked `host` is never played for another machine. A verdict counts for one commit; no answer within `check_minutes`, a refusal or a cut never counts as a pass. A check that fails there is played on the base too: only what the task adds sends it back to its code, and one that was already red holds it until you repair the base. A check asks for it with `on` in project.yaml, when no CI job is named for it. Whoever can push to the repository can write these refs, as they can push a branch: a verdict is worth what that right is worth. When that machine fails for a reason of its own (its network, an installation, a taken lock), it is no answer: it plays the question again, three times at most, then says so, and is asked again an hour later, twice at most.

## team

Work given to other Peers, and taken from them: [Peers that work together](../work/team.md).

| Key | Meaning |
|---|---|
| `take` | `never` (the default), or `linked`: work offered through a link with the right `work`, or with a key that says so, becomes an accepted request of its project |
| `give` | the neighbours that may be given work, by the name they have in `peer team`; none by default |
| `depth` | how far work may be given, from one Peer to the next: 1 by default, 5 at most, and 0 gives nothing |
| `lease_hours` | without news of a neighbour for that long, its work is taken back: 6 by default |

## notify

You are told of what needs you: a task that stopped, a question, a proposal, a finished film or track, a machine that blocks Peer. Once each, one notice an hour at most for the same task or cause, and several at once make one. An open pull request does not ring: `peer status` lists it.

| Key | Says |
|---|---|
| `remind_after` | hours before a second and last notice about what still waits (12). `0`: never a second one |
| `done` | `true`: also be told when an issue is delivered, merged and green (`false`) |

`peer remind <issue> [hours]` tells you once more, later, if it still waits. Nothing leaves this machine, unless you name people in `remote.notify`.

## remote

Who may command Peer by SMS or WhatsApp: `channels`, `people` and what each `may` do (`read`, `control`, `talk`, `approve`, and `admin`, which only serves the console), `notify`, `approve` (`never`) and `poll_seconds` (20). Nobody by default. [Peer from a phone](../interfaces/remote.md) explains each, how to set it up, and what it costs in trust.

## When something is missing

`peer status` names what holds Peer back, for how long, and what ends it.

| Cause | What happens |
|---|---|
| paused, disk below `free_disk_gb`, battery below `battery_percent` and unplugged | nothing new starts |
| network or GitHub down | the task under way goes on up to its merge, requests made here and the studio go on; taking an issue, joining the base and the pull request wait. No task pays for it |
| the model server does not answer | started again once; after half an hour without an answer Peer pauses and tells you. As long as the studio has work, it goes on |
| this machine is hot | said, nothing else |

## api

`port`: where `peer talk`'s conversation is offered to your own programs, on this machine only. `0`, the default, keeps it closed. [Requests](../work/requests.md) says how to use it.

## dashboard

What `peer status` says, in a page. `peer dashboard` serves it until Ctrl-C and prints its address.

| Key | Says |
|---|---|
| `port` | the loop serves it there while it runs, on 127.0.0.1 only. `0`, the default: only with `peer dashboard` |
| `write` | `true`: also pause, resume, ask, answer, accept, send a task back and retry it from the page (`false`) |
| `machine` | `true`: [Sonde](../interfaces/sonde.md) shows this machine whole, to whoever has the right `machine` (`false`) |
| `change` | the parts that Sonde may change here, for whoever also has `control`: `devices`, `kernel`, `power`, `storage`, `network`, `services`, `identity`. `[]`, the default: none. Needs `write` |
| `terminal` | `true`: a terminal of this machine in the page, as the user who runs Peer, for whoever has the right `terminal` (`false`). Needs `write` |
| `hosts` | the names under which your own tunnel shows it, such as `[mac.example.ts.net]` |

The page draws the way of each task: its steps, the time each took, and each loop with its count. "Details" also lets you send the task back to its plan, its tests or its code with your words, as `peer back` does, or retry a stopped task. What the [mind](../engine/mind.md) of a work chose is among its moves. A step ahead cannot be reached. "What holds what" shows the open issues in the order their dependencies allow, and those that wait for each other.

The address holds your key after the `#`, the same as the [API](../work/requests.md)'s: whoever has it reads your work, so do not share it. A browser never sends that part. The page keeps it until the tab is closed.

When Peer stops, another program of this machine may take the port. So before each request the page asks for a proof that Peer is there, and shows its key only then; whatever answers without knowing the key is told nothing, and the page forgets the key. Do not load an old page again before you see Peer run: run `peer dashboard`. A fixed `port`, and the API's, are also closed to everything in the sandbox (on Linux, from 6.7 on).

**From a phone.** Peer opens nothing to the network. Bring a tunnel: `tailscale serve`, or `ssh -L 8012:127.0.0.1:8012` (the same number on both sides, or the page refuses), and for the first one add its name to `hosts`. A request that arrives under such a name, or with the headers a relay adds, must give the 6-digit code of a person paired with `peer remote pair` for each change; a code opens once, five wrong ones close this way for a quarter of an hour, and twenty in a day close it until you run `peer dashboard` on the machine. `remote.people.<name>.may` needs `control` to pause, resume, retry and send a task back, `talk` for the requests. A tunnel that shows itself as `localhost` and adds no header, as `ssh -L` does, counts as this machine: whoever holds both it and the key needs no code. Do not use a plain port forward that others can reach.

[The console](../interfaces/console.md) says what the page shows and does, [links](../interfaces/links.md) how it follows other instances, and [people of the console](../interfaces/console-people.md) how somebody else gets an address of their own.

The page never approves native code, media, or a finished film. It merges nothing at GitHub. For a project whose pull requests Peer keeps itself, someone with `control` merges or refuses there, and only the commit they have read: [projects](../work/projects.md).

## projects

```yaml
projects:
  shop:
    repo: me/shop
    base: main
    enabled: true
    merge: draft                     # each project may override pick, merge, native, agents, use and flow
    agents: { reviewer: { tool: codex } }
    use: { text: qwen4-35b }
    parts:
      - { part: web, labels: [web], use: { text: default, image: z-image } }
      - { part: player, titles: ["/player|codec/i"], agents: { reviewer: { model: default } } }
```

`parts` gives each part of a project its own models. An issue belongs to the first part with a matching label or title; `labels` and `titles` are patterns, as in project.yaml. A part may set `use` and `agents`. The pull request names the models that worked.

`forge` and `origin` say where a project lives; `peer init` and `peer connect` write them ([projects](../work/projects.md)).

| | |
|---|---|
| `forge` | `github` (the default): tasks and pull requests are at GitHub, in `repo` · `peer`: Peer keeps them on this machine |
| `origin` | with `forge: peer`, the address of the git server. Absent: the project is on this machine alone |

Projects take turns, one task each.

### What the agents of a project may use

```yaml
mcp:                                 # servers this machine knows, by name
  docs: { command: [npx, -y, some-docs-server] }
projects:
  shop:
    repo: me/shop
    grants: { shell: [npm test *, git diff *], web: false, mcp: [docs] }
```

`grants` is this machine's word; [`tools`](project.md#what-agents-may-use) in the project file is the project's. Without both, nothing changes: an agent runs any command inside the sandbox, and has the web and the servers its own settings give it.

- `shell`: the only commands an agent may run. Each is written in plain words, and ` *` at its end allows what follows. When both files have a list, a command must be allowed by both.
- `web: false`: no agent of this project has the web. `true` gives it to nobody: that is said agent by agent.
- `cloud: false`: no model that [is elsewhere](clouds.md#what-leaves-and-for-what), whatever `use` or an agent names. `grants: { cloud: false }` at the top of `peer.yaml` says it for every project.
- `mcp`: the servers of `mcp` lent to this project. The project file may keep some of them; it can never describe one, nor name one that is not lent.

OpenCode and Claude Code are held to the list. Codex and a tool of your own cannot be: `peer.yaml` refuses such an agent in the flow of a project with `grants.shell`, and a list that comes from the project file stops the task with the same reason. Claude Code always runs a few commands that only read, such as `ls`. The sandbox is what protects; the list spares the model useless attempts and says what it had. The journal of a task keeps the grants of each call, not the commands that ran, which are in the log of the step. `peer doctor` shows them for each project.
