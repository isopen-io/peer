# Requests: work without an issue

Issues remain Peer's main way in. A request is the other one: you say what you want in your own words, Peer reads the repository, asks what only you can say, then writes what it will do. Nothing is developed before you accept that text.

```bash
peer talk "let people export their cart"     # Peer asks, you answer, as many times as you like
peer talk                                    # your requests, and where each one stands
peer talk r1                                 # go on with one of them
peer go r1                                   # accept its proposal, outside the chat
peer drop r1                                 # give it up, before its work starts
```

## What happens

1. **Clarify.** A session that only reads the base branch asks at most three questions at a time, three times at most. What the repository can answer is not asked.
2. **Propose.** It writes the result, the context, the criteria, what it assumed and what it leaves out. The text passes the same rules as an issue (`issues.required_sections` of [project.yaml](../settings/project.md)).
3. **Accept.** `go` accepts the text you have read. If you answer something else, that proposal no longer counts and Peer writes another.
4. **Develop.** The accepted text takes the place of the issue: failing test, code, hidden checks, review, merged tree, pull request. Protected files, sensitive changes, native approval and `merge` apply as usual.

`--effort high`, or "Effort" on the page, says how far [the specialist of its pull request](specialist.md) goes. Orders about its merge ("do not merge", "do not wait for the CI") are shown as a line under the proposal, which you read before you accept.

An accepted request goes before the issues, and does not wait for `open_prs`. It is not filtered by `pick`: you asked for it yourself.

The pull request holds the text you accepted, not the conversation, which stays in `~/.peer/projects/<name>/state/r1/talk.jsonl`. Several results in one request become one request each: Peer proposes the first and names the others. With [`--effort sama`](../efforts/sama.md), it proposes the whole, cut into pieces that it does in order.

## When your message is about work under way

Say what changes the way it comes to you: `peer talk "the export should also keep the prices"`, `peer talk "stop the export for now"`. Peer compares it with the tasks of this machine that still go on (12 at most, those at work first) and says which one it is about, above its proposal:

> **Changes #12**, under way: "Export the cart". Accepting stops the session at work. This text replaces the one of the issue on GitHub, and the work starts again from it.

- **Nothing is stopped or changed before you accept**, whatever the model says. It can only name a task it was shown.
- **You accept a whole text**, not an instruction added on the side: the plan, the code and every judge then read the same one. For an issue, Peer writes it on GitHub, which keeps the former one. If somebody else rewrote the issue meanwhile, neither text is written over the other: the task stops and says so.
- **It is heard at once.** The session of the model is ended within seconds. A check that has begun, a build for example, ends first. The former plan and code stay in the folder of the task and in the history of its branch.
- **Peer was wrong?** `peer talk r5 --apart "no, something new"`, or "No, it is something new" on the page.
- **You know the task?** `peer talk --about 12 "<what changes>"` names it yourself.
- **Only stop it:** `peer hold 12 "<why>"`, or "Stop this task" on the page, asks no model. The loop takes the next task; `peer retry 12` goes on from the work that was kept. `peer pause` stops the whole loop instead.
- Limits alone ("at most 5 reviews") change without cutting anything.

A task whose pull request is open can still be changed, not stopped: close that pull request. Once merged, ask for something new. From the page or a phone, this takes the right `control`, since the task may be somebody else's: without it, a message is always something new.

## Pictures, the web, and existing issues

`--file <path>`, up to 8 times, gives a Word, PowerPoint, Excel, CSV, PDF or text file to start from; `--file f3` gives one that Peer has already ([documents](documents.md#give-peer-something-to-start-from)).

`--image <file>`, up to 8 times, shows a PNG, JPEG or WebP picture with your message. A copy stays with the request, and every later step sees it. The model that reads your repository may also search the web ([peer.yaml](../settings/peer-yaml.md#agents) says what leaves this machine).

`peer talk 42` starts from issue 42 instead: `go` then writes the clear text into that issue, and restarts it if Peer had stopped on its plan.

## A film or a piece of music

```bash
peer talk --film "a lighthouse keeper finds a letter" --image lighthouse.png
peer talk --music "slow piano, the rain, two minutes"
```

The same conversation leads to a plan instead of a list of criteria: `go` approves it, and Peer makes it in `~/.peer/projects/<name>/productions/r1`. `peer status` says when it is ready to watch or to listen to, then `peer approve r1` approves the file, and `peer approve r1 --to <path>` also [opens a pull request](studio.md#to-the-repository) with it. [The studio](studio.md#in-the-loop) says how it shares the machine with your software.

## When you get an answer

In the terminal, at once: if a task is under way, the answer is worked out beside it, in a sandbox and a copy of the project of its own. Both share the model, so both are slower. A message sent by the API is answered by the loop, between two steps. While the studio works, the text model is out of memory: the answer comes after the picture, the shot or the take under way. You may leave the chat: nothing is lost, and `peer status` shows what waits for you.

## From another program

Closed by default. `peer config set api.port 8011` opens it at the loop's next round, on 127.0.0.1 only. `peer api` prints the addresses.

```bash
token="$(cat ~/.peer/api-token)"
at=http://127.0.0.1:8011/requests/shop
curl -H "authorization: Bearer $token" -H "content-type: application/json" -d '{"text":"let people export their cart"}' $at
curl -H "authorization: Bearer $token" "$at/r1?after=2&wait=30"      # answers as soon as there is news
curl -H "authorization: Bearer $token" -H "content-type: application/json" -d '{"revision":1}' $at/r1/accept
```

- Accepting names the revision that was read. If the text has changed since, the answer is 409 and nothing starts.
- `"effort": "high"`, for software, says how far [the specialist of its pull request](specialist.md#effort) goes: `low`, `medium`, `high` or `max`. `sama` also [cuts the request into pieces](../efforts/sama.md): once accepted, `goal` gives its pieces, each with its state and what it waits for, and what the last look says of each criterion. A piece has `piece` instead: its goal, its state and what it waits for.
- `"kind": "film"` or `"music"` asks for a production. Its `production` says its step, its folder and its file; `/approve` takes, with an optional `to` (a path of the repository, for a pull request), the `sha256` of the file that was watched, so nobody approves another one.
- The API only files messages. The loop answers them, so it must run (`peer start`), and a paused loop answers when it resumes.
- **Whoever holds the token can have code written in your repositories.** It is readable by you alone, and out of the sandbox's reach. Do not forward this port to a network; a chat elsewhere should go through a program of yours that decides who may speak.

## Limits

- How often the model recognises the right task is not measured yet. A wrong link costs you one answer, since nothing moves before you accept; one that it misses becomes a second task, so read what it proposes, or use `--about`.
- A picture sent with a change is seen while the text is written, not by the steps that follow.
- A task is recognised by the machine that works on it. In a fleet, send the message there: "Where" on the page chooses the machine.
- By the API, the page or a phone, a message is still answered between two steps. To stop a task now, use `peer hold` or its button.
- Tried with the default model on a vague sentence and on a screenshot: it asked useful questions in about four minutes, then wrote a proposal in six. How often it does so is not measured.
- The same conversation by [SMS or WhatsApp](../interfaces/remote.md). There is no web page and no Slack or Telegram connection: the API is what they would use.
- A request belongs to the machine that received it. Another Peer sees its branch, not its conversation.
