# 27 — Documents: the tools of the trade first

## Goal

A digital project is not only code. Peer makes its offer, its specification, its budget, its slides, its diagrams and its
designs, alone (`peer make`) or in a task that ends in a pull request.

## Written on 30 December 2026

1. **A script, in the sandbox** (`src/scripts.mjs`). The model writes Python with python-docx, python-pptx or openpyxl. Its
   first lines say what it needs. It runs in an empty folder, without a network on Linux.
2. **A toolbox** (`src/toolbox.mjs`, `toolbox/`). Peer fetches what was named: exact versions, hashes, built packages only.
3. **A file that is read** (`src/office/inspect.mjs`). No macro, no embedded program, no link to another file, no formula that
   reaches outside. LibreOffice counts the formulas and draws the pages; a model that sees looks at them, twice at most.
4. **Peer's own maker** (`src/documents.mjs`, `src/office/`), when the tools cannot be had or the model does not manage: a
   plain text, checked line by line, always gives the same file.
5. **In a task**: the list of media also takes documents, without an approval, since no generator runs. What a document is
   made from is committed beside it.

## Decisions

| Question | Decision | Why |
|---|---|---|
| Libraries, or a maker of our own? | Libraries first | Charts, masters, existing files: a maker of our own will never do as much |
| Then why keep one? | For a machine without a network or without Python, and for a small model that writes text better than code | Something comes out in every case, and what comes out is checked |
| May a model ask for any package? | No: a list, and what the owner adds | A name that a model invents may be a trap that somebody has published |
| Must a person approve the fetching? | Not for the list; `toolbox.download` can say otherwise | Its versions and hashes are in this repository, so they were read once |
| The script or the file in the repository? | Both | The file is what people open; the script is what they review and change |

## Proof

- Unit tests, and `test/toolbox.test.mjs`, which fetches, runs, breaks and corrects real scripts, up to the pull request.
- In the real Linux sandbox: no network, the repository only read, a link in place of the result refused.
- Left: a script written by a real model, macOS, the look of the files in Word, PowerPoint and Excel themselves.
