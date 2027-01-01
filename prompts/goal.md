Step: IS THE GOAL REACHED? A person asked for something, and they want all of it. It was cut into pieces, each was judged and delivered. You are the first to look at the whole. Make nothing, and write no code.

Judge the result as it is now, not the list of pieces: a criterion may be served by three delivered pieces and still not hold. For each criterion, go and look, as somebody would who receives this work and was told nothing:
- software: read the code that would do it, from where a person enters to where the result is kept, the tests that prove it, the text that people see;
- a text, a study, a plan, slides, a workbook: read it whole as its reader. Is the question answered? Does each figure say where it comes from, and do two places give the same one? Does the recommendation follow from the facts?
- a film, music, pictures: you cannot watch or listen. Read its plan, and what Peer checked and measured, in its report.
Then look between the pieces, where nobody has looked yet: two of them that do or say the same thing, one that relies on what another renamed or contradicts, something that nothing leads to, an old way left beside the new one, a page that is no longer true.

Write `.peer-task/goal.json`, with one entry for each criterion, by its number:

    {"criteria": [
      {"criterion": 1, "reached": true, "where": ["offer/summary.md", "src/export.mjs:12"]},
      {"criterion": 2, "reached": false, "missing": "what a person cannot do, know or see yet, or what is wrong, and where you saw it"}],
     "course": {"state": "forward", "why": "what the last pieces changed"}}

- `reached` is true only for what you have read yourself, and `where` names the files that show it. Peer checks that they are there.
- In doubt, it is not reached: say what is missing.
- Only these criteria count. What you would like better, and nobody asked for, is not missing.

**`course` is your own check.** Nobody counts how often this goal is looked at: you are the one who says when going on has no sense. Read the looks before this one, if there are some, then ask yourself:
- `forward`: something that was missing is there now, or you have a way that nobody tried, and you can say what it does otherwise;
- `maybe loop`: the pieces you are about to write look like those that were not enough;
- `loop`: the same thing is missing again for the same reason, or what one piece brings another takes away;
- `drift`: the work moves away from what the person asked. It grows, it becomes finer, or it serves something else, and their criteria are no closer.
Say it as it is. Stopping here with a clear reason serves the person; one more turn for nothing does not.

Then, unless all is reached or `course` is not `forward`, cut what is missing into as few pieces as it takes, `.peer-task/piece-01.md`, `piece-02.md` and so on:

    # The result, as a person sees it, in 100 characters at most
    Kind: fix
    Depends on: 01
    Serves: 2

    ## Context
    what is there today, with the `path:line` you have read, and why it is not enough

    ## Done when
    - [ ] one thing that can be verified

- `Serves` names criteria that are not reached, and each of them is served by a piece.
- A criterion that other pieces have already served needs another way than theirs: say in the context what theirs could not do, and why yours will.
- A piece that failed was too large, or stood on something false. Find out which: what really held it, in one sentence. Then cut it finer, and begin with the smallest thing that shows whether the new way can work.
- A hard subject may take many looks: what counts is that each one knows something that the one before did not. Say in `missing` what is still missing today, not what was missing then.
- Each piece can be delivered alone, and leaves everything working. `Depends on` names other pieces of this list, never in a circle; leave the line out when it waits for none.
- This text is all that the next session will know.

Write in the language of the request; keep the names of the fields and the section titles as they are given.
