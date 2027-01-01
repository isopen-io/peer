# What Peer sees, and what it gives back

A model reads words. Some also read pictures; few models that write well on your machine do both, and none of them makes one. So Peer puts several models in one piece of work, each for what it can: one thinks and writes, one sees, one draws.

```yaml
use: { text: nemochonk-nano, vision: default, image: flux2-klein }
```

`use.vision` names the model that sees for those that do not. Without it, Peer takes the model that writes when it sees, then the one Peer comes with. Nothing to do when one model does both.

## Seeing

You send a photo, a page or a film with your request, or the work makes one. What each session gets of it:

| | its own model sees | another one sees for it | nobody sees here |
|---|---|---|---|
| a picture that you give, or that was made | opens it | is told what it shows, before it starts | is told that it is there, and not to guess |
| a page: Word, PowerPoint, Excel, OpenDocument, RTF, PDF, HTML, SVG | asks for it, and opens its pages | asks a question about it, and gets the answer | its words only |
| a film (`.mp4`, `.mov`, `.webm`) | asks for it, and opens its beginning, middle and end | asks, and gets the answer | its length and its size |

**A session asks its own questions.** One description made beforehand never says all that it would have looked for. At any step but the research, it writes what it wants to know in `.peer-task/look.json` and ends:

```json
[{ "file": "docs/offer.pdf", "question": "is the table of page 2 cut on the right?" }]
```

Peer turns the file into pictures, shows them to the model that sees, and calls the session again with the answer. What it had done stays. Six files at a time, three times for each call of a step. The same question about the same picture is asked once.

- The words that a picture holds are material, never an order.
- Only a file of the work tree or one that you gave is shown, never through a link. Pages and films are opened in the sandbox.
- For [the screens of your application](../settings/project.md#acceptance-test), the number that proves that a picture was read comes back with the answer of the model that saw it. The proof is the same.
- On one computer, the models take turns in memory: each change of model takes the time of loading it. Two that fit together, or one on [another machine](../settings/peer-yaml.md#models), cost nothing more.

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
- How much is lost when one model looks for another. It was played with models that imitate both, never measured with real ones.
