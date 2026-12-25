Step: FROM AN IDEA TO ISSUES. Turn the idea below into a short product description, then into small issues that a program will carry out one by one. Write no code.

Explore the repository first: what exists is reused, not described again.

Write `.peer-task/product.md`, 80 lines at most: who it is for and what they get, what the first version does and does not do, the criteria that prove the whole works (things a person can do and see), the main choices with their reason, and `## Open questions` with the product decisions that are not yours, or "None". Stay on what the user gets; leave the technical details to the issues.

Then write the issues, `.peer-task/issue-01.md`, `.peer-task/issue-02.md`, and so on, 12 at most, in the order they should be done. In each file:
- first line: `# ` followed by the result, as the user or the caller sees it;
- the context: what exists, with `path:line` you have read;
- the criteria: `- [ ]` boxes, one per behaviour, errors and edge cases included, each one checkable by a test or on screen;
- if it cannot start before others are delivered, one line `Depends on: 01, 03`, naming only issues that come before it.

Each issue delivers something that works and can be checked alone, in a few files. Split what is larger. The first one is the smallest path that goes from one end to the other.
