# The documentation of Peer

Start with the [README](../README.md): it installs Peer and has it do a first piece of work. `peer help` says every command. These pages say the rest, one folder for each question.

| Folder | What it answers |
|---|---|
| [`work/`](work/) | **What do I ask for, and what happens then?** |
| [`efforts/`](efforts/) | **How far should Peer go?** |
| [`settings/`](settings/) | **How do I set it?** |
| [`interfaces/`](interfaces/) | **From where do I follow it?** |
| [`engine/`](engine/) | **How does it work inside?** |

## work

- [Projects, with or without an account](work/projects.md): start from nothing, work on this machine alone, link it to GitHub or to any git server.
- [Requests](work/requests.md): work without an issue, by chat or from your programs.
- [Following a project](work/hub.md): its phases, from the idea to its life in production, and the next steps.
- [The steps of a work](work/steps.md): what the model chooses, what Peer keeps.
- [Peers that work together](work/team.md): work given to another Peer, on this machine or elsewhere, and agents of somebody else.
- [The specialist of a pull request](work/specialist.md): who reads it, what you may order.
- [Documents](work/documents.md): texts, slides, workbooks, and what you give Peer to start from.
- [Pictures, pages, films and sounds](work/pictures.md): which model reads each kind, what Peer gives back, and what a session does not support.
- [The tools that Peer makes for itself](work/tools.md): written when one is missing, proven, documented, and used again.
- [Understand a program without its source](work/observe.md): read at rest, captures, and what it does while it works.
- [The studio](work/studio.md): films and music.

## efforts

- [The efforts side by side](efforts/README.md), and where to choose one.
- [`low`](efforts/low.md): one quick pass.
- [`medium`](efforts/medium.md): the whole process once, the default.
- [`high`](efforts/high.md): each trade reads on its own.
- [`max`](efforts/max.md): each step starts from what is done best today, and it goes on until it is solved.
- [`sama`](efforts/sama.md): a whole goal, in pieces, without you.
- [The research on the web](efforts/research.md): what is looked up before the work, and what leaves your machine.

## settings

- [peer.yaml](settings/peer-yaml.md): this machine, its models, its agents, its flow.
- [Models that are elsewhere](settings/clouds.md): the providers, the keys, what leaves, and what it costs.
- [.peer/project.yaml](settings/project.md): one product, committed with it.

## interfaces

- [The console](interfaces/console.md): one instance or a fleet. [Its page](interfaces/console-page.md), [its people](interfaces/console-people.md).
- [Links between instances](interfaces/links.md).
- [From a phone](interfaces/remote.md): WhatsApp or SMS.
- [Sonde in Peer](interfaces/sonde.md): the machine itself.

## engine

- [Interfaces and backend](engine/architecture.md): the parts, and what may call what.
- [Any work is a graph](engine/graph.md): steps, counted loops, what is proved about them.
- [The mind](engine/mind.md): a model that decides what comes next, and the laws that it cannot go around.
- [The bench](engine/bench.md): what is better on your own project.
- [Linux and Windows](engine/linux-and-windows.md): what differs.
- [The platform Peer is becoming](engine/platform.md): models and generators.

`images/` holds the pictures of these pages, and `images/make.mjs` takes them again.

A page lives in the folder whose question it answers, and is named here. `test/docs.test.mjs` refuses a page that this list forgets, a page beside the folders, and a link that leads nowhere.
