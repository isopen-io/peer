# The studio: films and music

Peer makes a film of 60 seconds at most, or a piece of music, from one idea. You approve the plan, then the finished file. Between the two, Peer works alone.

**No real generator has run through this chain on a Mac yet.** It was tested with programs that draw test patterns and hum. Expect to correct a command in [peer.yaml](../settings/peer-yaml.md#models).

```bash
brew install ffmpeg
peer models                                                # what to install, and each licence
peer new film "a lighthouse keeper finds a letter" keeper  # writes keeper/production.yaml
peer approve keeper                                        # the plan, once you have read it
peer produce keeper                                        # everything else
peer approve keeper                                        # the film, once you have watched it
```

## In the loop

`peer talk --film "…"` or `--music "…"` asks for the same thing in the [chat](requests.md) of a project, with the models of that project or part. `peer go r3` approves the plan, and the loop does the rest: no `peer produce`.

- **Turns.** Two heavy models do not fit in this Mac, so software and studio take turns: a pull request, then the studio, then the next one. When one has nothing to do, the other goes on.
- **A studio turn** ends after `limits.studio_minutes` (60), between two assets, or as soon as you send a message or pause. What is made stays. A single asset is never cut, so a turn may last longer than its time.
- **Hours.** `peer config set limits.studio_hours 22-7` keeps the studio for the night. By default it has none.
- **A stop** waits for you in `peer status`: correct `production.yaml` and approve it again, or `peer retry r3` for new tries.
- `peer approve r3`, `peer produce r3` and `peer drop r3` take the request in place of the folder. Giving up keeps the folder.

### To the repository

`peer approve r3 --to public/media/intro.mp4` approves the finished file, then has the loop open a pull request that brings it there, a film with its subtitles beside it. Without `--to`, the file stays in its folder.

- The path must be allowed by [`assets`](../settings/project.md#media) in `project.yaml`, with `video` or `music` among its `kinds`. A place that is refused approves nothing.
- The pull request holds the very file you approved, checked by its hash, with the plan and the model, licence and seed of each part. If the file or the plan changed since, the task stops and says so.
- A file above `max_mb` stops the task, unless the path belongs to Git LFS. A film often is: set one or the other first.
- It is never merged by itself, even with `merge: auto`.
- `peer approve <folder>`, for a production outside any project, has no repository to go to.

One software turn carries a task to its pull request, which may take hours: a film advances slowly beside a full queue.

## The folder

| File | Holds |
|---|---|
| `production.yaml` | the plan: read it, change it |
| `film.mp4` and `film.srt`, or `track.flac` | the result |
| `storyboard.jpg` | with `storyboard: approve`: the key picture of each shot, on one sheet |
| `report.md` | each check, each measure, and what nobody verified |
| `film.mp4.json`, `track.flac.json` | where it comes from: models, licences, words, seeds, hashes |
| `assets/` | every picture, voice, sound and clip Peer made, with a `.json` beside each, and an exact copy of each picture of yours, `own-…` |
| `approvals.json`, `state.json` | what you approved, what is made. Peer writes them |

Peer replaces a result only when it wrote it. If you changed `film.mp4`, `film.srt`, `track.flac`, their `.json` or `report.md`, or put your own file there, Peer first renames it, such as `film.yours.mp4`, and says so.

An asset is known by what made it: model, command, words, seed, settings and input files. After a change, only what is missing or different is made. After an interruption, the call that was running starts again; an asset already there is only measured again. Remove `assets/` to free the disk: Peer then makes everything again, and a generator does not always give the same file twice.

## Approvals

`peer approve` approves `production.yaml` as it is now, to the byte, with the pictures of yours it names. Any later change asks for your approval again. When the file is finished, the same command approves that exact file, and for music the take it comes from. There is no other question. The generators receive the copy of your pictures, so a file changed during the work changes nothing in it.

With `storyboard: approve` in the plan of a film, the first approval covers the pictures too: `peer produce` first makes only the reference and key pictures, writes `storyboard.jpg` and stops. Look at it, then `peer approve` approves the plan and that sheet together, and `peer produce` makes the rest. A wrong picture costs seconds, a wrong shot costs minutes. For a film asked for in the chat, write the key in its `production.yaml` after `peer go`; the loop then leaves it to you: `peer produce r3` makes the pictures, `peer approve r3` approves them, and the loop goes on.

## The voices of people

A model that clones lends a recorded voice to new words, in any language it speaks. `qwen3-tts`, which Peer comes with, does it from a few seconds:

```bash
peer voice add ana ana.wav --consent "Ana Diaz, in writing, 3 May 2026" --about "low and calm"
peer make voice "Bonjour, et bienvenue." --voice ana
peer voice                     # the voices a work may choose, and who agreed
peer voice remove ana
```

- **Yours, or that of a person who agreed.** Peer asks who, keeps the answer, and adds no voice without it. Most countries forbid the rest, and no check replaces your word.
- Only you add one, in a terminal of this computer. No request, no model and no page can. Once it is there, a film (`voice: ana`), a task and `peer make` may choose it. `-p <project>` keeps it for that project: whoever may ask for work there may then have it speak.
- A clean recording of 3 to 30 seconds: one person, no music, no echo. ffmpeg opens it in the sandbox and writes it again. Its exact words are needed: `--words "…"`, or the model of `use.transcript` writes them, for you to check.
- It stays in `~/.peer/voices`, readable by you alone. What is made with it carries [the marks](#the-mark) of any generated sound. The list that you approve, the file beside the sound and the report of a film say whose voice it is.
- Another model clones when its entry has `with_voice`: [the catalogue](../settings/peer-yaml.md#models).

## production.yaml, for a film

| Key | Meaning |
|---|---|
| `kind`, `title`, `idea` | `film`, its title, and your words |
| `language` | the language of the dialogue: `en`, `fr`… |
| `style` | one look for every shot |
| `format` | `width`, `height`, `fps`; 1280, 704 and 24 by default |
| `characters` | `name`, `look`, `voice` (a name the voice model knows, or [the voice of a person](#the-voices-of-people)), `voice_notes`, `picture` (your own file, in this folder) |
| `shots` | `seconds` (20 at most), `image`, `motion`, `characters`, `dialogue` (`speaker`, `line`), `sound`, `scene`, `seed`, `picture` |
| `music` | `brief`, `bpm`, `key`, `seed` |
| `seed` | changes everything; the `seed` of a shot changes that shot |
| `use` | another model of the catalogue for this film: `{ video: my-model }` |
| `storyboard` | `approve`: you approve the key pictures with the plan. Off by default |
| `judge` | `true`: the model that sees ([`use.vision`](pictures.md), else the one that writes) looks at each shot. Off by default |
| `limits` | `tries` (3, or as [the effort](../efforts/README.md#what-changes) says: 1 to 8), `each` (`{ shots: 8 }`: one step only, 10 at most), `word_errors` (0.3), `loudness` (-14 LUFS) |

Only you write `storyboard`, `judge`, `use` and `limits`: a plan written by the model never holds them. Peer writes `limits` for you from your words, such as "at most 8 tries for the shots", and from [`loops`](../settings/peer-yaml.md#loops). These steps form [a graph](../engine/graph.md), which `peer graph <folder>` and the page show.

Peer makes the voices first, since a line longer than its shot stops the work. Then the effects, the music, a reference picture of each character, a key picture for each shot, and each video from its key picture. ffmpeg assembles them: the music steps back under the voices, the volume is set, and the dialogue becomes a subtitle track.

The lips do not follow the voices: the model that writes the plan is told to put a voice off screen, on a face seen from behind, or in a wide shot. The sound a video model makes with its pictures is not used.

## production.yaml, for music

| Key | Meaning |
|---|---|
| `kind`, `title`, `idea`, `language` | as above |
| `brief` | style, mood, instruments, voice |
| `structure` | the sections, in order |
| `lyrics` | each section under its `[Verse]`; without them, an instrumental |
| `bpm`, `key`, `seconds` | such as 96, `D minor`, 120 |
| `seeds` | one take for each, 1 to 8 |
| `use`, `limits` | as above; `word_errors` is 0.5, and 1 measures the words without refusing any |

The track comes from the take with the fewest measured defects. This is not a judgement of the music: listen to the others in `assets/`, then `peer approve <folder> --take 2` to choose, `peer produce` to make the track from it, and `peer approve`. The take you chose or approved stays until you choose another or approve another plan. If it stops passing its checks, Peer says so rather than taking another.

## What is checked

A refused asset is made again with another seed, `limits.tries` times in all. Then Peer stops and shows the last one. Running `peer produce` again gives it as many new tries. If ffmpeg itself is stopped before its end, Peer concludes nothing about the file and stops.

| Check | Proves | Does not prove |
|---|---|---|
| reads to the end | ffmpeg decodes the whole file without error | that every player reads it |
| length, format, streams | what the file holds, as measured. A shot is as long as its decoded pictures, whatever its sound lasts; the pictures and the sound of the film are measured apart | that sound and pictures match within the film |
| not black, moves | a shot is not black, or still, for 90 % of its time | that it shows what was asked |
| sound, no hole | it is not silent; music has no silence of 5 s. Below 0.4 s there is no loudness to measure: the highest sample must pass -50 dBFS | that the sound is the right one |
| clipping | no run of flattened samples at full scale. Lower than -0.1 dBFS it is a note for you, since a clean low tone and a square wave look the same | that nothing was clipped before its volume was lowered, or that there is no other distortion |
| loudness, true peak | the volume of the finished file, by EBU R128 | that the mix is pleasant |
| tempo, key | nothing: a note says what Peer estimates from the sound beside what was asked | the tempo and the key. Twice or half the tempo, or a neighbour key, are usual mistakes, and the estimate was only tried on sounds drawn by ffmpeg. It refuses nothing |
| shows who, where, doing what | with `judge: true`: what the model that sees answers about three pictures of each shot. "No" makes the shot again, "unsure" is a note, an answer that cannot be read is "not verified" | that the answer is right: it was never compared with a person's |
| same face | with `judge: true`: a note, each character beside their reference picture | that the face is the same. It refuses nothing until 50 pairs judged by a person show how often it is right: [`peer bench faces`](../engine/bench.md#faces) collects them |
| words | with a transcriber: the share of words that differ from the script | the accent, the emotion; a transcriber also makes mistakes |

`word_errors` is a first guess, not calibrated: no real song has been measured yet. [`peer bench music`](../engine/bench.md#music) draws a limit for songs from what you understand. Numbers written as digits count as differences. Songs are transcribed with their music, which adds errors. Without a transcriber the report says "words not verified".

```bash
peer config set use.transcript whisper     # listens to voices and songs
peer config set use.stems demucs           # separates a track into stems
```

Chosen later, they work on what exists: nothing is made again unless its words fail.

Nobody but you judges whether it is good, or whether it resembles an existing work.

## The mark

A file can say in three layers that a model made it. `peer make` and `peer produce` put them on what they give you, and look for each one again before they claim it.

| Layer | What it is | What removes it |
|---|---|---|
| metadata | the IPTC term `trainedAlgorithmicMedia`, always, written by Peer itself | almost any site or tool that writes the file again |
| watermark | a signal hidden in the sound or the picture, by a program you choose | meant to survive a compression; **not measured here yet** |
| signature | a C2PA manifest, by a program you choose | any change: that is its use |

```bash
peer config set use.mark '[audioseal, trustmark, c2patool]'   # none by default; one name alone also works
peer mark check film.mp4                                      # which layers this file still holds
peer mark test mine/*.wav                                     # marks copies of files of yours, compresses them once, counts
```

`peer mark check` answers for each layer: found, absent, other (a mark that is not Peer's), broken, or not checked, with the reason. A file without any layer may still come from a model. A chosen program that is missing stops `peer make` and `peer produce` before they start; a layer that was put and is not found again is a note in the report.

- **The key.** Peer makes it with `openssl`, once, in `~/.peer/signing`. No authority knows it, so other tools will call the signer unknown. It proves that the file did not change since it was signed, not who made it. All the files signed on one Mac carry the same certificate: whoever holds two of them can tell. Remove that folder to have a new one. c2patool's own documentation calls a key given this way fit for development and tests only: for a signer that others recognise, describe your own entry with your certificate.
- **`track.flac` is not signed.** c2patool puts its data before the start of a FLAC file, where some players no longer recognise it. The report says so.
- **The pictures of a film carry no watermark.** No program for video was found that states it works on a Mac. The film carries the one in its sound; a silent film has none.
- What a [task](../settings/project.md#media) makes, and the files in `assets/`, carry the metadata only.

What was checked, on 26 December 2026:

| Program | Licence | Verified | Not verified |
|---|---|---|---|
| [c2patool](https://docs.rs/crate/c2patool/latest) 0.29.1, signature | Apache 2.0 or MIT | [Homebrew](https://formulae.brew.sh/formula/c2patool) has it for Apple Silicon. Run on Linux with the command and the key above: png, jpg, webp, mp4, m4a, wav and mp3 are signed, still readable, found again, and one changed byte is reported | a run on a Mac |
| [AudioSeal](https://github.com/facebookresearch/audioseal) [0.2.1](https://pypi.org/project/audioseal/), sound | MIT, code and weights | the program starts, reads and writes, on Linux, with a model that had learned nothing | that it finds its watermark: its weights could not be downloaded here. Its project does not mention the Mac |
| [TrustMark](https://github.com/adobe/trustmark) [0.9.2](https://pypi.org/project/trustmark/), pictures | MIT, code and models | its code knows the Mac's graphics processor; its coding of the message was run, not its networks | the same: that it finds its watermark. [It does not read video](https://opensource.contentauthenticity.org/docs/durable-cr/tm-faq) |
| [VideoSeal](https://github.com/facebookresearch/videoseal), video | MIT | left out: its documentation asks for an NVIDIA card | |

Before you rely on a watermark, run `peer mark test` on twenty files that Peer did not make. Any other program can take the place of these: see [`mark` in the catalogue](../settings/peer-yaml.md#programs-that-mark).

None of this may be enough for the law that applies to you, and it is not legal advice.

## Safety and limits

- Generators run with your rights, outside the sandbox, as with `peer make`. Only you start them, with `peer produce` or by accepting the plan of a request.
- The text model writes the plan. It cannot choose a program, a file or a limit, and its words reach a program only as quoted values or in a file, never as a command, an option or an ffmpeg filter.
- Peer follows no link inside the folder, and itself writes only there and in `~/.peer`. A generator is not held to that.
- One heavy model at a time. Work is grouped by model, but a generator that is a command loads its model at each call.
- Tempo and key are asked for, and only estimated.
