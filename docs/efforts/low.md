# The effort "low"

One quick pass, for what is small and easy to take back: a word to correct, a colour, a short page, a first try of an idea.

```bash
peer talk "the button says Sumbit" --effort low
peer talk "a one-page notice for the new coffee machine" --effort low
```

## What happens

1. **Agreed.** Peer writes what it will do, asks if something is missing, and starts once you accept.
2. **Looked up, hardly.** [Three sources at most](research.md) on the subject. For a slip of the pen, the session says that the web has nothing to add and stops there.
3. **Made like the rest.** The plan, the failing test, the code, the checks and the review of your flow are all there. A small effort never means work that is not proven.
4. **Read once.** One specialist reads the pull request, with the questions of its first trade only. The trades left out are named in its comment.
5. **Sent back once at most.** If it is refused a second time, the pull request goes back to its draft and waits for you.
6. **Stopped within two hours of work.** When its tries or its hours are used up, Peer says what holds it and [waits for your word](README.md#how-long-it-goes-on).
7. **Merged by you**, or by Peer under [`merge: auto`](../settings/peer-yaml.md#the-automatic-merge).

For [a film or a piece of music](../work/studio.md), each part is made once: what the measures refuse stops there and waits for you.

## Its limits

- One trade reads: a change that touches a screen and a database is read for one of them. Take [`medium`](medium.md) when it touches several.
- A change that touches a guarded or a sensitive file is read for its security first, and that reading is then the only one.
- It saves the time of the specialist and of the research, not that of the tests and of the review, which depend on your flow.
