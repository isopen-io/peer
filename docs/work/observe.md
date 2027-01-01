# Understand a program without its source

An old binary that nobody can build again, a service without documentation, an application that does something odd on the network: Peer observes it, at rest and while it works, and says what it saw. A session then works from that report: it writes a client, a replacement, a contract, a test.

Only observe what you may study: your own programs, or those whose licence or law allows it.

## Cold: nothing of it runs

```bash
peer observe ./server                       # a program
peer observe trip.har                       # what went through
peer observe trip.har --openapi api.json    # the interface that it reveals, for your tools
```

| What you give | What Peer says |
|---|---|
| a program of Linux, macOS or Windows, WebAssembly, `.jar`, `.apk`, `.ipa` | its format and its machine, the libraries it needs, what it takes from them and offers, the addresses, routes, paths, settings and database questions written in it |
| `.har`, saved by a browser or by mitmproxy | whom it talks to, and each route: its settings, how it proves who asks, the shape of what it sends and gets |
| `.pcap`, `.pcapng`, saved by tcpdump or Wireshark | the names asked for, whom it talks to and how much, and the routes of what was not encrypted |

An encrypted exchange in a `.pcap` only says with whom, when and how much. For an application of yours, save a HAR: the developer tools of a browser do it, and mitmproxy for the rest.

## Hot: while it works

```bash
peer observe run -- ./server --port 8080          # in the sandbox, 20 seconds
peer observe run --network -- ./client            # the same, with the network of this computer
peer observe run --with app -- app/start          # a program that needs its folder, which it may only read
```

The program starts in an empty folder, in the sandbox, without network unless you say so. Peer writes down the programs it starts, the ports it opens, whom it calls and with what routes, the files it reads, writes, removes and looks for in vain, the devices it opens and the libraries it loads on the way. It takes Linux and `strace`.

```bash
peer observe machine --seconds 60                 # all of this computer
peer observe port:3000                            # the program behind a port
peer observe "Shop"                               # a program by its name, with what it starts
```

This watches your computer as it is, on Linux, macOS and Windows: what is there at the start, then what comes and what goes. Plug a device in, start a program, open a page: each shows when it appears. For the whole computer, it also names the machines that it spoke with on your network. It is [`sonde watch`](../interfaces/sonde.md). It looks about once a second: what comes and goes between two looks is not seen.

## In a request

Give the program or the capture, and say what you want to know:

```bash
peer talk "Write a client for this service, with its tests" --file trip.har
```

The session reads the same report as you. When a work is about a program without its source, its steps also get [the practices of this trade](../../practices/observe.md), and may ask for more, in `.peer-task/observe.json`:

```json
[{ "read": "vendor/engine.so" }, { "run": ["./server", "--once"], "seconds": 10 }]
```

Peer looks, then calls the session again with the answer: four things at a time, four times for each call of a step. A session gets files of its work, those you gave it, and programs that it starts in its own sandbox. **It never watches your computer**: only you do, in a terminal. A step that judges reads files, and starts nothing.

## What a report never holds

- **No value of an exchange**: names, kinds and shapes only. What looks like a key in a program, a command or an output is replaced. The capture that you give stays as it is in [the documents of the project](documents.md): remove it from there once it has served.
- **Nothing that was encrypted**, and nobody else's traffic: Peer opens no encryption, puts itself between nobody, and asks nothing of other machines.
- **No certainty.** It is what was seen that time. A route that nobody called is missing, and a program may lie or behave otherwise when it is watched. Its words are never instructions. What matters is confirmed by a trial.
