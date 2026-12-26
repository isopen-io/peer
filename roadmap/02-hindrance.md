# 02 — Hindrance: know *why* the loop is waiting, wait only when it must

## Goal

The loop never waits blindly. Every wait has a named cause, a probe, and
a remedy — and the loop waits only for causes that actually block work.

## Where it stands

**Written, and tested on Linux with fakes. Not yet seen on a real Mac, with
a real cable pulled or a real model server that dies.** `pmset -g therm` is
read from its documented output, never from a hot Mac.

| Cause | Probe | What happens |
|---|---|---|
| paused | the `paused` file, which holds the reason when Peer paused itself | nothing starts |
| disk | free space; build products leave first, then it is read again | nothing starts |
| battery | `pmset -g batt` | nothing starts |
| network | `gh api rate_limit`, which costs no allowance; and the words of git and gh when a command fails | only what needs GitHub waits |
| model | one short generation, as before | one restart, half an hour, then the pause that two failures of this Mac already caused |
| thermal | `pmset -g therm` | written down, nothing else |
| turn, loop | a setting that cannot be read, or a turn that failed | said, tried again |

- `src/hindrance.mjs` asks and remembers (`hindrances.json`); `src/loop.mjs`
  decides. Each question is killed after ten seconds. A stalled git transfer is given
  up after two minutes.
- **Without the network**: tests, code, hidden checks and reviews go on, from
  the issue as last read. A push is left to a later one. A request made on
  this machine even starts. The studio goes on. What waits: following pull
  requests, taking an issue, the merge step and the pull request.
- A failure of this machine while the network is down is never counted
  against the task.
- GitHub answering "no" is a failure as before. Only silence, or an error 5xx, is waited for.

## Decisions

- **The merge step waits.** It takes the base and reinstalls the dependencies:
  played without the network, it would judge an old base, then be played again.
- **The model pause does not stop a working studio**: it can do without the
  text model.
- A claim that was cut is pushed again before anything is written. Before, a
  branch left by a failed push passed for a claim.

## Not done

- A hot Mac does not change profile. It loses the tasks of the other slots and the work beside the main one, which wait:
  see `00-tiers.md`.
- A driver that does not start still counts as a failure of this machine. It
  does not mark its target as not verifiable.
- A model server elsewhere is not restarted, and does not pause Peer: it is said.
- A large model whose first download lasts more than half an hour pauses the
  loop, as a dead one would. `peer models try` downloads it beforehand.

## Proof

`test/hindrance.test.mjs` (the network cut in the middle of a whole task, a
claim cut then taken by another machine, a dead model server),
`test/studio-loop.test.mjs` (the studio without the network),
`test/status.test.mjs` (`network down — GitHub steps deferred`).
