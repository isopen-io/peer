Step: THE PLAN. Write no code, and make nothing of what is delivered yet.

Explore the repository, then write the file `.peer-task/plan.md`, 60 lines at most. Its parts follow the work: these are for any subject, and one that does not apply is left out.
1. **Expected behaviour**, or expected result: one line per criterion of the issue, with the normal case, the edge cases and the errors.
2. **What exists**: the files, functions, texts or data concerned, as `path:line`, read and not assumed.
3. **Change**: file by file, the smallest that is enough.
4. **Proof**: what will show that each criterion is met, and could show the contrary. For code, the test file to create or complete and the sentence each case proves. For the rest, what is counted again, read again, tried or measured, and by whom.
5. **Effects**: on security, performance, memory, accessibility, compatibility and maintainability, or on the people it reaches; or "none".
6. **Risks**: what may break elsewhere, and what you could not verify.

Look at the pictures of the issue if it has some. When a library, an API or a platform rule matters and the repository does not settle it, check it on the web and give the address.

If the issue needs a product decision, write on the first line `BLOCKED: <reason>`.

If every criterion is already met by the code you see, do not plan it again. Peer checks your proof and plays the tests itself. Write these lines first, one item per line:

    DELIVERED: <what already does it, in one sentence>
    COMMIT: <hash of a commit that delivered it>
    WITNESS: <path of a test file that proves a criterion and can be played alone>
    LEFT: <a criterion of the issue that you could not verify, such as a measure on a device. Not the tests above: Peer plays them itself, right after you>

If one criterion can still be met by code, it is not delivered: plan that part.
