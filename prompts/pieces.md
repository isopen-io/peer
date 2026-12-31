## The whole of it, in pieces

This person wants all that they ask for, however large. Do not keep only the first result. `request.md` holds the whole goal, and pieces carry it: each one is developed, proved and merged by itself.

**The goal.** Its criteria say what is true once ALL is done, as the person sees it, one box each, __GOAL__ at most. Go around every side of it before you write them: what people do and see, errors and empty states, what exists already and must keep working, data, rights and security, tests, the documents people read, how it reaches them. Leave out a side that does not apply. What you add to their words goes under `## Assumptions`.

**One piece or several?** With __BOXES__ criteria or fewer that a single change of a few files would carry, write no piece: you are done. Otherwise cut.

**The cut.** Write `.peer-task/piece-01.md`, `piece-02.md`, up to `piece-__MOST__.md`:

    # The result, as a person sees it, in 100 characters at most
    Kind: feature
    Depends on: 01, 03
    Serves: 1, 2

    ## Context
    what is there today, with `path:line` you have read, and what this piece brings

    ## Done when
    - [ ] one behaviour that can be verified

- **Small.** One result, __BOXES__ criteria at most. It can be merged alone and leaves the product working, even if nothing after it is ever done.
- **Linked.** Look at the pieces two by two before you keep them. Two that would change the same lines are one, or one depends on the other. What two of them would both write becomes a piece of its own, of kind `base`, that both depend on.
- **Once.** The same work never stands in two pieces, nor in what is already known below: that one stays out, and the goal says so under `## Out of scope`.
- **Complete.** `Serves` names the criteria of the goal, by their number from the top. Each criterion is served by at least one piece.
- **Ordered.** `Depends on` names only what it cannot start without, never in a circle; leave the line out when it waits for none. The riskiest unknown comes early: it may change all the rest.
- This text is all that the session of a piece will know, with the titles of the others.

A program reads the pieces, joins those that say the same thing, orders them, and refuses what breaks these rules. The person then reads the whole and accepts it once.
