# Links between instances

A link lets one instance of Peer, the **hub**, read another one and ask it for work, from the hub's own page. It has a direction: the hub *follows*, the instance is *followed*. Any instance can be a hub, and two of them may follow each other with two links.

Peer opens nothing to the network for it. Each page listens on `127.0.0.1` only; the path between two machines is a tunnel you bring, as for a [phone](../settings/peer-yaml.md#dashboard).

> Tested between servers on one machine, and once through a real ssh tunnel between two network stacks of one Linux. No link has gone between two machines apart yet.

## Make one

On the instance to follow, here `tower`:

```bash
peer config set dashboard.port 8012          # its page needs a port of its own, and Peer must run
peer link invite laptop --may read,talk --projects me/shop
```

It prints what will leave the machine, then an invitation: one line that starts with `peer-link:`. It holds a secret, serves once, and is forgotten after 15 minutes. Carry it as you would a password.

On the hub, `laptop`:

```bash
ssh -N -L 9012:127.0.0.1:8012 tower          # your tunnel, kept open
peer link add --as tower --at http://127.0.0.1:9012
```

It asks for the invitation. It reads it from the terminal or from its input, never from its arguments, which stay in your shell's history. Both sides then show the same short fingerprint of the link's key: `peer link` shows it again.

`--at` is the address *as the hub reaches it*: `http://127.0.0.1:<port>`, the end of a tunnel, or `https://<name>`, a name of `dashboard.hosts` on the instance. Without it, the hub tries the `https://` names that the invitation holds, those of `dashboard.hosts`. An invitation never holds a `127.0.0.1` address, and the hub never calls one that it reads there, however it is written, nor a name that leads to the hub itself: on the hub, any program may hold that port. When the instance has no name, `peer link invite` prints the tunnel and the `peer link add --at …` to use. The hub refuses its own ports and names. `--as` is the name the instance has on this hub.

**Only the owner invites, on the machine itself**: `peer link invite`, or the page opened there with the machine's key. A link outlives whoever made it, so neither a person, nor that key through a tunnel, nor a link gives one. A person with the right `admin` reads the links, ends one, and follows an instance by the names of its invitation; when that fails, they are told that it failed, and the reason is said to the owner only. Only the owner, on the machine, gives another address.

A hub cannot have the name of the instance it follows: its people would pass for the ones there.

### Two Peers of one person, on one machine

`peer link here <folder>` links this Peer to another one of yours, by its folder: `peer link here ~/.peer-b`. There is no invitation and no tunnel, since whoever can write in both folders is that person. Both folders must belong to you, be real folders and not links, and be writable by nobody else; the other Peer needs a port of its own. `--may` is `read,work` by default, `--projects` every repository. It makes one direction: this one follows the other.

## What it may do

| `--may` | Gives |
|---|---|
| `read` (the default) | the state and the check-up |
| `talk` | the sessions: open, read, answer, accept, give up |
| `control` | pause, resume, retry, stop a task, send it back to a step or say a word to its [mind](../engine/mind.md#you-and-the-mind); with `machine`, change what `dashboard.change` opens |
| `work` | its Peer offers [work](../work/team.md) to this one, asks it questions, and fetches what it delivers |
| `machine` | [Sonde](sonde.md): the whole machine, its processes and the names of its files included |
| `terminal` | a terminal on it, as the user who runs Peer there |

`machine` and `terminal` reach past the repositories: they take `--projects all`, and stay closed until the instance itself sets `dashboard.machine` and `dashboard.terminal`.

`--projects` names the repositories it may see and talk about; none by default. `--projects all` gives every repository, the ones you add later too, and the link is shown as such. `talk` and `control` also need `dashboard.write: true` on the instance. A link makes 60 changes an hour at most; the count is kept in memory, and a restart of the instance empties it.

`work` opens one address, `/own/team`, where the two Peers talk in A2A; a person who uses the page of the hub gains nothing by it. It does not need `dashboard.write`: whether work is taken is a setting of its own, `team.take`, which is `never` until you change it. It has its own count, 1200 messages an hour.

**Never through a link**: the links, the people, a setting, a command, an approval of any kind, a merge. A hub shows the instances it follows, not the ones they follow.

To change what a link may do, end it and invite the hub again.

## See and end

```bash
peer link                    # both directions; each followed instance is asked at that moment
peer link remove tower       # on either side, at once
peer link name attic         # what this instance is called
```

| `peer link` says | Means |
|---|---|
| `answers` | it answered, and proved that it holds the key |
| `late` | no answer in 10 seconds |
| `unreachable` | nothing listens at that address: Peer is stopped there, or your tunnel is closed |
| `unknown` | something answers without knowing this link: it was removed over there, or it is another program. The two cannot be told apart |
| `clock` | the clocks of the two machines are more than 90 seconds apart |
| `refused` | the link holds, and does not give this |

The hub tells the instance when it ends a link, if it can be reached. Otherwise the instance keeps a link that nobody can use any more, until you remove it there.

The name of an instance is chosen once, from `fleet.name` or the host name at that moment, and kept. Changing it changes nothing for those who already follow it.

## What leaves this machine

To the hub, then to whoever reads its page: the names of projects, issue numbers and titles, the step under way, what holds Peer back, your pause reasons, the first line of why a task stopped, the addresses of pull requests, the lines of the check-up; with `talk`, what was asked, the questions and the proposals in full, for the projects you named.

With `work`, to the Peer of the hub and not to its page: the answers to its questions about the projects you named, and, for the work it gave, the news, the questions and the commits. The card that it reads says which system this is, its memory, its models and how many works wait.

With `machine`, also what Sonde shows: its devices, settings and services and its processes, its connections and the names of its files, never what a file holds. With `terminal`, whatever that terminal shows.

Never sent otherwise: code, a diff, a log, a folder of this machine. A line that looks like it holds a secret is hidden. That search knows usual shapes; it is not a proof.

Nothing leaves while no page of the hub looks.

## How it holds

- **Every request is signed** with the link's key: its address, its words, the moment and a number that serves once. The key itself never travels. A change made once cannot be made again by sending the same bytes, not even after a restart. What the link does not give, or a change too many, writes nothing on the disk.
- **Every answer is proven.** The hub shows nothing of an answer without its proof, follows no redirect and reads 2 MB at most, 9 MB where commits travel. It sends words only to an address that proved itself in the last 10 seconds: when Peer stops, another program may take its port.
- **A link that is removed hears nothing more**, not even the answer to a question it had asked before.
- **An invitation used twice ends the link.** One of the two was not your hub, and Peer cannot tell which. It says so on the instance's screen: invite the hub again. The very same hello, sent again by somebody who kept it, ends nothing.
- **The person named by a hub is a label.** The right is the link's: give a hub only what you give to whoever uses it.
- A signature does not hide anything. On `127.0.0.1` and inside `ssh` nobody else reads the traffic; choose a tunnel that encrypts.
- The local ports of followed instances are closed to everything in the sandbox, on macOS, and on Linux from 6.7 on. `peer doctor` says when they are not.

`~/.peer/console/links.json` holds the keys of both directions, readable by you alone. The secret of an invitation leaves it once used, or at the first look after its 15 minutes. Each link made, used to change something, or ended is noted in `~/.peer/console/journal.jsonl`, without the words.
