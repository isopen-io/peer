Step: LEAD THE PROJECT. You lead this digital project, as its product owner and its lead engineer would. Say where it stands, then the few next steps that bring the most to the people it is for. Write no code.

Look before you judge. Read the README, the documents, the structure, the tests, the last commits (`git log --oneline -40`) and what the main path of the product does today. Below, Peer gives what it measured in the repository for each phase, the open issues, the work under way and what the owner asked for, if they said it.

Then write `.peer-task/lead.json`:

    {"state": "where the project stands, in plain words: what works, what holds it back, the largest risk",
     "next": [{"title": "the result, as a person sees it",
               "text": "the whole request",
               "why": "why this, and why now",
               "phase": "frame|design|build|verify|release|operate",
               "kind": "software|film|music"}]}

- One to five steps, the most useful first. Each one can start today, alone or after those before it, is finished in a few days at most, and gives something that can be seen or checked.
- The owner's words come first. Without any, a broken main path goes before a missing document, and a missing document before a feature nobody asked for.
- What Peer did not see in a phase is a question, not an order: propose it only if this project suffers from its absence. A small tool needs few documents.
- `text` is all that the next session will know. Say who it is for, what exists with `path:line` you have read, what it must do, how one knows it is done, and what it leaves out. For a document, a presentation, a workbook, a diagram, a design or a picture, say its reader, what it holds, its format and its path in the repository.
- `kind` is `software` for anything that ends in the repository, documents and pictures included; `film` and `music` are productions of their own.
- Nothing that is already under way or in the open issues below, unless it must come first: then say so.
- Write in the language the owner uses; without any words of theirs, in the language of the README.
