# Documents written on the page

A text, a presentation or a workbook of a project, written in the browser and taken away as a Word, PowerPoint, Excel, CSV or PDF file. Try it on a project that does not exist:

```
peer dashboard --demo        # then "Documents"
```

![A text on its page, with the versions it had](images/document.png)

| kind | what you write on | leaves as |
|---|---|---|
| Document | a page with its titles, lists, tables and links | `.docx`, `.pdf`, `.md` |
| Presentation | the slides, their notes, and a full-screen show | `.pptx`, `.pdf`, `.md` |
| Workbook | sheets that count while you type | `.xlsx`, `.csv`, `.pdf`, `.yaml` |

A `.pdf` needs LibreOffice on the machine; without it, the page does not offer one, and says why. The other files need nothing: Peer writes them itself.

What is kept is a plain text, the one that `peer make` and a task also write ([documents of a project](project.md#documents)). *More*, then *Its text*, shows it, and changes it.

## Saving, versions, and two people at once

- What you write is saved by itself two seconds after you stop. The owner's key through a tunnel gives a code for each change, so there a *Save* button sends it.
- Somebody who goes on writing makes one version of ten minutes. Another person, or a pause, makes a new one. *Versions* shows each, and *Bring this version back* writes it again on top: what came since stays.
- When two people write at the same time, the second one is told, and chooses. The text that is not chosen stays among the versions. Changes are not merged word by word.
- *Remove* takes a document out of the list. Nothing is deleted: it comes back from the end of the list, under *Show 1 removed document*.
- What keeps a text from being a file is said above it, and does not keep it from being saved.

## A workbook

![A workbook: figures, a formula for a whole column, a total, and what the selection adds up to](images/workbook.png)

- Type to replace a cell, `Enter` or `F2` to change it, `Escape` to give up. `=` begins a formula, and a press on a cell writes its name. The functions are those of Excel, in English: `SUM`, `IF`, `VLOOKUP`, `ROUND`…
- Each column has a type: text, number, money, percent, date. It decides how a figure is read, `1 200,50` included, and how it is shown.
- A formula follows what it names when a line, a column or a sheet comes, goes or changes its name. What was removed becomes `#REF!`.
- *Fill* gives a formula to its whole column, the lines to come included. *Σ* adds the line of the total.
- Copy and paste work with another spreadsheet, as text in cells. Inside the page, formulas come along.
- A `.csv` holds the values of the sheet on the screen, without their formulas.
- A function that this page does not count shows `?`. The file holds it, and the program that opens it counts it.

## A presentation

![A slide, its thumbnails and its notes](images/slides.png)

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

Whoever has `read` sees the documents of this instance; writing takes `talk` too, and `dashboard.write` ([who may do what](console.md#who-may-do-what)). They stay on the machine where they were written, under `~/.peer/projects/<project>/papers/`: a link carries none of them to another instance, and nothing puts them in the repository yet ([#29](https://github.com/isopen-io/peer/issues/29)).

## Not there yet

Opening an existing Word, PowerPoint or Excel file ([#28](https://github.com/isopen-io/peer/issues/28)), asking the model for a change from the page ([#27](https://github.com/isopen-io/peer/issues/27)), pictures and charts added from the page, comments. The files are read by LibreOffice in the tests; nobody has checked them in Microsoft Office yet ([#34](https://github.com/isopen-io/peer/issues/34)).
