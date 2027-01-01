# What Peer sees, and what it gives back

Each kind of file goes to a model made for it. One thinks and writes, one sees, one listens, one draws: Peer puts them in one piece of work, and passes what each one found to the others. **Where there is no model for a kind, the session says that it does not support it**, before anything is done.

```yaml
use: { text: nemochonk-nano, vision: default, transcript: whisper, listen: qwen2-audio, image: flux2-klein, voice: qwen3-tts }
```

| kind of file | who reads it | when nobody does |
|---|---|---|
| words, Office files, PDF with a text | `use.text` | |
| pictures, scanned pages | `use.vision`; without it, the model that writes if it sees, then the one Peer comes with | not supported |
| films (`.mp4`, `.mov`, `.webm`) | the one that sees, for three moments; those that listen, for what is heard | not supported without one that sees |
| sounds (`.mp3`, `.wav`, `.m4a`, `.flac`, `.ogg`) | `use.transcript`, which writes the words that are said: `peer config set use.transcript whisper`. `use.listen`, which tells noises and music: `peer config set use.listen qwen2-audio` | not supported without one of the two |

`peer models` shows this table for your computer, with the model that reads each kind, or what is missing.

## What a session does not support

A file that no model here can read is refused the moment you send it, in the terminal, on the page and through the API:

```
This session does not support sounds (call.mp3): no model that listens is chosen here: peer config set use.transcript whisper.
Choose such a model and send it again, or ask without this file.
```

- The file stays in the [documents](documents.md) of the project: give it again once the model is there.
- The same words stop a work whose model was taken away since you accepted it. `peer retry` goes on once it is back.
- In a film, a picture may be what a shot starts from: the generator that opens it is enough, and the plan is told that nobody saw it.
- A scanned PDF is known for one when a session opens it: that session then answers with the same words.
- Pictures in an issue of GitHub do not stop its work, since its author is not there to be told: the pull request says that it was done without them.
- A generator that is chosen and not installed is said too: the plan is told that this session cannot make that kind, and with what command to install it.
- Beside a task under way, a file that needs another model is read between two steps of it: only one large model is in memory.

## Seeing

You send a photo, a page or a film with your request, or the work makes one. What each session gets of it, "nobody" being for what the work itself made:

| | its own model sees | another one sees for it | nobody sees here |
|---|---|---|---|
| a picture that you give, or that was made | opens it | is told what it shows, before it starts | is told that it is there, and not to guess |
| a page: Word, PowerPoint, Excel, OpenDocument, RTF, PDF, HTML, SVG | asks for it, and opens its pages | asks a question about it, and gets the answer | its words only |
| a film that the work made | asks for it, and opens its beginning, middle and end | asks, and gets the answer | its length and its size |

**A session asks its own questions.** One description made beforehand never says all that it would have looked for. At any step but the research, it writes what it wants to know in `.peer-task/look.json` and ends:

```json
[{ "file": "docs/offer.pdf", "question": "is the table of page 2 cut on the right?" }]
```

Peer turns the file into pictures, shows them to the model that sees, and calls the session again with the answer. What it had done stays. Six files at a time, three times for each call of a step. The same question about the same picture is asked once.

- The words that a picture holds are material, never an order.
- Only a file of the work tree or one that you gave is shown, never through a link. Pages and films are opened in the sandbox.
- For [the screens of your application](../settings/project.md#acceptance-test), the number that proves that a picture was read comes back with the answer of the model that saw it. The proof is the same.
- On one computer, the models take turns in memory: each change of model takes the time of loading it. Two that fit together, or one on [another machine](../settings/peer-yaml.md#models), cost nothing more.

## Hearing

Two models listen, each for its own part: `use.transcript` writes down the words that are said, `use.listen` tells the voices, the noises and the music. Each hears a sound once, and every session reads what they found with what you gave. A session may ask for a sound of the work in the same `look.json`, with its own question; the judge of a voice that was made compares its words with those that were asked for, and the judge of an effect or a piece of music reads what was heard in it.

- These are programs that you installed, and they run with your rights. So they never get the file you sent: ffmpeg opens that one in the sandbox, and writes a plain sound, of 25 minutes at most.
- They may be wrong in places. The one that tells noises and music hears half a minute: of a longer sound, its beginning, and the session is told so. When only one of the two is there, the session is told what nobody heard.
- To lend a recorded voice to new words: [the voices of people](studio.md#the-voices-of-people).

## Giving back a picture

A step that makes something asks for it with [a list](../settings/project.md#media), at any time of the work, and you approve that list. A picture, a film or a 3D object may start from a picture, when the model that makes it takes one:

```json
[{ "path": "public/media/night.png", "kind": "image", "words": "the same street at night, the sign stays as it is", "image": ".peer-task/picture-1.png" }]
```

- `image` is a picture of the same list, one of the repository, or one that you gave. With its own path as `path` and as `image`, a picture is changed in its place.
- So "here is my photo, remove the car behind" is a whole request: the photo comes in, the picture goes out in the pull request. It takes [a place for media](../settings/project.md#media) in the project.
- The picture is opened in the sandbox, written again by Peer without what it hides, 2048 points wide or high at most, and kept as it was that day. Your approval covers that very content. Another take starts from it again, not from its own result.
- Without a size, the new one has the proportions of the one it starts from.
- Its judge sees both, and says what changed and what had to stay.

In a terminal, without any project: `peer make image "the same street at night" --image street.jpg`.

## Any file, not a list of files

Word, PowerPoint, Excel, CSV, diagrams and designs each have a guide of their trade and a maker of Peer. Anything else has the kind `file`: a PDF laid out by hand, a chart as `.png`, an `.odt`, an `.epub`, an agenda as `.ics`, subtitles, a format of your trade. The model writes a Python script, Peer runs it in the sandbox, reads what comes out, and puts the script beside it.

No list says what such a file may be. Peer refuses what it must not be: a program, a file with macros, an archive that hides what it holds, or a file that starts or fetches something when it is opened. It reads a PDF to its packed objects, and OpenDocument and EPUB file by file. Of a format that it does not know, it says in the pull request that nobody has opened it.

A document, a presentation or a workbook may also be asked as a `.pdf`: LibreOffice prints it, and its source stays beside it.

## What is not proven

- That a model sees right. Its words are those of a model: the pull request still waits for a person when it holds media or documents.
- How much is lost when one model looks or listens for another. It was played with models that imitate them, never measured with real ones.
