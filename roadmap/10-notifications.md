# 10 — Notifications and reminders: be told when a human is needed, and only then

## Goal

One notification when a human must act — never a stream of progress.

## Today (measured)

- `src/loop.mjs` `alert` uses `osascript` `display notification` for
  stops and the `SICK` pause only. No reminders, no quiet hours, no
  deduplication beyond the `SICK` file.
- `noteStop` alerts on every stop; a flapping task can alert repeatedly.
- `limits` has no notification settings.

## Design

1. **Three kinds, one channel.** `stop` (task stopped), `decision`
   (a question needs a human, see `clarify`), `done` (a task merged —
   only when `notify: done` is enabled). Everything else is silent.
2. **Deduplication.** The same task alerts at most once per hour; the
   same cause (e.g. `SICK`) once per pause.
3. **Reminders.** A stopped task with no human answer for
   `remind_after` (default 12 h) re-alerts once, then stops. A
   `peer remind <number>` schedules a one-shot check.
4. **Platform-native, no vendor.** macOS notification centre via
   `osascript` (today); Windows toast / Linux `notify-send` in
   `13-windows-linux.md`. No push service, nothing leaves the machine.

## Tiers

- All profiles identical; fleets alert only on the machine that owns
  the task.

## Proof

- `test/notify.test.mjs`: duplicate alerts within the hour are
  suppressed; a decision alerts once; a reminder fires after
  `remind_after` and not before.
- `peer status` shows pending notifications.

## Done when

A stopped task pings exactly once, a decision pings once, and a
finished task stays silent unless asked.
