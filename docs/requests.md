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
2. **Propose.** It writes the result, the context, the criteria, what it assumed and what it leaves out. The text passes the same rules as an issue (`issues.required_sections` of [project.yaml](project.md)).
3. **Accept.** `go` accepts the text you have read. If you answer something else, that proposal no longer counts and Peer writes another.
4. **Develop.** The accepted text takes the place of the issue: failing test, code, hidden checks, review, merged tree, pull request. Protected files, sensitive changes, native approval and `merge` apply as usual.

An accepted request goes before the issues, and does not wait for `open_prs`. It is not filtered by `pick`: you asked for it yourself.

The pull request holds the text you accepted, not the conversation, which stays in `~/.peer/projects/<name>/state/r1/talk.jsonl`. Several results in one request become one request each: Peer proposes the first and names the others.

## Pictures, the web, and existing issues

`--image <file>`, up to 8 times, shows a PNG, JPEG or WebP picture with your message. A copy stays with the request, and every later step sees it. The model that reads your repository may also search the web ([peer.yaml](peer-yaml.md#agents) says what leaves this machine).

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
- `"kind": "film"` or `"music"` asks for a production. Its `production` says its step, its folder and its file; `/approve` takes, with an optional `to` (a path of the repository, for a pull request), the `sha256` of the file that was watched, so nobody approves another one.
- The API only files messages. The loop answers them, so it must run (`peer start`), and a paused loop answers when it resumes.
- **Whoever holds the token can have code written in your repositories.** It is readable by you alone, and out of the sandbox's reach. Do not forward this port to a network; a chat elsewhere should go through a program of yours that decides who may speak.

## Limits

- Tried with the default model on a vague sentence and on a screenshot: it asked useful questions in about four minutes, then wrote a proposal in six. How often it does so is not measured.
- The same conversation by [SMS or WhatsApp](remote.md). There is no web page and no Slack or Telegram connection: the API is what they would use.
- A request belongs to the machine that received it. Another Peer sees its branch, not its conversation.
