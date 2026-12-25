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
| 48 | 41–56 GB | default + Qwen4-35B | one task, serial + read-only investigators |
| 96 | 57–112 GB | + NemoChonk Nano + remote servers | 2 writers + investigators |
| 128+ | > 112 GB | all models | 3 writers + investigators, one writer per file set |

`00-tiers.md` defines the profiles: memory caps, model routing by difficulty,
and the rule that a profile never changes a verdict, only its speed.

## What was asked, and where it stands

Read in the code on 25 December 2026. "Proven" means run for real on a Mac.

| Asked | Exists | Proven | Lots |
|---|---|---|---|
| Software from an issue to a proven pull request | yes | on Meeshy; no success rate | 15, 11 |
| The same without an issue, by chat or API | yes | the conversation; not the development that follows | 15 |
| Music from an idea | yes | no | 15, 18 |
| Film from an idea | yes | no | 15, 19 |
| The three at the same time | yes, in turns | no | 17 |
| A model for each kind and each part of a project | yes, and a task asks for its media with a list | text on one Mac | 16 |
| Fully local, open models | yes; LTX-2.5 and Stable Audio have conditions | no | 15 |
| Large models with colibri | described, never offered | no | 21 |
| `peer update` and `peer upgrade` | yes | not on a Mac | 15 |

## Order

The chains are written; what is missing is proof, then the link between the
three branches. So proof comes first, and speed comes last.

**1. Prove it on a real Mac**
- `15-proof-on-this-mac.md` (the command is written; the Mac has to run it), then `11-bench.md` (its speed part is in 15).

**2. Never lose work, never wait without saying why**
- `01-journal-and-compaction.md` (written, on `main`; not yet seen on a real cut),
  `02-hindrance.md`, `10-notifications.md`.

**3. One platform instead of three tools**
- `16-media-in-a-task.md`, `17-studio-in-the-loop.md` (both written; real generators
  have not run through them yet).

**4. Music and film to maturity**
- `18-music-to-maturity.md`, `19-film-to-maturity.md`, `20-provenance.md`.

**5. Software that can be trusted alone**
- `08-security-review.md`, `06-screen-and-visual-tests.md`, `05-vision.md`,
  `12-agent-tools.md`, `09-auto-merge.md`.

**6. Larger machines, more machines**
- `00-tiers.md`, `21-large-models.md`, `03-fleet.md`, `07-dashboard.md`,
  `04-parallel-tasks.md`, `13-windows-linux.md`, `14-remote-control.md`.

Stages 2 and 3 need no Mac to be written and tested: they go on while the
measures of stage 1 run. Stage 4 needs its figures.

## Decisions

| Question | Decision | Why |
|---|---|---|
| More agents on one task? | No. One writer and an independent review of the change | Parallel agents add 1 to 5 points for 2.6 to 3.8 times the cost ([study](https://arxiv.org/pdf/2611.33893)); an independent review adds 3.9 to 9.5 points for at most 1.25 times ([study](https://arxiv.org/pdf/2610.34577)). Both used larger models than ours |
| Two writers at once on 96 GB? | Later, and only on separate issues | Two agents that share work succeed about 30 % less often than one ([CooperBench](https://arxiv.org/html/2601.13295v1)) |
| "At the same time" on one Mac? | Taking turns: a pull request, then an hour of studio | Two heavy models do not fit in 48 GB |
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
- **No secret, no vendor.** Nothing leaves the machine except what the
  project file already sends (GitHub, the web search the user enabled).
- **One idea per commit**, tests green, then `peer sync`.
