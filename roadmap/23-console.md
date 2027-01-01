# 23 — The console: one page for one instance or a fleet, a space to administer and a space to ask

## Goal

`peer dashboard` shows one machine. A person who has three wants one page: which machine does what, which one needs
them, and a place to ask for work without choosing a terminal. Two spaces, on one instance or on several:

- **the administrator's space** links instances together and reports their state upwards;
- **the user's space** talks to the fleet: a person asks, answers, accepts, and follows their requests wherever they run.

## Words

| Word | Means |
|---|---|
| instance | a machine that runs Peer. Its name is chosen once (`fleet.name`, or the host name at that moment, lower case, `a-z0-9.-`) and kept in `~/.peer/console/self.json`: it no longer follows the host name. `peer link name <name>` changes it |
| hub | the instance whose page a person has open. Any instance can be one |
| link | the right of a hub to read and instruct another instance, with a key of its own. It has a direction: the hub *follows*, the instance is *followed* |
| session | one conversation with one instance about one piece of work: a request (`r1`) of that instance, with who opened it and through which hub. A person holds as many as they like, on one instance or on several |
| person | an entry of `remote.people`, paired by `peer remote pair` or by `peer dashboard invite` |
| owner | whoever holds the machine's own key (`~/.peer/api-token`) |

The `fleet` of `peer.yaml` stays what it is: machines that share repositories through git. A link adds sight and speech
between two of them. A machine of `fleet.machines` that no link reaches is shown as "not linked".

## Three lots, in this order

| Lot | Gives | Lives in |
|---|---|---|
| 23a links | invitation, key, signed requests and proven answers, `peer link`, the Fleet, Instance and Administration places with the owner's key | `src/interfaces/links/links.mjs`, `src/interfaces/links/link-rules.mjs` |
| 23b sessions | sessions of every instance in one list, a request sent without naming a machine, `placeFor` | `src/interfaces/console/console.mjs`, `src/interfaces/console/console-rules.mjs` |
| 23c people | an address of one's own, a session of 12 hours, a code for each change that starts or stops work, the right `admin` | `src/interfaces/console/people.mjs` |

`src/interfaces/console/dashboard.mjs` stays the server: it serves the files, finds who is calling, and hands the request over. The page is
`templates/dashboard/`; `src/interfaces/console/console-demo.mjs` is its invented fleet; `src/interfaces/console/console-shapes.mjs` says what every answer holds,
and both the real server and the demo are tested against it.

## Design

### 1. The browser speaks to one server

The page asks its own instance and nothing else (`connect-src 'self'` stays). The hub's server asks the instances it
follows, signs each request, and checks each answer. No instance listens outside `127.0.0.1`: the path between two
machines is a tunnel that their owner brings (`ssh -L`, a private network name in `dashboard.hosts`), as for a phone.

### 2. A link

**Making one.**

- On the instance to follow: `peer link invite <hub> [--may read,talk,control] [--projects <repo>,<repo> | all]`.
  Default: `read`, and no project. It needs a fixed `dashboard.port`, and refuses a hub that already follows, or one
  named like this instance. It prints, once, an invitation (`peer-link:` and one line) that holds the instance's name,
  its `https://` addresses and a secret of 32 random bytes, and the list of what will leave the machine through this
  link. Unused after 15 minutes, it is forgotten, and its secret leaves the disk.
- **Only the owner invites, on the machine**: this command, or the page opened there. A person with `admin`, the
  owner's key through a tunnel and a link are refused, with the words that say where it is done. A link is a standing
  right that needs no code afterwards, so it is never made with one code from far away.
- An invitation never holds an address of the machine itself (`127.0.0.1`). Where the instance has no name in
  `dashboard.hosts`, the command prints the `peer link add --at http://127.0.0.1:<port>` to use at the other end of a
  tunnel.
- On the hub: the administrator's space, "Follow an instance", or `peer link add [--as <name>] [--at <address>]`, which
  reads the invitation from the terminal or from its input, never from its arguments. It refuses a name that is this
  instance's or already followed.
- The hello: the invitation's secret serves one hello. Each side gives 32 random bytes there; the link's key is
  HMAC-SHA256(secret, `"peer link key v1"` + both), and the invitation is forgotten on both sides. Both show a short
  fingerprint of the key. A second hello with an invitation already used is refused and said on the instance's screen;
  inside its 15 minutes it also removes the link the first one made, since one of the two was not the hub.
- `peer link name` refuses the name of a hub that follows or is invited: a hub is never taken for the instance.

**Where it is kept.** `~/.peer/console/links.json` (0600), both directions. It is changed the way `remote/state.json`
is: under a lock, read again, written beside and renamed; it is read at each request and never kept in memory, so
that a link removed in a terminal is not written back by the page's server. `seen`, `ms` and `error` live in memory.

**The address of a followed instance** is an `https://<name>` of the invitation, or what the owner gives on the machine
with `--at` (`http://127.0.0.1:<port>`, the end of a tunnel); never one of this instance's own ports or its engine's.
For anyone but the owner on the machine, only the invitation's `https://` addresses are tried, and one refusal text is
given whatever happened at the other end: an invitation is unsigned text, and must not choose what the hub calls. The
same hello, with the same random bytes, goes to every address tried. The hub
follows no redirect, reads 2 MB at most, and waits 10 s at most (35 s for a wait asked by a page). Local ports of
followed instances are closed to the sandbox like `dashboard.port`; `peer doctor` says where the system cannot.

**Every request is signed.** `authorization: PeerLink <hub>`, `x-peer-at` (ms), `x-peer-nonce` (16 random bytes),
`x-peer-person`, and `x-peer-sign` = HMAC-SHA256, with the link's key, of
`["peer link v1", method, the request target as received, at, nonce, person, sha256 of the raw body]` as JSON.

The instance reads the whole request before it looks the name up, then checks in this order: the link, the signature,
the clock (90 s), the right and the hourly count, the nonce: what is refused writes nothing. Only an answer to a
good signature carries a proof, refusals included; before that, a bare 401, which the hub shows as `unknown`: a removed
link and a program that is not Peer cannot be told apart, and nothing on that port gets an HMAC for a nonce it chose.
Nonces of changes are kept in `~/.peer/console/nonces.jsonl` for three minutes; if that file cannot be read, changes
through links wait three minutes. The hub signs with its own clock and never corrects it from an answer. The link is
read again before an answer leaves, and while one is waited for: a link removed meanwhile hears the bare 401.

**Every answer is proven.** `x-peer-proof` = HMAC of `["peer link answer v1", nonce, status, sha256 of the body]`. The hub
shows nothing of an answer without its proof. It sends words (a request, a message) only to an address that proved
itself, by a signed `GET /own/hello`, in the last 10 seconds.

**What a link may ask**, each with its right, and only for its projects: the state and the check-up (`read`); the
sessions: open, answer, read, accept, give up (`talk`); retry (`control`). Pause and resume stop the whole machine: they
go only through a link for every repository (`--projects all`, with `control`), and a hub lifts only a pause set
through its own link. Without `read`, a link learns where a session can go (counts, and the loop in one word) and
nothing of what the machine does. Any change also needs `dashboard.write` on the instance. Never through a link: the links, the people, a setting, a command, an approval of
any kind, a merge. A link makes 60 changes an hour at most.

**What leaves through a link** is what `docs/interfaces/remote.md` lists, plus questions and proposals in full. Every line goes
through `outgoing()`; a folder of the machine is never sent. The check-up sent is the lines that ask nothing of the
model, the network or GitHub, at most once a minute; the full one stays on the machine.

**Ending one.** `peer link` lists both directions, each followed instance in one line, asked at that moment.
`peer link remove <name>` ends one at once, on either side; the hub tells the instance when it can.

One hop: a hub shows the instances it follows, not the ones they follow. The hub asks them only while a page looks,
each on its own; one that fails is asked less often (5, 10, 30, 60 s) and never holds up the others or the hub's own
state. Nothing is reported while no page looks: notices stay each machine's own.

### 3. Who may do what

| Who | Proves it with | May |
|---|---|---|
| the owner, on the machine | the address that holds the key, as today | everything the page offers, where `dashboard.write` is on |
| the owner's key, through a tunnel | as today | read; a change asks for the code of a paired person who has the right, as today |
| a person, through a tunnel or on the machine | an address of their own, then one code: a session of 12 hours | what `remote.people.<name>.may` says |
| a hub | its link | what the link says, for its projects |

The rights of a person:

| Right | Gives |
|---|---|
| `talk` | the user's space: ask, read and answer **their own** sessions, see which repositories can be asked about |
| `read` | the Fleet and Instance places, and everybody's sessions |
| `control` | pause, resume, retry |
| `admin` | the Administration place: links (read, follow an instance, remove), people (read), the journal. Never an invitation. By SMS or WhatsApp it gives nothing |

**A person's address.** `peer dashboard invite <person>` prints it once; the key in it is kept as a SHA-256 in
`~/.peer/console/people.json`. Where the person is not paired yet, the same command pairs them in the terminal: it
shows the authenticator secret, asks for the code the app shows, and keeps them as paired, without a number, through
the remote control's own way of writing its state. `peer dashboard forget <person>` removes the address.

**The server proves itself first.** Before it sends a key, a session or a code, the page asks `/who`, as today: for the
owner, the HMAC with the key; for a person, the HMAC of `[at, n]` with the SHA-256 of their key, which is what the
server keeps; for a session, with the SHA-256 of its secret. It asks again after any request that failed and before
each change. Without the proof nothing is sent, and the page forgets what it held.

**A session of the page** is `<id>.<32 random bytes>`, sent in `authorization: Session …`, never a cookie, kept in
`sessionStorage`, good only under the host name it was given at, 12 hours, in the server's memory: a restart ends them
all. `DELETE /signin` ends one. Unpairing a person, or removing them from `peer.yaml`, ends theirs at the next request.

**Codes.** A session reads, opens and answers. A fresh code, which serves once, is asked to: accept a proposal, give a
session up, pause, resume, retry, and change anything in the administrator's space. A code is checked against the
person of the address or session only, wherever the request comes from. Wrong codes are counted for each person: five
close that person's console for 15 minutes; twenty in a day remove their address, and the machine's screen says so.
A person opens or answers 20 times an hour. A code is asked last, once everything else is known to be right.

**The owner's key through a tunnel** reads. Each change takes the code of a paired person who has the right; what
somebody else opened goes on only with the code of a person who has `admin`. Wrong codes there are counted for the
tunnel, on disk: five close it for 15 minutes, twenty in a day until the owner runs `peer dashboard` on the machine.

**The journal.** Each change through the page or a link is noted in `~/.peer/console/journal.jsonl`: when, who, which
hub, what, never the words. The Administration place shows it.

**Who asked.** The `opened` event of a request gains `by: { owner: true, hub }` or `{ person, hub }`, and each later
message its `person`. `hub` is the name of the hub, and `null` at the instance's own page: no name given to a hub, or
to the instance later, makes a session somebody else's. Through a link they are labels the hub gives; the right is the
link's.

### 4. What the server answers (JSON, the page's contract)

`src/interfaces/console/console-shapes.mjs` is the reference; this is its summary. `<name>` is an instance, this one included.

```
GET    /me                  { instance: { name, version, os }, as: { owner: true } | { person }, from: "here" | "tunnel",
                              may: [..], write, code: <whether a change asks for a code>, links: <count> }
GET    /who?at=&n=[&as=<person> | &session=<id>]        { proof }
POST   /signin              authorization: Person <name>.<key>, { code } → { session, until }
DELETE /signin
GET    /fleet.json          { at, instances: [ summary ] }
GET    /sessions.json       { at, sessions: [ session ], missing: [ <instance> ] }
POST   /sessions            { repo, text, kind?, part?, instance? } → { instance, project, why, session }
GET    /repos.json          { repos: [{ repo, instances: [{ name, project, parts: [..], kinds: [..] }] }] }
GET    /instances/<name>/state.json       what /state.json gives today, for that instance
GET    /instances/<name>/doctor.json      { at, lines: [{ ok, text }] }
GET    /instances/<name>/requests/<project>/<id>?after=&wait=       the conversation, with `by`
POST   /instances/<name>/requests/<project>/<id>/messages | accept | cancel
POST   /instances/<name>/pause | resume
POST   /instances/<name>/retry/<project>/<number>
GET    /links.json          { name, port, addresses: [..], out: [ link ], in: [ link ] }
POST   /links               { invitation, as?, at? }                 follow an instance
POST   /links/in            { name, may: [..], projects: [..] | "all" } → { invitation, expires }     the owner on the machine; shown once
DELETE /links/out/<name> | /links/in/<name>
GET    /people.json         { people: [{ name, may: [..], paired, console, media: [..] }] }     no number, no secret
GET    /journal.json        { lines: [{ at, who, hub, what, instance }] }
```

```
summary  { name, self, at, link: null | { state, seen, ms, error, may: [..] }, os, version, role, write,
           may: [..]   what this caller can do there,
           machine: { tier, memory, sandbox }, loop: "working" | "idle" | "paused" | "off", paused,
           now: [{ project, name, title, stage, stages, stageSince }], held: [{ text, remedy, since }],
           waiting: <count>, stopped: <count>, sessions: { yours, thinking, accepted },
           projects: [{ name, repo, enabled, parts: [..] }] }
link.state   "ok" | "late" | "unreachable" | "refused" | "unknown" | "clock" | "none" (in `fleet`, not linked)
link     { name, may: [..], projects: [..], since, seen, state, address, fingerprint, expires }
session  { instance, project, repo, id, kind, status, title, by, at, turn: "yours" | "peer" | "work" | "over",
           task: null | { stage, stages, url, stopped }, issue, production: null | { step, stopped },
           ahead: <accepted sessions of that instance, opened earlier, not started>, count }
```

What a followed instance answers to its hub is the same thing under `/own/…` (`/own/hello`, `/own/summary.json`,
`/own/state.json`, `/own/sessions.json`, `/own/doctor.json`, `/own/requests/…`, `/own/pause`, `/own/resume`,
`/own/retry/…`): the hub's `/instances/<name>/…` answers from itself or passes the request on. A wait through a hub
ends when the page leaves, lasts 30 s, and one caller holds four at most: a link is one caller, whatever people it
names, and an instance holds sixty-four in all.

The old addresses (`/state.json`, `/requests/…`, `/pause`, `/resume`) keep answering for this instance, with the
owner's key, as today.

### 5. Where a new session goes

A project is named by its repository: each machine has its own names for them, and "shop" on one may be another
repository on the next. `POST /sessions` without `instance` lets the fleet choose, by a rule without input or output
(`placeFor`). It keeps only the instances that answer, may be talked to for this repository, take tasks (no `fleet`, or
the role `writer`), have `dashboard.write` on, have the repository enabled and can make this kind. Among them: a loop
that runs before one that is paused or off; one that nothing holds back before one that waits; then the fewest
sessions and tasks waiting; then this instance; then the name. The answer says where it went, under which name, and
why. No instance: a refusal that names what is missing for each. Who may not read is told only where it went, or that
no instance can take it.

### 6. The page

One page, no framework, no build, nothing loaded from elsewhere, the strict policy of today (no inline script or style,
no HTML built from text). A shell with four places, each shown only to who may see it:

- **Sessions** (the user's space): every session by whose turn it is; a conversation with its proposal, "Accept
  revision N", an answer box, then the stages and the pull request; a composer with the repository, the instance ("let
  the fleet choose" first) and the kind; after sending, where it went and why.
- **Fleet**: one card for each instance (state, current task and its stage, what holds it back, what waits, the health
  of its link), a line that sums it up ("3 instances, 1 needs you"), filters. Alone, an instance opens on itself.
- **Instance**: what the dashboard shows today, redrawn: now, what holds Peer back, waiting for you, projects, lately,
  and the check-up. Pause, resume and retry where allowed.
- **Administration**: the instances this one follows, with the state of each link; who follows this one; inviting and
  removing; the people and their rights (read); the journal; this instance's name, version, addresses and whether the
  page may change anything.

It works at 360 px and at 1920 px, light and dark, with a keyboard alone, and for a screen reader. A refresh never
moves what a person is reading or typing. `peer dashboard --demo` serves an invented fleet from memory, where every
state can be seen and nothing is read or written.

## What this changes in what was decided

- 07, point 4 said "a fleet dashboard is a local page per machine". It becomes: each machine keeps its own page, and
  one of them can show the others, through links their owner made.
- 14 refused a relay: "one more server to run and trust". A hub is not one: it is one of the owner's own instances,
  one hop, no third party, nothing new to run.
- `docs/settings/peer-yaml.md` said machines share "git and GitHub, nothing else". It becomes: and, where their owner linked
  them, what `peer link invite` lists.
- "A one-time code for each change" becomes: a code for each change that starts, stops or gives up work; a session of
  12 hours for reading and messages. A person who answers ten questions in a row would otherwise type ten codes, and
  would stop using it.
- The page still never approves media or a finished film, and a link never does.
- New, each with its default, its check in `src/config.mjs`, its line in `docs/` and in `peer help`: the right `admin`;
  `peer link` (`invite`, `add`, `remove`, `name`); `peer dashboard invite | forget | --demo`.

## Not in this lot

Changing a setting, running a command, updating Peer or approving anything from the page or through a link; notices
sent by the hub; pictures in a session opened from the page; a hub of hubs; a page that listens outside this machine.

## Proof

- Rules without input or output: signing and checking a request and an answer, the order of the checks, the rights of
  each kind of caller, `placeFor`, the summary of an instance, whose turn a session is.
- Two real servers on this machine, each with its own home (`PEER_HOME`): an invitation, a hello, a state read through
  the link, a session opened, answered and accepted from the hub; then each refusal: wrong signature, old clock, nonce
  seen twice (and after a restart), right missing, project not named, link removed, `dashboard.write` off, an answer
  without proof, a redirect, an invitation used twice.
- A person: an address of their own, the proof before the key, one code for a session, a fresh code to accept, the same
  code refused twice, another person's code refused, five wrong codes, unpairing ends the session.
- Every answer of the real server and of the demo fits `src/interfaces/console/console-shapes.mjs`.
- The page: the demo opened in a browser at 390 and 1440 px, light and dark, each place looked at; what it computes
  (groups, ages, filters) tested without a browser.

## Reviewed

Once assembled, the console was tried on three real servers linked on one machine, then read by an independent
reviewer who looked for ways in: sixteen defects, fifteen shown by a script. Each is closed with a test that failed
before. What changed in this plan because of it: who invites, no address of the machine in an invitation, pause and
resume through a link, `by.hub`, the order of the checks, the tunnel's wrong codes, what is told without `read`.

A second independent review then read the corrections themselves and found five more things. Three were worth a
correction on their own: a code of somebody who may only `talk` still went on with anybody's session through a tunnel, at
the old addresses and through a hub; a `kind` that was a list made an instance unreadable for its hubs; waits at the old
addresses were not counted. The two others: a hub could be made to call its own loopback address by an invitation that
spelled it otherwise, and small differences in what a refusal writes or tells. Each is closed with a test that failed before.

Known and left: through a hub, a code is still spent before the other instance refuses to lift a pause the hub did not
set, or to retry a task it does not know. A tunnel that shows itself as `localhost` and adds no header, as `ssh -L`
does, counts as the machine. The changes a link makes in an hour are counted in memory: a restart of the instance empties
the count. A request that a link may make and that the instance then refuses, such as giving up a session that does not
exist, is counted and noted like a change.

## Done when

From one page, a person sees three instances, sends a request without naming a machine, reads where it went and why,
answers its questions, accepts its proposal with a code, and follows it to its pull request; and an administrator
adds and removes an instance without opening `peer.yaml`.

## Tried for real

On 27 December 2026, on one Linux, as two machines: two network stacks, each with its own loopback, host name and
Peer home, joined by one cable, with a real `sshd` on one and `ssh -N -L` from the other. Nothing of the instance
could be reached from the hub but through the tunnel. `peer link invite` on one and `peer link add --at` on the other
made the link, with the same fingerprint on both sides; without `--at` the hub refused the invitation, which names no
`https://` address. From the hub's page in a browser: the fleet, the instance and its check-up; a pause refused while
the link named one repository, then made and lifted once it had them all; a pause set on the instance itself, which
the hub could not lift; the tunnel closed ("does not answer", "last seen"), then open again; a request sent by the
owner, then by an invited person on a page the size of a phone, signed in with codes from a program that shares
nothing with Peer (RFC 6238 written apart). The journal of the instance named each of them, and the hub.

It found two things the page said wrong, corrected since: a session shown as "Peer reads and thinks" on an instance
whose loop is off, and "Nothing known yet" on an instance that was seen seconds before.

## Not proven

Two machines apart, with a network between them that loses and delays, and two clocks: the tunnel that was tried ran
between two network stacks of one kernel. A real authenticator app on a real phone. Safari, Firefox, a screen reader.
A request followed to its pull request through a link, which needs a model on the instance.
