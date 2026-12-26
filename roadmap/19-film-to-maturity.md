# 19 — Film to maturity: 60 seconds, two approvals

## Today (read in the code)

The whole chain exists: plan, voices, effects, music, reference and key
pictures, shots, editing, subtitles, report. Three limits are written down:
lips do not follow voices, nobody checks that a character keeps the same face,
nobody checks that a shot shows what was asked.

## Design

1. **Pictures before minutes.** A contact sheet of the key pictures, made
   before any video, is part of the first approval when `storyboard: approve`
   is set. A wrong picture costs seconds, a wrong shot costs minutes.
2. **The model that sees judges the asked content.** Question by question, on
   three pictures of each shot: who is there, where, doing what. "No" makes
   the shot again; "unsure" is a note.
3. **Same face**: each character's reference is compared with each shot by the
   same model, as a note until 50 pairs judged by a person show how often it
   is right. It refuses only if it agrees with the person 9 times out of 10.
4. **Lips**: not promised. The plan prefers voices off screen, from behind or
   in wide shots. A lip model enters when one has a licence and a Mac
   version checked by lot 15.

## Done when

- A 60 s film is made on a real Mac with two approvals and no other
  human action, and the report gives its real rendering time.
- Of 5 films of 30 s, at least 4 are approved without changing the plan
  more than once.

## Written, 26 December 2026

- `storyboard: approve`: the key pictures are made first, on one sheet, and
  approved with the plan. The approval names the exact pictures.
- `judge: true`: the model that sees answers three questions on three pictures
  of each shot. "No" makes it again, "unsure" is a note, no readable answer is
  "not verified". Each face is compared with its reference, always as a note.
- The plan is told to prefer voices off screen, from behind or in wide shots.

Both keys are off by default and only a person can write them.

## Not proven

- No real film was made, so there is no rendering time and no share of films
  approved. The chain was tested with programs that draw patterns, and the
  model that sees was played by a script.
- How often that model is right about a shot or a face is unknown. The 50
  pairs judged by a person do not exist. `peer bench faces` collects them from
  the films with `judge: true`, asks the person without showing what the model
  said, and gives its rate. Tested with drawn pictures and a scripted answer.
- The refusal itself is not written: it waits for that rate. Peer asks more
  than 9 answers out of 10: at least 10 different faces, more than half of them
  seen, or a model that always says "yes" would pass.
- No lip model was looked for.
