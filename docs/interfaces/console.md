# The console: one instance or a fleet

`peer dashboard` serves one page for one machine, or for all the ones it [follows](../settings/peer-yaml.md#dashboard). The page asks this machine and nothing else; this machine asks the others. This page says which addresses answer, who may do what, and where a new session goes. What each answer holds is written once, in `src/interfaces/console/console-shapes.mjs`.

A **session** is one [request](../work/requests.md) of one instance, with who opened it and through which hub. A **hub** is the instance whose page is open.

## Who may do what

There are two kinds of people:

- **Who uses Peer to create** has `talk` alone. They see their own sessions and documents, and the documents that are open to everyone. They see no machine, no fleet, no repository's progress and no administration: the page says *Peer* where it would name a machine, and the addresses of all that refuse them.
- **Who runs the platform** has `read`, and as much of `control`, `talk` and `admin` as the owner gives. They see everything on the instance and its fleet, sessions and private documents included.

**Each person has their `may`, and Peer refuses one without it.** For somebody who only creates, write `may: [talk]`.

| Who | Sees | Changes |
|---|---|---|
| the owner, on the machine | everything | everything below |
| the owner's key, through a tunnel | everything | the same, each change with the code of a paired person who has the right; what somebody else opened, tried again or sent back included, with the code of a person who has `admin`. No invitation: that is made on the machine |
| a person with `talk` | which repositories can be asked about, their own sessions, their own [documents](../work/documents.md), those of their sessions and those that are open to everyone | opens and answers their own sessions, writes and sends documents, without a code; accepts or gives them up with a fresh code |
| … with `read` | the fleet, each instance, everybody's sessions and documents | nothing |
| … with `read` and `talk` | | changes any document of this instance, without a code |
| … with `control` | | pauses, resumes, retries, says something to the [mind](../engine/mind.md#you-and-the-mind) of a work or answers its question, has it forget a fact, each with a fresh code |
| … with `machine` | [Sonde](sonde.md) of each machine that shows itself; its page also takes `read` | with `control` too, the parts that `dashboard.change` names on that machine, each with a fresh code; the answer to "Keep it?" takes no other |
| … with `terminal` | | opens terminals, each with a fresh code. A terminal belongs to who opened it and to the way they came in |
| … with `admin` | links, people, the journal, everybody's documents | follows an instance, removes a link, each with a fresh code. Invites no hub: only the owner does, on the machine |
| a hub, through its link | what its link says, for the repositories it names | the same; the hub has asked for the code. Pause and resume: only through a link for every repository |

- Every change needs `dashboard.write` on the instance that changes. The page of a hub also changes nothing, anywhere, while the hub's own `dashboard.write` is off.
- `read` shows somebody else's session; only who opened it, or the owner, goes on with it. A session belongs to the name of the person **and** to where they opened it: `by.hub` is the name of the hub, and `null` for the page of the instance itself. So no hub is taken for the people of the instance, whatever its name, and `peer link name` takes nobody's sessions away. Those opened before that was so hold the instance's name of that day: they are known while it keeps it.
- On a hub, the key of the machine opened only what went through this hub with it: the sessions of the followed instance's own page or terminal are somebody else's.
- Who sees only their own sessions gets one answer for somebody else's and for one that does not exist.
- A pause stops the whole machine. A hub lifts only a pause set through its own link; the page of the instance, or its terminal, lifts any.
- **What the mind of a work decided** is there for who may see that work. Who has `talk` alone reads it for their own sessions: what it chose and why, what a rule refused. Which model answered, what it cost and the names of other Peers are taken out; that a step was given away is said, and not to whom. To answer its question takes `control`, as it may change what is made.
- Its memory, the models and the neighbours take `read`. Whether a key is there and what was spent are for who sees the whole instance: a link for some repositories shows which model plays each role for these, and nothing of the rest. **The page never shows a key and has no field to type one**: it says the command.
- Accepting a proposal that has Peer merge without one of its safeguards ([your orders](../work/specialist.md#your-orders)) takes `control`, as a change to a task under way does.
- A large request with [the effort "sama"](../efforts/sama.md) shows its pieces in order, what each waits for, and what is still missing of its goal. "Stop for now" stops it with what it has under way, "Go on" takes it up again, and "Give up what is left" gives up the pieces that nobody has begun.
- A code serves once: it is asked last, when everything else is known to be right.
- A session opened in a terminal or by [the API](../work/requests.md#from-another-program) belongs to the owner.
- Nothing is approved here: neither native code, nor a film, nor a merge.

## Addresses

On the hub, for the owner and for people:

```
GET  /me                    who you are, what you may do, whether a change asks for a code
GET  /fleet.json            this instance and each one it follows, in one summary each
GET  /sessions.json         the sessions you may see, newest first; "missing": the instances that did not answer
GET  /repos.json            the repositories that can be asked about, and the name each instance gives them
POST /sessions              {"repo":"acme/shop","text":"…","kind":"film","part":"…","instance":"tower","effort":"high"}; "given":["f3","d1"], documents of this instance, opens it here
GET  /journal.json          each change made through the page or a link: who, what, when, never the words
```

`kind`, `part`, `instance` and `effort` may be left out; [`effort`](../efforts/README.md) is one of the five, and an instance that is too old to know it does not follow it. The answer says where it went, under which project, and why; without `read`, only where, or that no instance can take it.

One instance, this one or a followed one:

```
GET  /instances/<name>/state.json                          what the page of that machine shows
GET  /instances/<name>/doctor.json                         its check-up, without what asks the model, the network or GitHub
GET  /instances/<name>/requests/<project>                  its sessions for that project
POST /instances/<name>/requests/<project>                  {"text":"…"}
GET  /instances/<name>/requests/<project>/<id>             the conversation; ?after=<count>&wait=30 waits for what comes next
POST /instances/<name>/requests/<project>/<id>/messages    {"text":"…"}
POST /instances/<name>/requests/<project>/<id>/accept      {"revision":1}
POST /instances/<name>/requests/<project>/<id>/cancel      {}
POST /instances/<name>/pause | resume                      {"why":"…"} | {}
GET  /instances/<name>/graphs/<project>                    its open issues, and what holds what
GET  /instances/<name>/standing/<project>                  where it stands, phase by phase, and the next steps proposed
GET  /instances/<name>/graphs/<project>/<number>           one task on the graph of its steps
POST /instances/<name>/retry/<project>/<number>            {}
POST /instances/<name>/hold/<project>/<number>             {"words":"…"}
POST /instances/<name>/back/<project>/<number>             {"to":"plan","words":"…"}
GET  /instances/<name>/mind/<project>/<number>             what its mind decided, in order, and the words said to it and by it: the last 100
POST /instances/<name>/tell/<project>/<number>             {"words":"…"}: read before its next decision, or the answer to its question
GET  /instances/<name>/memory/<project>                    the facts that one work leaves to the next
POST /instances/<name>/forget/<project>/<n>                {}: that fact is gone for good
GET  /instances/<name>/models.json                         which model plays each role, for which project, where it is; its key, there or missing; what was spent
GET  /instances/<name>/team.json                           the neighbours, free or not, and what was given, taken and asked
```

Its machine, through [Sonde](sonde.md), and a terminal on it:

```
GET  /instances/<name>/machine/state           the whole machine, part by part
GET  /instances/<name>/machine?key=memory      one object of the map
POST /instances/<name>/machine/plan            {"verb":"set","setting":"…","value":"…"}: what it would do; writes nothing
POST /instances/<name>/machine/change          the same, done
POST /instances/<name>/terminal                {"columns":90,"rows":20,"at":"~","admin":false}
GET  /instances/<name>/terminal/<id>           ?after=<count>&wait=30, what it has shown since
POST /instances/<name>/terminal/<id>           {"text":"…"}, {"columns":…,"rows":…}
POST /instances/<name>/terminal/<id>/end       {}
```

The [documents](../work/documents.md) of this instance: private to their owner and to who runs the platform, until they are opened to everyone, to be read. No link carries them.

```
GET  /papers.json                               "papers", written here; "files", sent; "made", by the sessions; the removed ones included
POST /papers/<project>                          {"kind":"document","title":"…"}, or "text"; kind: document, slides or sheet
GET  /papers/<project>/<id>?revision=<n>        one of them, or a version it had
POST /papers/<project>/<id>                     {"revision":3,"text":"…"}, or "settings" and "body", or "book"
GET  /papers/<project>/<id>/versions
GET  /papers/<project>/<id>/file?as=docx        the file, made now, in base64; as=csv&sheet=2 for one sheet
POST /papers/<project>/<id>/back                {"to":2,"revision":3}
POST /papers/<project>/<id>/remove | recover    {}
POST /papers/<project>/<id>/share | unshare     {}: everyone here reads it, or it is private again; the same for a file

POST /files/<project>                           the bytes of a file, content-type: application/octet-stream; x-peer-name: its name, percent-encoded
GET  /files/<project>/<id>                      one that was sent (f3), or that a session made (r12.1)
GET  /files/<project>/<id>/words                what a model reads in it
GET  /files/<project>/<id>/file                 the file, in base64
POST /files/<project>/<id>/remove | recover     {}; for one that was sent

POST /asks/<project>                            {"of":"d1","words":"shorter"}: a change in words, which the model writes when it is free
GET  /asks/<project>/<id>                       "state": waits, ready, done, failed or over; "text", or "made", the document that came of it
POST /asks/<project>/<id>/keep                  {"revision":3}: the text becomes the next version
POST /asks/<project>/<id>/close                 {}: nobody waits for it any more
```

`revision` is the version the text was written from. When somebody saved meanwhile, the answer is 412 and nothing is written; `"apart":true` keeps the version before among the others, whoever wrote it.

A wait lasts 30 seconds at most and ends when the page leaves; one caller holds four at the same time, a link counting as one whoever it names, and an instance holds sixty-four in all. The addresses of before the console (`/requests/…`) count in the same places. When the link's four are taken, the hub looks every two seconds instead.

What a hub asks of a followed instance is the same under `/own/…`, with `/own/summary.json`, `/own/sessions.json` and `/own/repos.json`. `?mine=1` keeps to the sessions of the person the hub names. Through a link without `read`, the summary holds what placing a session needs (its loop in one word, its repositories, how much waits) and neither the work, nor the reason of a pause, nor what holds the machine back.

## What leaves through a link

What the page shows, for the repositories the link names, and nothing of the others: that the machine is busy with something else is said, not with what. Each line is read as for [a phone](remote.md): what looks like a secret and any folder of the machine are held back. A proposal with a held part cannot be accepted through the link: accept it on its machine.

## When an instance does not answer

It keeps its name, with the state of its link: `late`, `unreachable`, `refused`, `unknown` (the link was removed, or another program answers there), `clock`, or `none` (in `fleet`, not linked). The others are shown without waiting for it, and it is asked less and less often: after 5, 10, 30, then 60 seconds. A request sent to one that answers too late is not sent again: look at its sessions first.

One session that cannot be read, because its file was damaged for instance, is left out alone: its machine says which one, once, on its screen.

## Where a new session goes

Without `instance`, the fleet chooses. A repository is known by its name on GitHub, whatever each machine calls it. Only an instance that can take it counts: it answers, you may talk to it, it has the repository enabled, it takes tasks (no `fleet`, or the role `writer`), its `dashboard.write` is on, and it can make this kind (a film or music needs its generator installed there). Among those, in this order:

1. a loop that runs, before one that is paused or off;
2. one that nothing holds back;
3. the one with the least waiting: sessions Peer has to answer or to make, and what waits for a person;
4. this instance;
5. the first by name.

If none can take it, nothing is opened, and the answer says what each one lacks to who may `read`.
