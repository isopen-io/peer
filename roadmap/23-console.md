# 23 — The console: one page for one instance or a fleet, a space to administer and a space to ask

## Goal

`peer dashboard` shows one machine. A person who has three wants one page: which machine does what, which one needs
them, and a place to ask for work without choosing a terminal. Two spaces, on one instance or on several:

- **the administrator's space** links instances together and reports their state upwards;
- **the user's space** talks to the fleet: a person asks, answers, accepts, and follows their requests wherever they run.

## Words

| Word | Means |
|---|---|
| instance | a machine that runs Peer. Its name is `fleet.name` when it has a `fleet`, its host name otherwise (lower case, `a-z0-9.-`) |
| hub | the instance whose page a person has open. Any instance can be one |
| link | the right of a hub to read and instruct another instance, with a key of its own. It has a direction: the hub *follows*, the instance is *followed* |
| session | one conversation with one instance about one piece of work: a request (`r1`) of that instance, with who opened it and through which hub |
| person | an entry of `remote.people`, paired with `peer remote pair` |

The `fleet` of `peer.yaml` stays what it is: machines that share repositories through git. A link adds sight and speech
between two of them. A machine of `fleet.machines` that no link reaches is shown as "not linked".

## Design

### 1. The browser speaks to one server

The page asks its own instance and nothing else (`connect-src 'self'` stays). The hub's server asks the instances it
follows, signs each request, and checks each answer. No instance listens outside `127.0.0.1`: the path between two
machines is a tunnel that their owner brings (`ssh -L`, a private network name in `dashboard.hosts`), as for a phone.

### 2. A link

- On the instance to follow: `peer link invite <hub> [--may read,talk,control,approve]` (default `read`). It needs a fixed
  `dashboard.port`. It prints, once, an invitation that holds the instance's name, its addresses and a secret of 32
  random bytes. Unused after 15 minutes, it is forgotten.
- On the hub: the administrator's space, "Follow an instance", or `peer link add '<invitation>' [--at <address>]`.
  The hub keeps the secret in `~/.peer/console/links.json` (0600) and says hello. The instance keeps it in the same
  file of its own. The secret never travels again.
- Every request is signed: `authorization: PeerLink <hub>`, `x-peer-at` (ms), `x-peer-nonce`, `x-peer-person`, and
  `x-peer-sign` = HMAC-SHA256 of `["peer link v1", method, path with its query, at, nonce, person, sha256 of the body]`
  as JSON. The instance refuses a clock more than 90 s away (and says its own time), a nonce already seen, an unknown
  or removed link, and a right the link has not.
- Every answer is proven: `x-peer-proof` = HMAC of `["peer link answer v1", nonce, status, sha256 of the body]`. The hub
  shows nothing of an answer without its proof: another program holds that address.
- What a link may ask, each with its right: the state and the check-up (`read`); the sessions: open, answer, read,
  accept, give up (`talk`); pause, resume, retry (`control`); approve a finished film or track (`approve`). Never: the
  links, the people, a setting, a command, a native approval, a merge. Any change also needs `dashboard.write` there.
- `peer link` lists both directions; `peer link remove <name>` ends one at once, on either side. The hub tells the
  instance when it can.
- One hop: a hub shows the instances it follows, not the ones they follow.
- The hub asks the instances only while a page looks, each on its own, with a time limit; one that fails is asked less
  often (5, 10, 30, 60 s) and never holds up the others or the hub's own state.

### 3. Who may do what

| Who | Proves it with | May |
|---|---|---|
| the owner, on the machine | the address that holds the key, as today | everything the page offers, where `dashboard.write` is on |
| the owner's key, through a tunnel | as today | read; a change asks for the code of a paired person who has the right |
| a person, through a tunnel | an address of their own (`peer dashboard invite <person>`, a key kept as a hash), then one code: a session of 12 hours, in memory | what `remote.people.<name>.may` says: `read`, `talk`, `control`, `approve`, and the new `admin` |
| a hub | its link | what the link says, for the person the hub names |

A person's session reads and talks. It asks for a fresh code, which serves once, to: accept a proposal, approve, pause,
resume, retry, and change anything in the administrator's space. Wrong codes are counted as today. Unpairing a
person, or removing them from `peer.yaml`, ends their sessions at the next request.

The instance records who asked: the `opened` event of a session gains `by: { person, hub }`, and each later message its
`person`. They are labels the hub gives; the right is the link's.

### 4. What the server answers (JSON, the page's contract)

```
GET  /me                         { instance: { name, version, os }, as: "owner" | <person>, from: "here" | "tunnel",
                                   may: [..], write, code, links: <count> }
POST /signin                     authorization: Person <name>.<key>, { code } → { session, until }
GET  /fleet.json                 { at, instances: [ summary ] }
GET  /instances/<name>/state.json     what /state.json gives today, for that instance
GET  /instances/<name>/doctor.json    { at, lines: [{ ok, text }] }
GET  /sessions.json              { at, sessions: [ session ], missing: [ <instance> ] }
POST /sessions                   { project, text, kind?, part?, instance? } → { instance, why, session }
GET  /instances/<name>/requests/<project>/<id>?after=&wait=     the conversation, as the API gives it, with `by`
POST /instances/<name>/requests/<project>/<id>/messages | accept | cancel | approve
POST /instances/<name>/pause | resume
POST /instances/<name>/retry/<project>/<number>
GET  /links.json                 { name, port, addresses: [..], out: [ link ], in: [ link ] }
POST /links                      { invitation, at? }            follow an instance
POST /links/in                   { name, may: [..] } → { invitation, expires }     shown once
DELETE /links/out/<name> | /links/in/<name>
GET  /people.json                [{ name, may: [..], paired, console, media: [..] }]     no number, no secret
```

```
summary  { name, self, link: null | { state, seen, ms, error, may: [..] }, os, version, role,
           machine: { tier, memory, sandbox }, loop: "working" | "idle" | "paused" | "off", paused,
           now: [{ project, name, title, stage, stages, stageSince }], held: [{ text, remedy, since }],
           waiting, stopped, sessions: { yours, thinking, accepted }, projects: [{ name, repo, enabled }] }
link.state   "ok" | "late" | "unreachable" | "refused" | "not-peer" | "clock" | "none" (in `fleet`, not linked)
session  { instance, project, id, kind, status, title, by, at, turn: "yours" | "peer" | "work" | "over",
           task: null | { stage, stages, url, stopped }, ahead: <count before it>, count }
```

The old addresses (`/state.json`, `/requests/…`, `/pause`, `/resume`) keep answering for this instance.

### 5. Where a new session goes

`POST /sessions` without `instance` lets the fleet choose, by a rule without input or output (`placeFor`): among the
instances that answer, may be talked to, and have the project enabled; a loop that runs before one that is paused or
off; one that nothing holds back before one that waits; then the fewest sessions and tasks waiting; then this instance;
then the name. The answer says where it went and why. No instance: a refusal that names what is missing.

### 6. The page

One page, no framework, no build, nothing loaded from elsewhere, the strict policy of today (no inline script or style,
no HTML built from text). A shell with four places:

- **Fleet**: one card for each instance (state, current task and its stage, what holds it back, what waits, the health
  of its link), a line that sums it up ("3 instances, 1 needs you"), filters. Alone, an instance opens on itself.
- **Instance**: what the dashboard shows today, redrawn: now, what holds Peer back, waiting for you, projects, lately,
  and the check-up. Pause, resume and retry where allowed.
- **Sessions**: every session of the fleet by whose turn it is; a conversation with its proposal, "Accept revision N",
  an answer box, then the stages and the pull request; a composer with the project, the instance ("let the fleet
  choose" first) and the kind.
- **Administration**: the instances this one follows; who follows this one; inviting and removing; the people and
  their rights (read); this instance's name, version, addresses and whether the page may change anything.

It works at 360 px and at 1920 px, light and dark, with a keyboard alone, and for a screen reader. A refresh never
moves what a person is reading or typing. `peer dashboard --demo` serves an invented fleet from memory, where every
state can be seen and nothing is read or written.

## Not in this lot

Changing a setting, running a command, updating Peer or approving a native build from the page; hiding one person's
sessions from another (whoever may read sees them all, "mine" is a filter); notices sent by the hub; pictures in a
session opened from the page; a hub of hubs.

## Proof

- Rules without input or output: signing and checking a request and an answer, the rights of each kind of caller,
  `placeFor`, the summary of an instance, whose turn a session is.
- Two real servers on this machine, each with its own home: an invitation, a hello, a state read through the link, a
  session opened, answered and accepted from the hub; then each refusal: wrong signature, old clock, nonce seen twice,
  right missing, link removed, `dashboard.write` off, an answer without proof.
- A person: an address of their own, one code for a session, a fresh code to accept, the same code refused twice,
  unpairing ends the session.
- The page: the demo opened in a browser at 390 and 1440 px, light and dark, each place looked at; what it computes
  (groups, ages, filters) tested without a browser.

## Done when

From one page, a person sees three instances, sends a request without naming a machine, reads where it went and why,
answers its questions, accepts its proposal with a code, and follows it to its pull request; and an administrator
adds and removes an instance without opening `peer.yaml`.
