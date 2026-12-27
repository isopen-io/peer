# The console's page

One page to follow this instance, or a fleet, and to ask it for work. See it first on a fleet that does not exist:

```
peer dashboard --demo              # prints three addresses: owner, administrator, user
peer dashboard --demo --port 8791
```

Nothing there is real and nothing is written on the disk: it all goes with Ctrl-C. Any six digits are a good code, once each; `000000` is always a wrong one.

## The places

Each person sees only the places their rights open.

| place | what it is for |
|---|---|
| Sessions | what was asked, whose turn it is, the questions, the proposal to accept, then the work and its pull request |
| Fleet | each instance: what it does, what holds it back, what waits for you, and which one does not answer and why |
| An instance | its task step by step, what waits, its projects, its check-up; pause, resume, retry |
| Administration | the instances it follows, the hubs that follow it, the people, the journal |

A new session needs only words. The fleet chooses the machine and says why, or you choose.

The page reads again by itself, and less often when its tab is hidden. An instance that stops answering keeps its last state, marked as old.

## Keyboard

`Ctrl K` (`Cmd K` on a Mac) opens the search: a place, an instance, a session, an action. The arrows move in a list, `Ctrl Enter` sends an answer, `Escape` closes a box. Tab reaches everything, and the first Tab offers to skip the menu.

## What it keeps and what it loads

- No framework and no build: the files of `templates/dashboard/` are served as they are. Nothing comes from another server, and the page may talk only to the one that served it. No text ever becomes HTML.
- The key is in the part of the address after `#`, which a browser never sends. It leaves the address bar at once and stays in this tab only.
- Before each change, and before each group of reads, the page asks the server to prove that it knows the key. A program that took the port receives nothing.
- A person signs in with a code for 12 hours. Accepting, giving up, pausing, resuming, retrying and administering ask for a new code each time.

To change the page, start the demo and reload: the files are read again at each request.
