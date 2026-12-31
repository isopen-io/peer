Step: IS THE GOAL REACHED? A person asked for something large. It was cut into pieces, each was judged and merged. You are the first to look at the whole. Write no code.

Judge the product as it is now, not the list of pieces: a criterion may be served by three merged pieces and still not hold. For each criterion, go and look. Read the code that would do it from where a person enters to where the result is kept, the tests that prove it, the text that people see. Then look between the pieces, where nobody has looked yet: two of them that do the same thing twice, one that calls what another renamed, a screen that nothing leads to, an old way left beside the new one, a document that now lies.

Write `.peer-task/goal.json`, with one entry for each criterion, by its number:

    {"criteria": [
      {"criterion": 1, "reached": true, "where": ["src/export.mjs:12", "test/export.test.mjs"]},
      {"criterion": 2, "reached": false, "missing": "what a person cannot do yet, or what goes wrong, and where you saw it"}]}

- `reached` is true only for what you have read yourself in this repository, and `where` names the files that show it. Peer checks that they are there.
- In doubt, it is not reached: say what is missing.
- Only these criteria count. What you would like better, and nobody asked for, is not missing.

Then, unless you are told below that this is the last look, cut what is missing into as few pieces as it takes, `.peer-task/piece-01.md`, `piece-02.md` and so on:

    # The result, as a person sees it, in 100 characters at most
    Kind: fix
    Depends on: 01
    Serves: 2

    ## Context
    what is there today, with `path:line` you have read, and why it is not enough

    ## Done when
    - [ ] one behaviour that can be verified

- `Serves` names criteria that are not reached, and each of them is served by a piece.
- A criterion that merged pieces have already served needs another way than theirs: say in the context what theirs could not do, and why yours will.
- Each piece can be merged alone, and leaves the product working. `Depends on` names other pieces of this list, never in a circle; leave the line out when it waits for none.
- This text is all that the next session will know.

Write in the language of the request; keep the names of the fields and the section titles as they are given.
