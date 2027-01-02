# Peer

Peer turns GitHub issues, or what you ask it in a chat, into proven pull requests, day and night, with a model that runs on your own machine, or with the ones you choose.

You write an issue. Peer plans it, writes a test that fails, writes the code, runs your checks, has the work reviewed by a fresh session, uses the application on screen, and opens a pull request with the evidence. No code goes to a model vendor, and nothing is billed per token, unless you name a model of one: [models that are elsewhere](docs/settings/clouds.md).

Peer is developed on a real product, [Meeshy](https://github.com/isopen-io/meeshy): a web app, an iOS app, an Android app and several services in one repository.

## See it

| | |
|---|---|
| ![The console: the list of sessions, and one where Peer asked a question, then proposes what it will do](docs/images/front-end.png) | ![The administration: the instances this one follows, with what each link allows, and the journal](docs/images/administration.png) |
| **The front end.** You ask in your own words, Peer asks what it must know, and nothing starts before you accept. [The console](docs/interfaces/console-page.md) | **The administration.** Who follows whom, what each link and each person may do, and who did what. [Links](docs/interfaces/links.md) |
| ![The fleet: seven instances, what each does and what waits for you](docs/images/nodes.png) | ![One instance: the task under way as a graph, step by step, with the ways back](docs/images/graph.png) |
| **The backend on several nodes.** Each machine does its part; git is all they share. [Architecture](docs/engine/architecture.md) | **One node at work.** The way of a task is a graph whose loops are counted. [The graph](docs/engine/graph.md) |
| ![The log of the backend: the code passes the tests it knows, the hidden checks refuse it, it is corrected, reviewed and opened as a pull request](docs/images/backend.png) | ![The command line: peer status, then peer graph with the way the task went](docs/images/cli.png) |
| **The backend, in its log.** The first code passes its own tests and cheats: the hidden checks catch it. | **The command line.** What waits for you, and the way a task went. `peer help` |
| ![A workbook on the page: its figures, a total, and what the selection adds up to](docs/images/workbook.png) | ![A slide on the page, with its thumbnails and its notes](docs/images/slides.png) |
| **A workbook that counts while you type.** It leaves as an Excel, CSV or PDF file. [Documents](docs/work/documents.md) | **Slides, and texts too.** Every version stays, and the PowerPoint or Word file is made when you ask. |

The console shows its invented fleet: `peer dashboard --demo` opens the same on your machine. The two terminals show a real run on a small project, where scripts answer in place of a model.

**[Sonde](examples/sonde/)** is the example product, in this repository: an application, with an icon and a widget, that shows how a machine is set and changes it with a way back. [The tool under it](tools/sonde/) reads Linux, macOS, Windows and small devices from the command line. Peer has its own page on the same tool, where it shows and steers [each machine of your fleet](#see-and-control-your-machines).

![Sonde, on the Linux virtual machine where this picture was taken: its processor, memory, load and disk](examples/sonde/docs/images/this-machine.png)

## An agent that decides

![A session led by a model: what it chose after each step and why, a choice that a rule refused, what it said and was told, and the box to say something to it](docs/images/mind.png)

- **A model chooses what comes next.** After each step it reads what was found, looks where it wants, and goes on, goes back to where the mistake is, adds a judge or asks you. You follow it as a conversation and say something to it while it works. It chooses the way and never the gate: a program refuses whatever would skip a judge or merge. [The mind](docs/engine/mind.md)
- **The models are of your choice.** On this machine, on a server of yours or at a provider, and another one for each role if you want: who decides, who makes, who judges. The page says what leaves the machine, for which project, whether the key is there, and what was spent. [Models that are elsewhere](docs/settings/clouds.md)
- **Peers share a work.** Two Peers of one machine, or of two that you linked, agree on a part of it in writing: one makes it, the other examines what comes back before it believes any of it. Agents that are not Peer are asked in the same open protocol. [Peers that work together](docs/work/team.md)

**Proven**, with scripts in place of the models: a work led from its start to its pull request, each rule against each thing a model may try, the exchanges with a server that speaks the two languages of the providers, and a part offered, made and delivered between three Peers of one machine. **Not proven**: no real model has led a work yet, so nobody knows whether this delivers more than steps that follow each other; no real provider was asked; nothing was given between two machines, and no work hands out a part by itself yet. The picture is the invented fleet of `peer dashboard --demo`.

## Install

You need an Apple Silicon Mac with 48 GB of memory, 60 GB of free disk and [Homebrew](https://brew.sh). Testing an iOS app also needs Xcode. On Linux, or on Windows with WSL2: [what differs](docs/engine/linux-and-windows.md).

```bash
curl -fsSL https://raw.githubusercontent.com/isopen-io/peer/main/installer-peer.sh | bash
```

Or from a copy of this repository, with a project to work on: `./installer-peer.sh owner/name`.

It installs the model server, the agent tools, the sandbox and Peer. Then it asks one question, and starts the model, about 21 GB to download the first time. Run it again whenever something is missing.

### Companion or backend

The question is what Peer is on this machine:

| | `companion` | `backend` |
|---|---|---|
| **Peer** | works by itself, day and night | waits for commands, yours or those of your scripts |
| **You use** | its page: ask, answer, accept, watch the fleet, open Sonde | the terminal: `peer talk`, `peer run 42`, `peer make`, `peer new film` |
| **After the setup** | it works, and its page is there: `peer dashboard` gives the address | nothing runs but the model server, and no page listens |

```bash
peer setup companion     # choose, or change your mind later
peer setup backend
curl -fsSL https://raw.githubusercontent.com/isopen-io/peer/main/installer-peer.sh | PEER_MODE=backend bash    # without the question
```

Either way every command stays available. The choice only writes ordinary [settings](docs/settings/peer-yaml.md#mode).

### Keep it up to date

```bash
peer update      # the latest Peer, and the latest version of each tool it uses
peer upgrade     # the latest Peer only
```

The loop and the model server go on with them between two tasks. If the new Peer cannot start, the one before comes back. `peer update` covers what Homebrew installed (Splash, OpenCode, nono, gh, git, llama.cpp, Codex), Claude Code, and the generators installed with uv. It installs nothing new, respects `brew pin`, and keeps the versions before on the disk until `brew cleanup`. It leaves Node, and the generators you cloned with git, to you.

Running the installer again also takes the latest Peer, and it repairs one that no longer starts:

```bash
curl -fsSL https://raw.githubusercontent.com/isopen-io/peer/main/installer-peer.sh | bash -s update
```

## First steps

```bash
peer init "My shop"      # start a project from nothing, on this machine alone
peer init owner/name     # or add one that is at GitHub
peer connect             # what is linked, what is missing, and how to get it
peer config edit         # choose what Peer may do alone
peer doctor              # check every part
peer start               # work day and night, and come back with the Mac
peer status              # see where each task stands
peer dashboard           # the same in a web page
peer graph 42            # the way a task went, and what its loops cost
peer back 42 code "…"    # send it back to a step, with your words
peer help                # everything else
```

A project needs [no account and no server](docs/work/projects.md): without GitHub, Peer keeps its tasks and its pull requests, with the same branches, proofs, reviews and merges, and links it later to a private repository or to any git server.

For a repository that exists, `peer init` writes a starter `project.yaml` that says how to install, test and try your project. Correct it, check it with `peer doctor`, then commit it to your repository as `.peer/project.yaml`. `peer kinds` shows what it recognised. Beside it, `peer-ci.yml` plays the same checks on GitHub's machines: that is how Peer develops for a system it does not run on ([places](docs/settings/project.md#where-a-check-is-judged)).

The page is a [console](docs/interfaces/console.md): follow your other machines from one of them by a [link](docs/interfaces/links.md), and give [other people](docs/interfaces/console-people.md) their own address. `peer dashboard --demo` shows it on an invented fleet.

Without an issue, ask in your own words. Peer asks what it must know, says what it will do, and starts once you accept:

```bash
peer talk "let people export their cart"
```

Your own programs can hold the same conversation over a local API: [requests](docs/work/requests.md).

Starting from an idea that needs several issues:

```bash
peer design "let customers save a cart"   # a product description and ordered issues, on your disk
peer open <folder>                        # once you have read and corrected them
```

Then follow the whole project, from the idea to its life in production:

```bash
peer project              # what the repository shows of each phase: frame, design, build, verify, release, operate
peer lead                 # the next steps that bring the most: code, a document, a design, a film
peer lead take 1          # that one becomes a request; nothing starts before you accept it
```

With `lead: idle`, the loop proposes the next step by itself once it has nothing left to do: [following a project](docs/work/hub.md).

Once the pull request is open, Peer makes a specialist for it from what it changes. The specialist reads the change and what your team wrote there, sends it back or takes it out of its draft, and Peer merges it when you allow it. `peer review 42 "merge it if the logic holds, do not wait for the unit tests"` gives it your orders, and `--effort` (low, medium, high, max) says how far it goes: [the specialist](docs/work/specialist.md).

The model chooses [the steps of each work](docs/work/steps.md) from what you ask: a correction of code keeps its failing test, a study has its sources and its judges. Peer proves these steps before it plays them, and keeps the sandbox, the checks and the merge.

After each step, a model reads what was found and [decides what comes next](docs/engine/mind.md): go on, go back where the mistake is, add a judge, look on the web, ask another Peer, or ask you. It chooses the way and never the gate: a program refuses whatever would skip a judge, go around a refusal or merge. `peer mind 42` shows each decision and why, `peer tell 42 "the export must keep the prices"` says something to it, and without an answer from it the steps follow each other as before.

When a subject is too hard, `low`, `medium` and `high` stop within hours and say what holds it. `max` goes on, for weeks if it takes that: another session sees the difficulty again, looks for several answers, and the work starts again by the best one. `peer retry 42 --effort max` gives that to a task that stopped: [how long it goes on](docs/efforts/README.md#how-long-it-goes-on).

When a session lacks a program, it writes it, proves it, documents it and leaves it to the next ones, which look there first: [the tools that Peer makes for itself](docs/work/tools.md).

`peer observe` says what a program is and does when its source is missing: its file, a capture of its traffic, or what it does while it runs. A request may start from it: [understand a program](docs/work/observe.md).

For a whole goal, about any subject, `peer talk "..." --effort sama` works by itself: it asks only what is ambiguous, cuts the goal into pieces, makes them in order, merges what is proven, and tries another way when one fails. Then it compares the result with your goal, and goes on until it is reached, until you stop it, or until it sees that it goes round: [the effort "sama"](docs/efforts/sama.md).

`peer review <branch>` has a fresh session look for what is wrong in a branch that anybody pushed. `design`, `draft` and `review` only read: on a machine of 48 GB and more, they go on beside the task under way.

An issue that says `Depends on: #12` waits until #12 is closed.

By default Peer only takes issues that carry the `peer` label, and only opens draft pull requests.

## See and control your machines

The page has two views of each machine, and they do not repeat each other: **Fleet** shows the work Peer does on it, **Sonde** the machine itself. Sonde shows its devices, memory, disks, heat, network and services, and its processes and files as a map one goes into. It says what to look at first, and changes a setting with a way back.

![Sonde of a machine of the fleet, inside the page of Peer: the machine and its three views, the parts, what to look at first and the gauges](docs/images/sonde.png)

On **one machine**, a companion shows it already: open the page, then **Instance**, then **Sonde** at its head. On a backend, open it first:

```bash
peer config set dashboard.machine true                 # Sonde shows this machine
peer dashboard                                         # the address of the page
```

For **several machines**, choose the one whose page you open: it is the hub. On each of the others, invite it, then add the invitation on the hub:

```bash
peer config set dashboard.machine true                                          # on the machine to follow
peer link invite desk --may read,talk,control,machine,terminal --projects all   # there too; "desk" is the hub
peer link add                                                                   # on the hub: paste the invitation
```

Each machine then has **Sonde** and **Terminal** on its card in **Fleet**, at its head, and in **Administration**, which says what is missing for those that are closed. A list goes from the Sonde of one machine to the next, on the same part. The path between two machines is a tunnel you bring: [links](docs/interfaces/links.md).

Looking changes nothing. What may be changed is opened on the machine itself, part by part:

```bash
peer config set dashboard.write true
peer config set dashboard.change '[power, network]'    # devices, kernel, power, storage, network, services, identity
peer config set dashboard.terminal true                # a real terminal, as the user who runs Peer
```

Sonde says what it will do before it does it, and a change of the network that nobody confirms within 60 seconds is taken back. What only an administrator may change opens in the terminal with the command typed: you press Enter, and `sudo` asks for the password there. [Sonde in Peer](docs/interfaces/sonde.md) says the rest.

## Configure

Everything is YAML, and everything applies at the next step without a restart.

| File | Says |
|---|---|
| `~/.peer/peer.yaml` | the model, the tools, the agents, the flow, the projects, and what Peer may do alone |
| `.peer/project.yaml` in each repository | how to prepare, check and try that project |

This gives reviews to Codex, has another model play the security review of the zones a project marks `security: true`, and lets Peer merge what it has proven and your CI has passed:

```yaml
agents:
  builder:  { tool: opencode }
  reviewer: { tool: codex, edit: false }

flow:
  - { step: plan, agent: builder }
  - { step: test, agent: builder, tries: 4 }
  - { step: code, agent: builder, tries: 4, restarts: 1 }
  - { step: hidden, agent: examiner }
  - { step: review, agent: reviewer, tries: 3 }
  - { step: security, agent: reviewer, model: qwen4-35b }
  - { step: acceptance, agent: reviewer }

merge: auto
```

The flow is a graph: steps in a row, and loops that are all counted. A film and a piece of music follow one too. Your words set the limits: "at most 8 reviews of the integration". [The graph](docs/engine/graph.md) says what is proved about it, and what it gains.

### From a vague wish to an issue

```bash
peer talk "voice messages are a pain in meetings"
peer talk "the title is cut here" --image screenshot.png
peer talk 42                                                # make an existing issue clear
```

The model first reads your repository, the pictures and the web, then asks only what you alone can decide. You read its proposal, ask for changes, and nothing is developed, nor written on GitHub, before you say `go`. It answers beside the task under way. [Requests](docs/work/requests.md) says more.

With `questions: decide`, Peer asks nothing: it settles open product choices itself, takes the one that is easiest to undo, lists each one in the plan and in the pull request, and leaves the merge to you.

### Choose the models

`peer models` lists the catalogue: Muse Glimmer 1.5 30B by default, Qwen4-35B-A3B, NemoChonk Nano ([heavier, read this first](docs/engine/platform.md#text-models-on-a-48-gb-mac)), and generators for images, video, music, sound and voice. Each project, each part of a project and each step may use its own:

```yaml
projects:
  shop:
    repo: me/shop
    use: { text: qwen4-35b }                              # fast, for simple work
    parts:
      - { part: payments, labels: [payments], use: { text: default } }
```

```bash
peer models try qwen4-35b                                 # download it and check that it answers
peer make image "a lighthouse at dawn" -p shop            # one file, with its provenance
peer make word "an offer for a bookshop's new site"         # .docx, .pptx, .xlsx, .csv, .pdf, Mermaid, UML, HTML
```

A model of a provider, commercial or not, is one more name, for what you choose: it may decide while the model of your machine writes. Its key never enters the sandbox, a limit holds what it costs, and a repository may refuse it: [models that are elsewhere](docs/settings/clouds.md).

`peer models test all` runs one small job with each model in use, and says whether it works on your machine, how fast, and with how much memory for a generator.

Generators are programs you install yourself; `peer models` gives the command and the licence. [Where the platform is going](docs/engine/platform.md) covers music and film.

### Films and music

```bash
peer new film "a lighthouse keeper finds a letter" keeper   # the model writes a plan
peer approve keeper                                         # you have read and corrected it
peer produce keeper                                         # make, check, assemble; run again to resume
peer approve keeper                                         # you have watched the film
```

`peer new music` does the same for a track. In a project, `peer talk --film "…"` or `--music "…"` asks for one as you ask for a feature, and the loop makes it between two software tasks. `peer approve r1 --to public/media/intro.mp4` then opens a pull request with the approved file. An issue that only wants images, videos or sounds goes [to its pull request too](docs/settings/project.md#when-media-is-all-that-is-asked), without a test or code. [The studio](docs/work/studio.md) says what is checked and what is not. It needs `brew install ffmpeg`.

Reference: [requests](docs/work/requests.md), [the specialist](docs/work/specialist.md), [the efforts](docs/efforts/README.md), [from a phone](docs/interfaces/remote.md), [peer.yaml](docs/settings/peer-yaml.md) and [project.yaml](docs/settings/project.md). A complete example is [Meeshy's](https://github.com/isopen-io/meeshy/blob/dev/.peer/project.yaml).

## What keeps it honest

The model is not trusted; it is checked.

- A test must fail before the code exists. If it passes, it proves nothing and is refused.
- A proven test cannot be weakened to let the code pass. If it is wrong, its correction must pass with the code, fail without it, and convince a separate session; the pull request shows it and waits for you.
- Another session writes checks from the issue once the code exists. The one who codes never sees them: it only learns which requirement fails.
- When every try fails, the task starts again once from its proven tests, another way, then stops for you.
- While the code is being written, the tests around the change answer first. Every check, slow ones included, is played on the merged tree before the pull request.
- A failing check is played again on the base branch. Only new failures blame the task.
- The base branch is merged in, dependencies are reinstalled, and every check runs again before the pull request.
- A task that touches access, cryptography, payments or migrations never merges by itself.
- A change in a zone marked `security: true` opens no pull request before a security review has accepted it.
- An automatic merge waits for your CI on the exact commit that was proven. `peer status` says what holds it.
- A review starts from a clean tree, and nothing of the previous session reaches it but the plan.
- An interface nobody has seen on screen is reported as not verified, and its issue stays open.

## Many at once

People, Claude Code sessions and several Peers can push to the same repository. Nobody waits.

- Pushing the branch is the claim. Git creates it once, so two machines never take the same issue.
- Before writing tests or code, a task takes what the others have delivered since.
- In a conflict, the agent joins both changes. The checks and the reviews then judge the result.
- What others changed in unrelated zones does not have the checks played again.
- `peer sync` does the same for you, in any clone: it takes, joins and pushes, and starts again if someone was faster.

## When something is missing

- Peer says what holds it back, since when, and what ends it: `peer status`.
- Without the network, the task under way goes on up to its merge, and so do your requests and the studio. Only GitHub's part waits.
- A model server that no longer answers is started again once. Then Peer pauses and tells you.
- You are told once of what needs you, and once more after twelve hours. Progress is silent. `peer remind 42` asks for one more.

## Safety

The model writes and runs code in a sandbox: [nono](https://nono.sh) on a Mac, bubblewrap on Linux. Without a sandbox that works, Peer runs nothing. It cannot read your GitHub token, SSH keys, keychain, the keys of your [providers](docs/settings/clouds.md#the-key) or other folders. It can reach the network, because it must install dependencies and call your test server.

iOS and Android suites cannot run in that sandbox. Once every other check has passed, Peer shows you the change and asks, commit by commit, unless you set `native: auto`.

The sandbox limits mistakes and ordinary prompt injection. It is not a guarantee against code written to escape it. `peer help safety` gives the details.

## Limits today

- No real model has led a work yet: [the mind](docs/engine/mind.md#what-is-proven-and-what-is-not) was proven with scripted agents and servers. `decide: flow` does without it.
- Proven on macOS with Apple Silicon. Linux runs the same checks in its own sandbox, and has not worked for days yet; Windows goes through WSL2, not tried yet.
- In a web or Android acceptance test the default model looks at pictures of the screen; on the iOS simulator it only reads the names and positions of its elements.
- The Android acceptance test has not been run on a real device yet.
- One task at a time, and one heavy model in memory at a time.
- `peer make` makes one file at a time; no task calls it. The generators have not been run by Peer's authors yet, alone or through `peer produce`: their commands come from each project's documentation.

## Measure it

`peer bench` does closed issues again, without their answer, and has the tests people wrote judge the result. It is how you know whether another model or another flow is better on your own project: [bench.md](docs/engine/bench.md).

## Develop Peer

```bash
npm ci && npm test
```

[CLAUDE.md](CLAUDE.md) says how sessions work on `main` together.

`src/rules.mjs` holds the decisions, without input or output. `src/pipeline.mjs` holds the steps, `src/loop.mjs` the loop, `src/host.mjs` the sandbox, and `src/platform/` what each system does its own way.
