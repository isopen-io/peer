# 31 — Tools of its own, for any application

## Goal

What Peer brings ready made is no limit. A session writes the program that it lacks, corrects it until it is right, and leaves it, with its
documentation, to those that come after. Before it writes one, it looks for what exists and adds to it.

## What exists, read on 1 January 2027

Abstracts and summaries of papers, found by search; only the form of Agent Skills was read whole.

| What they say | What Peer does |
|---|---|
| The weak point of a library is [what it lets in](https://arxiv.org/pdf/2602.20867v1), more than the writing | Peer plays the proof of each tool itself, alone and without a network |
| Skills that a model writes [before the work](https://arxiv.org/abs/2602.12670) bring nothing on average; those that people chose bring much | A tool is born of a step that needed it, never in advance |
| Tools [verified, kept and used again](https://arxiv.org/pdf/2603.00718) cost up to 80 % fewer tokens | The nearest ones are placed beside each session |
| A library that only grows [loses to one that merges and prunes](https://arxiv.org/pdf/2607.10113) | One that does what another does is refused until it says why; an addition goes in the same tool |
| Short ones do better than complete ones ([same benchmark](https://arxiv.org/abs/2602.12670)) | 300 lines at most in `SKILL.md` |
| Shared skills [carry attacks](https://arxiv.org/pdf/2602.06547) | None comes from outside, and each stays in its project until a person shares it |
| One [open form](https://agentskills.io/specification) for all agents | `SKILL.md`, with what Peer needs under `metadata` |
| For software, [building the environment](https://arxiv.org/html/2512.06915v1) is where agents fail most, whatever the size of the model; languages with a declared build do better | Languages are named, and a program fetches them: `runtimes`, by [mise](https://mise.jdx.dev) |

## Decisions

| Question | Decision | Why |
|---|---|---|
| Keep the list of five libraries? | It stays, pinned by hash, and is no limit | A package does no more than the script that loads it, in the same sandbox |
| Which version of another package? | Built files, two weeks old at least | Two weeks leave others the time to find a poisoned one; building one would run its code with the rights of the person |
| Leave the sandbox? | Yes, one run at a time, read and accepted by a person | Devices and applications are only there |
| Could `sama` accept alone? | No | What the model writes is hostile until proven otherwise |
| Who finds the right tool? | The model of the session, by meaning; words when it does not answer | It is in memory already, and a model for that alone would be one more to load |
| Share tools between projects? | Only when the person says so | An example may hold something private |

## Proof

- `test/workshop.test.mjs`: a tool without documentation, wrong, then right; a second request that finds it, tries to double it, breaks it, then adds
  to it; a run on the computer asked, changed, accepted once, refused.
- By hand, in the real sandbox on Linux: a proof with capstone and lief, one with a package of npm, one with a Node fetched by mise.
- Left: a real model that does all this; macOS.

## Next

- Measure how often a small model finds the right tool, and sees two that are the same.
- Retire a tool that no longer passes its proof.
- Propose `runtimes` by itself when a project is added.
- Run a task on another machine of the fleet when it lacks the system: [03](03-fleet.md).
