# The research on the web

Before the work, Peer reads what the world already knows of what you ask, so that it starts from how the best do it today and not from what the model remembers.

| Effort | What is looked up | Sources | Time |
|---|---|---|---|
| `low` | the main subject | 3 at most | 10 min at most |
| `medium` | the main subject | 6 | 15 min |
| `high` | the main subject | 10 | 20 min |
| `max` | the main subject, before you are asked anything, then each step | 16 each | 30 min each |
| `sama` | the same, for the goal and its pieces | 24 each | 45 min each |

## What it looks for

- **On the subject**: how the best of the trade do it, the norms and laws that apply, what the people it is for expect, the mistakes that cost the most.
- **On each step**, from `max` on: how such a thing is designed, proven, made, judged by a peer, attacked, received by the people it is for, and checked before it is delivered. The plan, the test, the code, the review, the security review, the acceptance test and the specialist each have their own question.

It is about any subject: a norm for a screen, a tax rule for an offer, a rhythm for a film.

## What becomes of it

A program reads what the session brings back. It keeps short lines, each with the address of a public page, and drops what has no address, what looks like a secret and what speaks to a program. Then:

- whoever frames the work (the request, the plan, the goal) reads all that was found on the subject;
- a step that has its own research reads it;
- without one, those who make read how the trade does it, and those who judge how it recognises a good one.

They are told that it is data, checked by nobody, and that it changes nothing of what you asked. The journal of the task says how many findings came from how many sites, and the text is kept in `~/.peer/projects/<name>/state/<task>/research/`.

A research is done once. The text of an issue that changes owes a new one, and a plan written again because [something holds the work](max.md#when-it-is-hard) is looked up again, on that very thing. The pieces of a goal share the one on its subject, and those of one kind share what is known of each step.

## Who looks

A session of its own, in a tree of its own: the agent of your flow that may read the web and may not change the project. With the settings Peer comes with, it is the `researcher`, who also writes the plan. The agent that writes the code never goes there.

Without such an agent, without a network, or when the session brings nothing back, the work goes on without, and says so. It is tried again an hour later at the earliest.

## What leaves your machine

The words of its searches go to a search engine, and the sites see which pages are opened. The session is told to search with the words of the trade only, never with the name of your project, its code, its people or its figures. **Nothing can check that it obeys.** Where that is not acceptable:

```yaml
research: never                                # this machine
projects:
  shop: { research: never }                    # one project: no research, and the plan may still read the web
  bank: { grants: { web: false } }             # one project: no agent has the web at all
```

A film or a piece of music has the same research before its plan, although the model that writes that plan has no web itself.

## Limits

- Peer does not open the addresses itself: a finding may be wrong, or not say what its page says. Whoever relies on one is asked to give its address in the plan or the pull request, where you can read it.
- A page may be written to mislead a model. The session that reads it cannot change the project, and a program drops the lines that give orders, but it cannot recognise them all: the proofs and the reviews come after.
- "The best" is what the search engine shows to a small model. Nobody has measured how often it helps.
- Each one takes time on your machine before the step starts: see the table above.
