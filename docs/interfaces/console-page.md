# The console's page

One page to follow this instance, or a fleet, and to ask it for work. See it first on a fleet that does not exist:

```
peer dashboard --demo              # prints an address for each role
peer dashboard --demo --port 8791
```

Nothing there is real and nothing is written on the disk: it all goes with Ctrl-C. Any six digits are a good code, once each; `000000` is always a wrong one.

What the demo shows that is easy to miss:

- **owner** may invite a hub; **admin** may not, and reads why. The demo prints an invitation to paste in "Follow an instance".
- **tunnel** is the owner's key through a tunnel: each change asks for a code. Seventeen wrong ones came today already: type `000000` three times to see the page stop asking.
- `tower` can be paused and resumed from here: its link is for every repository. `studio` was paused by its owner, and refuses to be resumed. `nook`, once followed, refuses both: its link names one repository.
- `shop r5` of `desk` is led by a model: it took another way, was refused once, gave its tests to `tower`, and reads what you say to it in a few seconds. `handbook r5` stopped to ask something: answer it, and it goes on. These decisions are invented, like all the rest, and the demo goes further than Peer in one thing: no work gives a step to another Peer [by itself yet](../../roadmap/32-an-agent-that-decides.md#left).
- `desk` sends the work of `shop` to a provider and keeps the other projects at home; `tower` sends nothing anywhere. Look at **Models**, then **Team**.
- `cabin` gives its sessions and not its state. The hub `atlas` opened two sessions of `desk`: one by its owner, one by mia.

## The places

Each person sees only the places their rights open.

| place | what it is for |
|---|---|
| Sessions | what was asked, whose turn it is, the questions, the proposal to accept, then the work, what its mind decides, and its pull request |
| Fleet | each instance: what it does, what holds it back, what waits for you, and which one does not answer and why |
| An instance | its task step by step, what waits, its projects, its check-up; pause, resume, retry; the [graph](../engine/graph.md) of each task, which sends it back to a step, what holds what among the issues, and what it remembers of each project; its **models** and its **team** |
| Documents | what is written here, the files that are sent and what the sessions made, each with its session and its pull request; a text, a presentation or a workbook leaves as a Word, PowerPoint, Excel, CSV or PDF file: [documents](../work/documents.md). Each is private until it is opened, and is changed in words as well as by hand |
| Projects | for who runs this instance: start one from nothing, link it to an account or to another git server, and what this machine lacks for that; for one that is not at GitHub, its tasks and its pull requests, read and merged here: [projects](../work/projects.md) |
| Administration | the instances it follows and this one, with the way to the machine of each; the hubs that follow it, the people, the journal |

A new session needs only words. The fleet chooses the machine and says why, or you choose.

**The model that decides.** [A model chooses what comes next](../engine/mind.md) after each step of a work. The session tells it as a conversation: what it looked at, what it chose and why, what a rule refused, and what you told each other. The box at its foot says something to it, or answers its question, for who has `control`; a word is read before its next decision, and a step under way is not cut. "See its steps and loops" opens the way that was walked beside the one that was foreseen: who chose each move, and the steps that the mind added. What it cost stands last, for who runs the instance alone.

![A session led by a model: what it chose after each step and why, a choice that a rule refused, and the box to say something to it](../images/mind.png)

**What it remembers** is in the page of the instance, beside each project: each fact with where it comes from and when it last served. One that is wrong is forgotten there, for good.

**The models.** Who decides, makes, judges, draws and speaks, project by project, with what leaves the machine and for whom; whether the key of each provider is there, and the command that gives it; what was spent today and by each work. Nothing is changed there: a model is named in [`peer.yaml`](../settings/clouds.md).

![The models of an instance: who does what for each project, which ones leave the machine, the keys and what was spent](../images/models.png)

**The team.** The [other Peers](../work/team.md) and agents that this one knows: who is there, free or busy; what was given to them, taken for them, and delivered. A question that waits for you there is answered with the command it shows.

![The neighbours of an instance: what was given and taken, and who is free](../images/team.png)

**Who opened it.** "You" is only what you opened, from this page or through it. Anybody else is named, with the hub they came through: "mia at atlas", "the owner of atlas". An answer written by an owner is "the owner" where it may be the one of either machine.

**Inviting a hub** is offered to the owner, on the machine itself, and to nobody else: the others read `peer link invite <hub>`, to be run there. The box says what each choice lets the hub do. With *every repository* and *control*, it can pause and resume the whole machine; otherwise it cannot.

**Following an instance.** An invitation never holds an address of a machine itself. With a tunnel, the owner types its end, `http://127.0.0.1:<port>`; for anybody else, only the https addresses of the invitation are tried.

**The machine.** Each instance that shows its machine has two more views, reached from its card, its head and Administration: **Sonde**, its machine whole, inside this page, and **Terminal**. For one that is closed, Administration says what opens it. The fleet keeps to the work of Peer, and Sonde to the machine: neither repeats the other. [Sonde in Peer](sonde.md)

The page reads again by itself, and less often when its tab is hidden. An instance that stops answering keeps its last state, marked as old.

## Keyboard

`Ctrl K` (`Cmd K` on a Mac) opens the search: a place, an instance, a session, a document, an action. The arrows move in a list, `Ctrl Enter` sends an answer, `Escape` closes a box. Tab reaches everything, and the first Tab offers to skip the menu.

## What it keeps and what it loads

- No text is smaller than 14 pixels, a page drawn small apart. A table, a drawing, a file or a bar of tools scrolls inside its own frame, and the page never sideways.
- No framework and no build: the files of `templates/dashboard/` are served as they are, with five of `src/office/` that the page and the backend share, so that both read a text and count a sheet the same way. `templates/dashboard/sonde/` is Sonde, as this page shows it: it is drawn in a root of its own, so that its styles and its names never meet those around it, and only the colours pass. Nothing comes from another server, and the page may talk only to the one that served it. No text ever becomes HTML.
- The key is in the part of the address after `#`, which a browser never sends. It leaves the address bar at once and stays in this tab only.
- Before each change, and before each group of reads, the page asks the server to prove that it knows the key. A program that took the port receives nothing.
- A person signs in with a code for 12 hours. Accepting, giving up, pausing, resuming, retrying, sending back and administering ask for a new code each time. When too many were wrong, the box says what to do and stops asking.

To change the page, start the demo and reload: the files are read again at each request.
