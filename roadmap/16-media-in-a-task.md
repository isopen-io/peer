# 16 — Media in a task: a project uses every kind of model, not only text

## Goal

An issue that needs a picture, a sound, a voice, a piece of music or a video
gets it made by the model chosen for that part of the project.

## Where it stands (25 December 2026)

Points 1 to 4 are written, with `test/assets.test.mjs` and fake generators.
Not yet run with real ones. Two choices differ from the design below:

- The provenance is in the commit and the pull request, not in a `.json`
  beside the file: many projects publish that folder, and the words with it.
- Git LFS is used when `.gitattributes` says so, never decided by Peer from a
  size. Peer runs without the repository's hooks, so it sends the files itself
  before each push of the branch, and stops when the server does not take them.
  Tested with the real git-lfs and a folder as the server; GitHub's own LFS
  server has not been tried.

Point 5 (3D) is written: `trellis2`, chosen by hand, `peer make 3d --image`,
and the kind `3d` in a task, made from a picture of the same list. Its command
was read in the port's own page and code, and never run. `peer models test`
gives it a picture that Peer draws. The files of a task carry the layers of
`use.mark`, and the pull request names those found in them.

30 December 2026: a task whose only result is media reaches its pull request.
Before, it stopped at "no failing test", then at "No production code", then at
"no check covers this change". `flowFor` in `src/rules.mjs` gives it its own
part of the flow, `test/graph.test.mjs` proves that part for every flow, and
`test/assets.test.mjs` plays an image, a video and a sound up to the pull
request, with fake generators and a scripted reviewer. Not tried: a real
generator, a real reviewer that looks. Point 4 holds for pictures and three
moments of each video; no model listens to a sound.

Not done, on purpose:
- a refused picture in a task that also writes code: the code step may not
  change it, so the task stops, and `peer back <issue> plan` starts it again;
- a 3D object from a picture already in the repository: the approval would have
  to cover that picture too. `peer make 3d --image` does it by hand;
- a mark inside the `glb`: no open program was found that puts one and finds it
  again. The commit and the pull request say where the object comes from;
- a look at it: it takes a renderer, one more program for a kind nobody uses yet.

## Before (read in the code)

- `use` and `parts` already choose a model for each kind (`policyFor`), but
  only `peer make`, typed by a person, reads the choice for media.
- `src/make.mjs`: "Only the user starts one: no agent can, because it runs
  outside the sandbox." A task that needs an icon stops or invents one.

## Design

1. **The plan asks, Peer makes.** The plan step may write
   `.peer-task/assets.json`: kind, words, path, size or length. The agent
   never starts a program and never names one.
2. **Two locks.** `project.yaml` says where assets may go (`assets.paths`) and
   which kinds. `peer.yaml` says `assets: ask` (default) or `auto`. With `ask`
   the list waits for `peer run <issue> --assets <hash>`, as native code does.
3. **Between plan and test**, Peer frees the memory, makes the files grouped by
   model, measures them like the studio, commits them with their provenance.
   Large ones go through Git LFS when the repository uses it; otherwise a file
   above `assets.max_mb` (10) stops the task.
4. **Looked at.** A reviewer that sees pictures reads the images. The pull
   request lists each file, its model, its licence and its words.
5. **3D** gets a catalogue entry to choose by hand, TRELLIS.2 through
   [trellis2mlx](https://github.com/lyonsno/trellis2mlx). It is not a default:
   it starts from a picture and one of its weights (DINOv3) has gated access.

## Proof

- `test/assets.test.mjs`: a path outside `assets.paths`, a kind not allowed and
  an unapproved list make nothing; the model of the part is the one called.

## Done when

On a real project, one issue delivers a screen with a generated picture and a
sound, each from the model of its part, in one pull request.
