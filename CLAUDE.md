# Peer

Peer turns GitHub issues into proven pull requests with a local model. Read `README.md`, then `peer help together` and `docs/`. Everything here is written in English: code, output, comments, documentation, commits.

## Working together on `main`

Several sessions, on this Mac and in the cloud, push straight to `main`. **Nobody waits for anybody.** There is no lock, no turn and no announcement: git is the only thing every session sees, so git settles it.

1. **`node src/cli.mjs sync`** (or `peer sync`) before you start, after each commit, and before you stop. It takes the others' commits, joins them to yours and pushes. If someone pushed first, it starts again by itself. It never touches uncommitted work, and a conflict changes nothing.
2. **Commit small and often**: one idea, tests green (`npm test`, about ten seconds), then sync. A commit kept for an hour is where conflicts come from.
3. **Test what you push.** When sync brought commits in the files you use, run `npm test` again; if it is red, fix it in the next commit rather than waiting.
4. **In a conflict, keep both changes.** Read the other commit's message first. If they contradict each other, what is already on `main` wins and yours adapts.
5. **Whoever has written nothing yields.** Before opening a large piece of work, look at `git log -15 --stat origin/main`: if someone is in those files, take another piece. Do not wait for them, and do not write the same thing twice.
6. **For work of more than an hour**, push a branch within fifteen minutes, even empty. It says who is on it. Sync it with `git merge origin/main` at each step, and join `main` as soon as it is green.
7. **`main` red? The one who sees it fixes it**, in a small commit, without asking who did it. Nobody stops working for it.

Never: `push --force` on a shared branch, `git stash` or `git reset --hard` in a folder another session uses, a rebase of pushed commits, or a file rewritten whole from an old copy.

A folder shared by several sessions holds commits that are not yours: there, only `peer sync --pull`.

Products developed with Peer get the same thing without doing anything: see `peer help together`.

## Code

- `src/rules.mjs` decides, without input or output: test it there. `src/pipeline.mjs` holds the steps, `src/checks.mjs` the checks, `src/host.mjs` the sandbox, `src/platform/` what each system does its own way (nothing else asks which one it is), `src/loop.mjs` the loop, `src/specialist.mjs` who reads an open pull request, `src/orders.mjs` what a person orders about it, `src/remarks.mjs` who is heard there, `src/pulls.mjs` that review at work, `src/requests.mjs` and `src/clarify.mjs` the work asked for without an issue, `src/pieces.mjs` how a large request is cut and `src/goal.mjs` whether it is reached, `src/route.mjs` the steps that the plan of a work chooses, `src/mind/` who decides what comes after each step (`acts.mjs` what it may do, `laws.mjs` what is refused, `moves.mjs` what a decision writes of the task, `ledger.mjs` what is spent and proven, `scene.mjs` what it reads, `mind.mjs` the conversation, `memory.mjs` the facts of a project, `said.mjs` what a person tells it, `work.mjs` the mind of one task, `goal-rules.mjs` and `goal.mjs` those of a goal: who makes which piece; the first five and `goal-rules.mjs` without input or output), `src/ways.mjs` the other ways to try, `src/again.mjs` the difficulty seen again when they are all used up, `src/research.mjs` what the web says before the work, `src/senses.mjs` which model reads each kind of file and what a session does not support, `src/models/` the models that are elsewhere (providers, keys, one exchange with tools, the door of an agent, what is spent), `src/sight.mjs` who sees a picture, a page or a film for whom, `src/heard.mjs` who listens, `src/voices.mjs` the recorded voices of people who agreed, `src/observe/` what a program is and does without its source, `src/workshop.mjs` the tools that sessions leave to one another, `src/runs.mjs` what they have run, `src/toolbox.mjs` the packages and languages fetched for them, `src/assets.mjs` the files that a step asks for, `src/office/any.mjs` what no file may hold, `practices/` how each step is done well, `src/projects.mjs` where a project lives, how it is made and linked, `src/forge.mjs` the issues and pull requests of one that is not at GitHub (the rest of Peer calls `gh` of `src/host.mjs` and does not ask which), `src/sync.mjs` the synchronisation, `src/team/` what Peers and other agents give, ask and deliver to each other (`contract.mjs` and `a2a.mjs` decide without input or output, `parcel.mjs` examines what comes in, `desk.mjs` keeps it, `answer.mjs` is the one who takes and `give.mjs` the one who gives, `share.mjs` what of a goal or a task goes to a neighbour and comes back, `taken.mjs` a work that a neighbour gave).
- What people and programs use is in `src/interfaces/` (command line, page, phone, links, API); the rest of `src/` is the backend, which runs on every node and never imports an interface ([architecture](docs/engine/architecture.md)).
- What a machine says of itself, and how it is changed, is in `tools/sonde/`, once. Peer's page of it is `templates/dashboard/sonde/`; the application of `examples/sonde/` evolves by itself, and neither page takes from the other ([three parts](docs/interfaces/sonde.md#three-parts-that-evolve-apart)).
- Nothing about one product belongs here: it goes in that product's `.peer/project.yaml`.
- What the model writes is hostile until proven otherwise. Peer never runs it outside the sandbox without the native approval, never follows a link it left, and never reads a setting from its branch.
- A new setting has a default, a check in `src/config.mjs`, a line in `docs/` and one in `peer help`.
- No signature or `Co-Authored-By` in commits. This repository is public: no secret, no private data.
