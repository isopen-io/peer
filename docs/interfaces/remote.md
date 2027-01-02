# Peer from a phone

By SMS or WhatsApp you can see what Peer is doing, pause it, answer its questions and ask for work. The model and the code stay on this machine. It is off until `peer.yaml` names a channel.

Peer asks the operator for its messages every 20 seconds; nobody calls this machine, and nothing listens. The loop does it, so it must run (`peer start`).

> Written and tested with an operator and a modem that are only functions. No real SMS, WhatsApp message or modem has gone through it yet.

## What you can send

| Words | Right | Does |
|---|---|---|
| `status` · `waiting` · `help` | read | what Peer is doing, what waits for you, the words you may use |
| `read r3 [page]` | read | the questions or the proposal of a request, page by page |
| `pause [why] <code>` · `resume <code>` | control | what `peer pause` and `peer resume` do |
| `remind r3 [hours] <code>` | control | what `peer remind` does |
| `tell r3 <text> <code>` | control | what [`peer tell`](../engine/mind.md#you-and-the-mind) does: a word to the model that leads that work, or the answer to its question |
| `talk <project> <text> <code>` | talk | opens a [request](../work/requests.md): Peer asks or proposes, and develops nothing yet |
| `answer r3 <text> <code>` | talk | your answer, or what to change |
| `go r3 <code>` · `drop r3 <code>` | talk | accept the proposal, or give the request up |
| `approve 42 <code>`, then `yes 42 <word> <code>` | approve | run a native build outside the sandbox, if `remote.approve` is `totp` |

`<code>` is the six digits your authenticator app shows, at the end of the message: `pause 492817`. Each serves once: for a second command, wait for the next one. With several projects, write `read shop r3`.

Peer sends you its answer to a conversation you hold from the phone. `go` works only once every page of that very proposal was sent to you. If part of it was held back, or if it is longer than 20,000 characters, accept it at the machine. An answer that cannot be sent is tried again after one and five minutes; then `read r3` asks for it. A notice is tried for less than an hour.

No word merges, changes a setting, approves media, or runs a command.

## Set it up with Twilio, by SMS

1. Open a [Twilio](https://www.twilio.com) account and take a number that receives and sends SMS in your country. Each message costs money, both ways.
2. In the number's settings, leave "A message comes in" empty: Peer reads the messages itself. A demonstration address left there would answer you too.
3. Create an API key, restricted to reading and creating messages if your account offers it. Write it as `SK…:its-secret`, and keep it **here, never in `peer.yaml`**:

   ```bash
   # macOS: it asks for the value, which so stays out of your history
   security add-generic-password -a <account> -s peer-twilio -w
   # Linux, with a keyring
   secret-tool store --label="Peer Twilio" service peer-twilio account <account>
   # Linux without one: a file only you can read; type the value, Enter, then Ctrl-D
   (umask 077; mkdir -p ~/.peer/secrets; cat > ~/.peer/secrets/peer-twilio-<account>)
   ```

   `<account>` is the account's identifier, `AC…`. A variable also works: name it with `secret_env: PEER_TWILIO`. The program that runs the loop must have it, and a service does not read your shell's files. It is the only way on native Windows. The account's own token, without `:`, works too, but it opens the whole account.
4. Describe the people first, then the channel:

   ```bash
   peer config set remote.people.ana '{ sms: "+33600000000", may: [read, control, talk] }'
   peer config set remote.channels.sms '{ kind: twilio, number: "+15550000000", account: AC… }'
   peer remote test ana
   ```
5. Pair the phone: `peer remote pair ana`. It shows, in your terminal only, a secret to put in an authenticator app, and eight digits to send within ten minutes: `pair 12345678`. Peer answers "Paired".

`peer remote` shows the state, and `peer doctor` says when a secret is missing.

## With WhatsApp

The channel is the same, with `whatsapp: true`, and the person has a `whatsapp` number:

```bash
peer config set remote.people.ana.whatsapp '"+33600000000"'
peer config set remote.channels.wa '{ kind: twilio, number: "+14155238886", account: AC…, whatsapp: true }'
```

- **To try it**: `+14155238886` is [Twilio's sandbox](https://www.twilio.com/docs/whatsapp/sandbox). Turn it on in the console, then send it `join <your code>` from the phone. It forgets you after three days.
- **To keep it**: your own number needs a [WhatsApp Business account](https://www.twilio.com/docs/whatsapp/key-concepts), documents, and Meta's approval.
- WhatsApp lets Peer write to you only for 24 hours after your last message. Later, notices go by SMS if you have that channel too; otherwise they stay on the machine's screen.

Pair again after adding or changing a number: a pairing is worth the numbers of the day it was made.

## With a USB modem, without an operator's account

`{ kind: modem, number: "+33…" }` uses `mmcli`, from ModemManager, on Linux. Give it a SIM card of its own: **Peer deletes every message it reads from the card, whoever sent it.** In what it sends, quotes become `’`.

## Settings

```yaml
remote:
  poll_seconds: 20              # 10 at least
  approve: never                # totp: a native build may be approved from a phone
  channels:
    sms: { kind: twilio, number: "+15550000000", account: AC… }
  people:
    ana: { sms: "+33600000000", may: [read, control, talk] }   # "may" is required: read shows everything; "admin" serves the console alone
  notify: [ana]                 # also receives the notices of this machine's screen
```

Numbers go between quotes. They are read from this file only: a repository cannot name who commands Peer.

## What leaves this machine

To the operator, then to your phone: the names of projects, issue numbers and titles, the step under way, your own pause reasons, the first line of why a task stopped, addresses of pull requests, questions and proposals. A model may have written part of it: treat a link or an instruction there as you would in a pull request.

Never sent: code, a diff, a log. A line that looks like it holds a secret becomes `(hidden)`, and a place on this machine `(a file)`. That search knows usual shapes; it is not a proof. A message is 600 characters at most.

`~/.peer/remote` keeps the phones' secrets, readable by you alone, and `journal.jsonl`: who did what and when, without your words or codes.

## What it costs in trust

- **A number proves nothing**: it can be forged, more easily by SMS than by WhatsApp. That is why commands need a code. Reading needs none, because the answer goes to your number, not to whoever wrote.
- **The operator reads everything**, and Meta too for WhatsApp through a business account. So can whoever breaks into your Twilio account. SMS travels without protection.
- **The code proves the phone, not the words.** Somebody able to hold back your message on its way, Twilio's insider for example, could use its code for another command within about a minute. The worst they could then do is what `may` gives you: give little. `go` starts work, which ends in a pull request; if you set `merge: auto`, that pull request may merge.
- **`approve` runs a model's code with your rights, and you approve it without reading it.** Leave it at `never` unless you accept that. Two different codes are asked, the approval holds for one commit, and a change with lines that reach outside an app is refused from a phone.
- **A lost phone**: `peer remote unpair ana`, at the machine. An unlocked phone with the authenticator app on it can do all you can.
- **Somebody can bother you**: five wrong codes in a row unpair a number, so whoever forges yours can cut you off, never enter. The machine's screen says so.

Refused without an answer: an unknown or unpaired number, a message older than ten minutes or read before. 20 messages without a code and 20 commands an hour are handled for each person, counted apart.

A program running outside the sandbox with your rights, a native build you approved for example, can read these secrets like the rest of your files.
