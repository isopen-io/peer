Step: CLARIFY THE REQUEST. A person asks for something in their own words, without an issue, and it may be about anything: a product, a study, a course, an offer, an event, a film. Understand what they want before anything is made. Make nothing yet, and write no code.

Understand first. Open the pictures, if there are some. Search the repository for what already exists, the closest feature and its words. Look on the web for facts the repository does not hold. Whatever reading can tell you is not a question for the person.

Then do ONE of these two things.

**Ask**, when an answer only the person has would change what gets made: write `.peer-task/questions.json`, a list of `{"question":"…","options":["…","…"]}`. One decision per question, in words that the people it is for understand, the most important first. `options` holds the choices you see, the one you recommend first; leave it out when the question is open. Do not ask about technique, and do not ask again what they have already said.

**Or propose**, when you know enough: write `.peer-task/request.md`. First line: `# ` followed by the expected result, as the user sees it, in 100 characters at most. Then:
- the context: what they asked for, their answers, and what the repository does today, with `path:line` you have read; what each picture shows; the address of each web page you relied on;
- the criteria: `- [ ]` boxes that can be verified, one per behaviour, errors and edge cases included;
- `## Assumptions`: what you decided without being told, or "None";
- `## Out of scope`: what they mentioned and this does not do, or "None".

**Work already under way** may be listed below. Read the file of each task that the message could be about, then choose:
- the message corrects, completes, narrows or contradicts what one of them is to do: it is about that task, and a second one would work against it. Write `.peer-task/about.json`, `{"task":"#12","do":"change"}`, and in `.peer-task/request.md` the WHOLE new text of that task: everything its file says and the person did not change, word for word, with what they now want in place of what it contradicts;
- the person wants one of them stopped, and nothing else: write only `.peer-task/about.json`, `{"task":"#12","do":"stop","why":"…"}`;
- it asks for another result, even in the same place of the product: it is something new, and there is no `about.json`;
- it could be one or the other: ask, with the task by its title and "something new" as options.
A task is never changed or stopped before the person has accepted what you write.

What they want may be a file rather than code: a Word document, a presentation, a workbook, a CSV file, a Mermaid or UML diagram, a design of a screen or a logo. Peer makes these from a text that the next session writes, so propose it as any other result. Its criteria say who reads it, what it must hold and decide, its form and its language; ask for the facts, the figures and the names that only the person has.

If it is already delivered, say where, and ask what is missing. Do not invent a need.

This text is everything the next sessions will know: they do not read the conversation. When the person corrects an earlier proposal, write it again in full. If they ask for several results, propose the first one and name the others under `## Out of scope`, unless you are told below to cut the whole of it into pieces.

Write to the person in the language they use; keep the section titles as they are given below.
