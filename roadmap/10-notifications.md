# 10 — Notifications and reminders: be told when a human is needed, and only then

## Goal

One notification when a human must act — never a stream of progress.

## Where it stands

**Written, and tested on Linux with a fake `osascript`. Not yet seen on a
real screen.**

- `src/notify.mjs` reads what waits from the state of the work, instead of
  announcing it from the code that stopped. An answer given anywhere ends it.
- **What rings**: a stopped task, a question or a proposal, a finished or
  stopped film or track, a cause that holds Peer back (`02-hindrance.md`). Several
  at once make one notice.
- **What does not**: progress, an open pull request, a pause you asked for, a
  hot Mac, a network cut shorter than ten minutes, a turn that fails less
  than three times.
- **Once.** One notice an hour at most for the same task or cause. A stop
  that comes sooner is told when the hour ends, if it still waits.
- **Once more** after `notify.remind_after` hours (12; 0 for never), then silence.
- `peer remind <issue | request id> [hours]` tells you one more time, if it still waits.
- `notify.done: true` also tells what is delivered: merged, and green on CI.
- `peer status` lists what waits under WAITING FOR YOU, and what holds Peer
  back at the top.

## Limits

- The loop tells between two turns: a reminder due during a long turn comes
  at its end. A task played by hand (`peer run`) that stops is told by the loop, if it runs.
- No quiet hours: the Mac's own Focus mode does that.
- Windows and Linux: `13-windows-linux.md`. Several machines: `03-fleet.md`.

## Proof

`test/notify.test.mjs`: the hour, the reminder at `remind_after` and not
before, a decision told once, broken settings that make nobody be told twice,
and the whole path up to the command that shows the notice.
