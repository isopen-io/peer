# People at the console

The address that `peer dashboard` prints holds the key of the machine: it is the owner's. Everybody else gets an address of their own, signs in with one code of an authenticator app, and does what `peer.yaml` lets them do.

> Tested with a clock and codes that belong to the tests, and once through a real ssh tunnel with codes computed by a program apart. No real authenticator app has gone through it yet.

## Invite a person

1. Give the page a port, and describe the person. A phone number is needed only for [SMS or WhatsApp](remote.md):

   ```bash
   peer config set dashboard.port 8012
   peer config set dashboard.write true          # to ask, answer and accept from the page
   peer config set remote.people.ana '{ may: [talk] }'         # creates with Peer: sees what is theirs, or open to everyone
   peer config set remote.people.zoe '{ may: [read, talk] }'   # runs the platform: sees everything
   ```
2. In a terminal of the machine, with ana beside you: `peer dashboard invite ana`. If she is not paired yet, it shows a secret to put in her authenticator app, and asks for the six digits the app then shows.
3. It prints her address, once for this machine and once for each name of `dashboard.hosts`. Give it to her only, and clear the screen.

Peer keeps the SHA-256 of the key that is in this address, never the key. A lost address cannot be shown again: invite her again, and the old one is worth nothing any more.

## Rights

| `may` holds | Gives |
|---|---|
| `talk` | ask, read and answer their own requests; write and send their own documents, and read those open to everyone |
| `read` | see the instances, and everybody's requests and documents: it is for who runs the platform; with `talk`, change those documents |
| `control` | pause, resume, retry, stop a task, send it back to a step or say a word to its [mind](../engine/mind.md#you-and-the-mind); merge, refuse or answer a pull request that Peer keeps itself; with `read`, a message may also change or stop work under way |
| `admin` | start a project and link it to an account; the links (read, end, follow an instance; [only the owner invites](links.md#make-one)), the people and the journal. By SMS or WhatsApp it gives nothing |

`may` is required: Peer guesses nothing here, and refuses a person without it. Somebody who only creates with Peer has `[talk]`: they see no machine and nothing of others. `approve` belongs to the [phone](remote.md), and gives nothing here. A change in `peer.yaml` counts at the next request.

## Sign in

The page opens with a code, which gives a session of 12 hours. The session lives in the memory of the server and in that tab, and is good only under the name the page was opened at.

- **No code** to read, to ask or to answer: 20 questions and answers an hour for each person.
- **A fresh code each time** to accept a proposal, give a request up, pause, resume, retry, send a task back or tell its mind something, and change anything in the Administration place. On the machine itself too.

A code serves once, here and by phone: for a second change, wait for the next one.

## What ends a session

Signing out, 12 hours, a restart of Peer (or of `peer dashboard`), `peer dashboard forget ana`, a new `peer dashboard invite ana`, `peer remote unpair ana`, pairing her again, or taking her out of `peer.yaml`.

- `peer dashboard forget ana` removes her address. She stays paired: `peer remote unpair ana` ends that too.
- Five wrong codes in a quarter of an hour close her console for a quarter of an hour, sessions included. Twenty in a day remove her address, and the machine's screen says so. Only somebody who holds her address or her session can cause it. The owner and the others go on.

## The machine's key through a tunnel

The owner's own address, opened through a tunnel, reads; each change takes the code of a paired person, and only what `remote.people.<name>.may` gives **that person** is done. Whoever tries codes there already holds the machine's key, so the wrong ones are counted for the tunnel, on disk: a restart forgives nothing.

- Each wrong code is noted in the journal. Five in a quarter of an hour close this way for a quarter of an hour, and the machine's screen says so.
- Twenty in a day close it until you run `peer dashboard` on the machine. It says how many there were, and opens it again. If they were not yours, somebody holds the key: delete `~/.peer/api-token`, and Peer writes another.
- A session that a person, a hub or a followed instance opened goes on, that way, only with the code of a person who has `admin`, whatever the address: the key alone does not say that its owner is there.
- The page opened on the machine, and everybody's own address, go on.

## With a phone

A person paired by `peer dashboard invite` has no number: SMS and WhatsApp stay closed to them. `peer remote pair ana` pairs the phone with a new secret, which replaces the one in the app; her address stays good, with the codes of the new one.

## What it is worth

- The page sends nothing before the server has proved that it knows the key, the session or the machine's key. For a name it does not know, the server answers a proof that is worth nothing, so nobody learns who has an address.
- Whoever holds both the address and the authenticator is that person. The address alone opens nothing.
- `~/.peer/console/people.json` and `~/.peer/remote/state.json` are readable by you alone. The second holds the secrets of the authenticators.
