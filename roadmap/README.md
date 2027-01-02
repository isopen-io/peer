# Peer roadmap

One engine, every machine. The same Peer runs on a 16 GB machine and on a
fleet of 128 GB machines; what changes is **how fast a result comes back**,
never what the result must prove. A check that passes on 16 GB passes on
128 GB; a 128 GB machine simply does more of them at the same minute.
**Development priority is profile 48, then profile 96** — lots are proven
there first; profile 24 is the correctness floor, 128+ the scale tier.

Each plan in this folder is one lot: what exists today (measured in the code),
the design, how it behaves on each profile, and the proof that it is done.
Plans are written in English, like the rest of the repository. Nothing here
is a promise: a lot is done when its proof runs green.

## The profiles (by total RAM)

| Profile | RAM | Model in memory | Work at one minute |
|---|---|---|---|
| 24 | 16–40 GB | default model (15.7 GB) on 32 GB; small model ≤ 12 GB or remote on 16 GB | one task, serial |
| 48 | 41–56 GB | default + Qwen4-35B | one task, and one reader beside it |
| 96 | 57–112 GB | + NemoChonk Nano + remote servers | up to 2 writers if you ask for them, and one reader |
| 128+ | > 112 GB | all models | up to 3 writers if you ask for them, and one reader |

`00-tiers.md` defines the profiles: memory caps, why no model is chosen by difficulty,
and the rule that a profile never changes a verdict, only its speed.

## What was asked, and where it stands

Read in the code on 27 December 2026. "Tested" means unit tests with scripted
models, imitated services and real processes, played on Linux. "Proven" means
run for real, on the machine it is meant for.

| Asked | Written and tested | Proven | Lots |
|---|---|---|---|
| Software from an issue to a proven pull request | yes | on Meeshy, on a Mac; no success rate | 15, 11 |
| The same without an issue, by chat or API | yes | the conversation; not the development that follows | 15 |
| Any kind of software, each check on the system it needs | yes, with a starter for each kind | the drivers and six kinds on Linux; not Windows, iOS or Android | 22 |
| Peer on Linux, and on Windows through WSL2 | yes | the sandbox on Linux; no installer, no service, no WSL2 | 13 |
| Checks on a CI without a model | yes, `peer ci` | Peer's own CI; not the generated workflow | 22 |
| Follow and control it from a browser, WhatsApp or SMS | yes | the page in a browser; no phone, no Twilio | 07, 14 |
| Any work as a graph (software, film, music), with counted loops, limits set by words, seen and steered from the page | yes | the page in a browser; no gain measured with a real model | 25 |
| Peer reviews its own pull requests: a specialist made for each, an effort, the team's comments heard, the owner's orders followed ([the specialist](../docs/work/specialist.md)) | yes, with scripted agents and an imitated GitHub | no: no real model has read one, no real pull request was merged this way | - |
| A large request cut into ordered pieces, done several ways if needed, then compared with its goal ([the effort "sama"](../docs/efforts/sama.md)) | yes, with scripted agents and an imitated GitHub | no: no real model has cut one, or looked at a goal | - |
| One page for one instance or a fleet: an administrator links instances and reads their state, a person asks and the fleet places the request | yes; read by an independent reviewer, 16 defects closed | three servers linked on one machine, in Chromium; no real tunnel, no second machine, no authenticator app | 23 |
| Several tasks, several machines | yes, one writer by default | two real processes; no gain measured, no second machine | 03, 04 |
| Music from an idea | yes | no | 15, 18 |
| Film from an idea | yes | no | 15, 19 |
| The three at the same time | yes, in turns | no | 17 |
| A model for each kind and each part of a project | yes, and a task asks for its media with a list | text on one Mac | 16 |
| A project followed phase by phase, and its next steps proposed (`peer project`, `peer lead`, the page) | yes, by reading the base branch, then a session; nothing starts without the person | 28; tested with scripted agents, no real model has led a project |
| Word, PowerPoint, Excel, CSV, diagrams and designs, alone or in a task | yes, with the libraries of the trade fetched when a script asks for them | the files, opened by LibreOffice on Linux; no script written by a real model, no Mac | 27 |
| A recorded voice that says new words, and noises or music told by a model made for it | yes, each with its own model | small programs in place of the models; no real one has run | 29 |
| A program understood without its source: at rest, by a capture, while it runs | yes; while it runs, on Linux only, and the computer itself on the three systems | real programs and a real capture on Linux; no real model has worked from a report | 30 |
| A session writes the program that it lacks, and the next ones find it and add to it; any package or language; on the computer when the person accepts | yes | agents that are scripts; real packages in the real sandbox on Linux; no real model | 31 |
| Fully local, open models | yes; LTX-2.5 and Stable Audio have conditions | no | 15 |
| Large models with colibri | yes, offered where it helps | no | 21 |
| `peer update` and `peer upgrade` | yes | not on a Mac | 15 |
| A model decides each step of a work, under laws that a program keeps | yes, on by default; `decide: flow` does without it | thousands of simulated works, and the engine itself with a scripted model server; no real model | 32 |
| Any model for any role, commercial or not, its key out of the reach of agents | yes, with imitated providers | OpenCode, Codex and Claude Code through the real sandbox on Linux; no real key at a real provider | 33 |
| Several Peers, and other agents, on one heavy work | yes: the pieces of a goal go to those that are free, and what comes back is proven again here; a mind gives, takes back and answers | three instances on one Linux, whose sessions are scripts, with a leader killed before each of its writes, and the official library of A2A; no real model, no two machines, no measure of the time | 34 |
| One agent for any kind of project: an application, a launch, a film, a study, something nobody foresaw | designed | no | 35 |
| Every Peer takes work and gives some, says how many sessions it can open now, and a heavy work spreads over those that have room | designed | no | 36 |
| Each operation ends in a state that an industrial project accepts: a pull request joined with its base, without a conflict, green, answered, and kept so | the merge by itself asks for most of it; the rest is designed | no | 37 |

`examples/sonde/` is the example product, on the tool of `tools/sonde/`: it reads how the machine
it runs on is set, on Linux, macOS and Windows, by domain (devices and drivers, kernel, power and heat,
storage, network, services, identity), and changes it through one way to
change: a plan, a write that is noted, an undo, "Keep it?" for what can cut
you off. A page for all of it, and a kernel module that is built, never
loaded. Lot 24: written and tested, read by an independent reviewer (17
defects closed); lot 26 reads and changes the real
machine on the three systems, next to other programs at each change.

## What is left

Every lot is written, or refuses a point with its reason. What is left is
proof, and it needs real machines, in this order:

1. **One Linux machine with a model**: the installer, `peer doctor`, then one
   small issue on a copy of `examples/sonde/`, to its pull request.
2. **The Mac**: `peer models test all` (`15-proof-on-this-mac.md`), then
   `peer bench` for a success rate (`11-bench.md`).
3. **A phone**: `peer remote pair` with one channel (`14-remote-control.md`).
4. **A second machine**, WSL2 or Linux (`03-fleet.md`, `13-windows-linux.md`).
5. **Music and film**: 20 tracks and a 60 s film (`18-music-to-maturity.md`,
   `19-film-to-maturity.md`).
6. **The console between two machines apart**: on 27 December it went through
   a real ssh tunnel between two network stacks of one Linux, with a person
   signed in by codes computed apart. Left: two machines, a real
   authenticator app on a phone, a request followed to its pull request
   through a link (`23-console.md`).
7. **Sonde on a laptop**: on 28 December it ran on virtual machines with
   Linux, macOS and Windows, a change of the network left unanswered with
   Sonde stopped. Left: a battery, a radio, the governor, a service through
   a real systemd, a driver (`24-sonde-control-centre.md`,
   `26-sonde-reads-this-machine.md`).

A defect found there becomes an issue, before anything new is written.

## Decisions

| Question | Decision | Why |
|---|---|---|
| Who chooses the next step? | The model, at each step, since lot 32. A program keeps what it may not do: [the laws](32-an-agent-that-decides.md#the-laws) | Asked for on 2 January 2027. A flow written in advance sends every refusal to the same place, whatever was found |
| Sequences or loops? | Both. The way is a graph that is proved before each part of it is played; every loop is counted | One loop had no count and never ended. What each choice costs is calculated in [docs/engine/graph.md](../docs/engine/graph.md) |
| More agents on one task? | One writer in the same files, and an independent review of the change. A heavy work is cut into parts that do not share files, and each may go to another Peer ([34](34-peers-that-work-together.md)) | Parallel agents add 1 to 5 points for 2.6 to 3.8 times the cost ([study](https://arxiv.org/pdf/2611.33893)); an independent review adds 3.9 to 9.5 points for at most 1.25 times ([study](https://arxiv.org/pdf/2610.34577)). Both used larger models than ours |
| Several writers at once? | One by default on every machine, three at most, and only on separate zones | Two agents that share work succeed about 30 % less often than one ([CooperBench](https://arxiv.org/html/2601.13295v1)) |
| "At the same time" on one Mac? | Taking turns: a pull request, then an hour of studio | Two heavy models do not fit in 48 GB |
| Work beside the task? | Only what reads: `peer design`, `peer draft`, `peer review`; one at a time, never on 40 GB or less | The model answers one request at a time, and changing it would stop the task |
| Who may act from a phone? | The people paired on the machine, with a one-time code for each change | A phone number can be forged |
| Who links two instances? | The owner of the one that is followed, on that machine. Nobody from the page far away, whatever their rights | A link is a standing right that asks for no code afterwards |
| May a hub stop a machine? | Only through a link for every repository, and it lifts only its own pause | A pause stops everybody's work, not one repository's |
| Default text model? | Muse stays, on every profile that holds it | 34.8 % against 21.2 % on Terminal-Bench 4.1; Qwen4 stays a choice for simple parts |
| May an agent start a generator? | No. It asks with a list, Peer makes it, you approve | A generator runs outside the sandbox |
| A model chosen by hand that looks too big? | Peer warns and measures, it does not refuse, unless it exceeds the memory of the machine | Free choice was asked for |
| Lip sync? | Not promised | No open model checked on a Mac yet |
| Colibri? | Offered on a PC with an NVIDIA card, not on a 48 GB Mac | 0.30 token/s there |

## Rules for every lot

- **Proof before claim.** A plan ends with a test that runs in `npm test`
  (or a bench number), not with a description of intent.
- **Priority: 48, then 96.** Every lot is proven first on profile 48 and
  profile 96. **Profile 24 stays correct** as the floor; bigger profiles
  add speed, never new behaviour that profile 24 cannot express.
- **No secret, and no vendor by default.** Nothing leaves the machine except
  what the project file already sends (GitHub, the web search the user
  enabled), and what a person sends by naming a model or a neighbour that is
  elsewhere ([33](33-models-from-anywhere.md), [34](34-peers-that-work-together.md)).
- **One idea per commit**, tests green, then `peer sync`.
