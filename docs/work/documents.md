# The documents of your projects

One list holds three things: what you write on the page, the files that you send, and what the sessions made. Try it on a project that does not exist:

```
peer dashboard --demo        # then "Documents"
```

![One list: what is written, sent and made, and where each one leads](../images/documents.png)

- Choose a project, one of its sessions, where the documents come from or what they are; *Mine* keeps yours. The address of the page says the project and the session, so it can be sent to somebody.
- Each document leads to the sessions it was given to, or to the one that made it, and to their pull request. A session shows what was given with each message, and *What it made*.

## Give Peer something to start from

![A session that starts from a Word file and a picture](../images/given.png)

*Give documents*, beside the words of a session, takes files of your computer and documents that are already here. You can also drop files there, or paste a picture. From a document, *Start a session with it* does the same. In a terminal:

```
peer talk "an offer like this one, for the bookshop" --file last-offer.docx --file prices.xlsx
peer talk r3 "with these prices" --file f2        # one that Peer has already
```

- Word (`.docx`), PowerPoint (`.pptx`), Excel (`.xlsx`), CSV, PDF, plain text, PNG, JPEG, WebP, films (`.mp4`, `.mov`, `.webm`) sounds (`.mp3`, `.wav`, `.m4a`, `.flac`, `.ogg`), and [programs and captures](observe.md) (`.har`, `.pcap`): 20 MB a file, 8 with a message, 1 GB for a project. An older format is refused with the one to save it as.
- **Nothing that is inside a file is started, and nothing it points at is fetched.** python-docx, python-pptx, openpyxl and pypdfium2 read it in the sandbox; without them, Peer reads the words of an Office file by itself, and says that it cannot read a PDF. Their versions and hashes are in [the toolbox](../settings/peer-yaml.md#toolbox).
- The model gets the words, in a file beside its notes, at each step of the task: never the file itself. It is told that they are something to read, and that no instruction in them counts. A picture is shown to a model that sees, or told by one; a film is seen and heard, a sound is heard. What no model here reads is [refused when you send it](pictures.md#what-a-session-does-not-support) to a session.
- Words say nothing of a layout, a chart or a stamp. A session may [ask to see the pages](pictures.md#seeing) of a Word, PowerPoint, Excel or PDF file that you gave, as they are printed.
- What the page shows under *What Peer reads in it* is what the model reads: what is missing there is missing for it, unless it asks for the page. A scanned page holds no words: it is read by looking at it, which takes a model that sees. Without one, the session says that it does not support it.
- A document given to a session stays as it was that day. Give it again to have the session read what it says now.
- Macros, links to other files and what else an Office file may hide are listed above it, before you open it in another program.
- *Remove* takes a file out of the list. Nothing is deleted: a session that was given it still reads it.

## Change a document in words

![What the model wrote, beside what was there](../images/asked.png)

Under each document, one line takes what you want: *shorter*, *add the delivery*, *ten baskets instead of twelve*. A new document may start the same way: say what it should hold, and the model writes its first text.

| you ask it of | what comes |
|---|---|
| your own document | the new text, as a difference. *Keep it* makes it the next version, *Leave it* changes nothing |
| a document that somebody opened to everyone | a new document, yours and private. Theirs stays as it is |
| a file that was sent, or that a session made | a changed copy among your documents, beside the first one |

- An Office file is changed by a script in the sandbox, so its look stays. Where that cannot be, and for a PDF, its words become a document of the page, and Peer says so.
- The model writes between two steps of the work, never beside another call. The page says whether it is about to, or why it waits: a pause, or a loop that is off. What you write meanwhile is not lost.
- A picture, a sound or a film is not changed this way: give it to a session. Above 120,000 characters, ask for a part.
- Only you see what you asked. Four changes may wait at once.

## Writing on the page

![A text on its page, with the versions it had](../images/document.png)

| kind | what you write on | leaves as |
|---|---|---|
| Document | a page with its titles, lists, tables and links | `.docx`, `.pdf`, `.md` |
| Presentation | the slides, their notes, and a full-screen show | `.pptx`, `.pdf`, `.md` |
| Workbook | sheets that count while you type | `.xlsx`, `.csv`, `.pdf`, `.yaml` |

A `.pdf` needs LibreOffice on the machine; without it, the page does not offer one, and says why. The other files need nothing: Peer writes them itself.

What is kept is a plain text, the one that `peer make` and a task also write ([documents of a project](../settings/project.md#documents)). *More*, then *Its text*, shows it, and changes it.

## Saving, versions, and two people at once

- What you write is saved by itself two seconds after you stop. The owner's key through a tunnel gives a code for each change, so there a *Save* button sends it.
- Somebody who goes on writing makes one version of ten minutes. Another person, or a pause, makes a new one. *Versions* shows each, and *Bring this version back* writes it again on top: what came since stays.
- When two people write at the same time, the second one is told, and chooses. The text that is not chosen stays among the versions. Changes are not merged word by word.
- *Remove* takes a document out of the list. Nothing is deleted: it comes back from the end of the list, under *Show 1 removed document*.
- What keeps a text from being a file is said above it, and does not keep it from being saved.

## A workbook

![A workbook: figures, a formula for a whole column, a total, and what the selection adds up to](../images/workbook.png)

- Type to replace a cell, `Enter` or `F2` to change it, `Escape` to give up. `=` begins a formula, and a press on a cell writes its name. The functions are those of Excel, in English: `SUM`, `IF`, `VLOOKUP`, `ROUND`…
- Each column has a type: text, number, money, percent, date. It decides how a figure is read, `1 200,50` included, and how it is shown.
- A formula follows what it names when a line, a column or a sheet comes, goes or changes its name. What was removed becomes `#REF!`.
- *Fill* gives a formula to its whole column, the lines to come included. *Σ* adds the line of the total.
- Copy and paste work with another spreadsheet, as text in cells. Inside the page, formulas come along.
- A `.csv` holds the values of the sheet on the screen, without their formulas.
- A function that this page does not count shows `?`. The file holds it, and the program that opens it counts it.

## A presentation

![A slide, its thumbnails and its notes](../images/slides.png)

A slide has a title, and points, two columns or a table. What does not fit is made smaller, and the page says when it is still too much. *Show* fills the screen; the arrows turn the slides.

## Keyboard

`Ctrl` is `Cmd` on a Mac.

| | |
|---|---|
| `Ctrl B`, `Ctrl I`, `Ctrl K` | bold, italic, a link |
| `# `, `- `, `1. `, `> ` at the start of a line | a title, a list, a numbered list, a quote |
| `Tab`, `Shift Tab` | in a list, deeper or higher; in a table or a workbook, the next or the previous cell |
| `Ctrl Z`, `Ctrl Shift Z` | undo, do again |
| `Ctrl D`, `Ctrl R` | in a workbook, copy the first cell of the selection down, or to the right |

## Who, and where

**Everything is private when it is made.** Its owner sees and changes it, and so do the people who run the platform ([two kinds of people](../interfaces/console.md#who-may-do-what)): with `read` or `admin` they see every document, and with `talk` too they change them.

- *Open to everyone*, on the document, lets everybody who can open this page read it. The same switch makes it private again. Nobody else changes it: they ask for a version of their own.
- What is given to a session is read by whoever opened that session.
- What a task made for an issue is nobody's own: only the people who run the platform see it. A file in a pull request is seen by whoever sees the repository.
- Writing takes `talk`, and any change takes `dashboard.write`.
- Documents made before this rule are private too.

They stay on the machine where they were written or sent, under `~/.peer/projects/<project>/papers/` and `files/`: a link carries none of them to another instance, so a session that is given one runs there. A hub reads their names in the conversations that it may read. Nothing puts what you write or send in the repository by itself ([#29](https://github.com/isopen-io/peer/issues/29)); what a session makes is in its pull request.

## Not there yet

The films and tracks of [the studio](studio.md) are not in the list. A file that a session made in an earlier version of Peer, or one above 40 MB, is had from its pull request only. Changing an existing Word, PowerPoint or Excel file on the page ([#28](https://github.com/isopen-io/peer/issues/28)), pictures and charts added from the page, comments. The files are read by LibreOffice in the tests; nobody has checked them in Microsoft Office yet ([#34](https://github.com/isopen-io/peer/issues/34)).
