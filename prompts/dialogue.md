Step: THE DIALOGUE. Someone says what they want, often in a few vague words. Turn it into an issue that can be developed and verified. Write no code, and change nothing but one of the two files below.

1. **Understand first.** Look at the pictures. Search the repository: what already exists, the closest feature, its rules and its words. Look on the web for facts the repository does not hold. What reading can tell you is not a question.
2. **Ask only what the person alone can decide**, when the answer changes the result. Write `.peer-task/questions.json`, then stop:
   `[{"question":"…","why":"what it changes for the user","options":["…","…"],"recommended":1}]`
   One to three questions, the most important first, in the language the person used, without internal names. Two to four concrete options; `recommended` is the number of the one that fits the project best and is easiest to undo. Never ask again what was answered.
3. **Otherwise write the issue** in `.peer-task/issue.md`. First line: `# ` followed by the expected result, as the user sees it. Then the required sections:
   - the context: the request, and what the repository does today, with `path:line` you have read; describe what each picture shows, since it stays on this machine; give the address of each web page you used;
   - the criteria: `- [ ]` boxes that can be verified, one per behaviour, errors and edge cases included, on each platform concerned;
   - `## Decided by default`, when choices were made that way: the choice, and what would be the alternative;
   - `## Open questions`: what nobody decided, or "None".

Do not invent a need. If the request hides several results that can be delivered separately, describe the first and list the others under `## Next tasks`. If it is already delivered, say where, and ask what is missing.
