# The tools that Peer makes for itself

No list of means fits every work. When a session lacks one, it writes it: a reader for a format that nobody knows, a measure, a simulation, a converter, a probe. It runs it, reads what it says, corrects the whole of it until it is right, and goes on with its step.

- **Temporary**: it served this step. It stays on your computer, with its documentation, for the next session that has a similar need.
- **Lasting**: your request asks for it, or your project needs it to live. It is then code of your repository, with its tests and its judges, like any other.

## Before making a new one

Peer shows each session the tools already made for the project, those that serve its work first. The session goes down these steps, and a program holds it to them:

1. **One does the work**: it uses it.
2. **One does part of it**: it adds what is missing, in the same tool. The proof of the former version must still pass, since others rely on it.
3. **None can**: it writes a new one. When a tool already there does the same thing, it says why that one cannot serve, or Peer sends it back.

The model of the session finds them **by their meaning**: two tools may do one thing in other words, or in another language. Before the step, it is asked which ones serve the work, whole or in part; before a new tool is kept, which ones already do it. Its answer serves until the work or the tools change. When it gives none, Peer compares their words.

## What a tool is

A folder with its documentation, in the open form of [Agent Skills](https://agentskills.io/specification), which other agents read too:

    har-to-client/
      SKILL.md      what it does, when to use it, how, what it needs, what it does not do
      main.py
      try.py        its proof: an example whose answer is known

Peer keeps it only once it has played that proof itself: in the sandbox, without a network, in the folder of the tool alone. One that holds what looks like a secret is refused. Each version is kept.

```bash
peer tools                       # those of this project
peer tools har-to-client         # its documentation, and where its files are
peer tools share har-to-client   # open it to your other projects
peer tools remove har-to-client
```

A tool stays with its project until you share it: it may say something of a private project. A session that reads the web leaves none to the others.

## What Peer brings to it

A session runs its own programs in its sandbox. It asks Peer for the rest, in `.peer-task/run.json`:

| It lacks | Peer |
|---|---|
| a package of Python or Node | fetches it: built files only, published for two weeks at least. Python takes [uv](https://docs.astral.sh/uv) |
| a language or a program, such as `go@1.24`, `java@21`, `swift`, `flutter`, `ffmpeg` | fetches it with [mise](https://mise.jdx.dev), if you installed it, inside the sandbox |
| more time than a session has | runs it for two hours at most |
| your computer itself: a device, its network, an application | asks you |

How many times, for each call of a step: 4 with `low`, 8 with `medium`, 12 with `high`, 30 with `max` and `sama`. The same program with the same command is not run again after a failure.

## On your computer

A program in the sandbox cannot open a serial port, listen to your network or drive an application. A step that writes may then ask to leave it. The task stops, and `peer status` shows the command, the reason and the files:

```bash
peer run 42 --script 3f9a1c0b77de    # accept this run
peer run 42 --script no              # refuse: the work goes on without it
```

- **Read it first.** It runs with your rights, as if you had typed it.
- You accept one run of that very text with that very command. If either changes, or for another run, Peer asks again.
- No setting and no effort accepts in your place, `sama` included. A phone cannot either.
- It gets the folder of the tool, and nothing of the repository. What looks like a key in its output is hidden from the model.

`toolbox.computer: never` in [`peer.yaml`](../settings/peer-yaml.md#toolbox) closes that door for good.

## Any language, any kind of application

A project names the languages that it is built with, each with its version, and its sessions and its checks find them without anything installed in your system:

```yaml
# .peer/project.yaml
runtimes: [go@1.24, java@21]
```

What needs more than a language still needs its machine: an application for iPhone takes a Mac with Xcode, a board takes its cable. The checks that run [outside the sandbox](../settings/project.md#where-a-check-is-judged) and [other machines](../settings/project.md#the-same-checks-in-the-ci) cover these. A plan says what is missing under **Means missing**.
