# 30 — Observe a program, cold and hot

## Goal

Peer understands a program whose source is not there: what its file says, whom it talks to, what it does to the system, which devices it
opens. Then it writes the contract, the client or the replacement, with a test.

## What exists, read on 1 January 2027

Papers and pages on the web, read or skimmed; none of their tools was run here.

- Models already drive Ghidra and IDA ([a review of such agents](https://dev.to/kausarraza/ai-reverse-engineering-in-2026-how-llm-agents-drive-ghidra-and-ida-and-where-they-fail-3270)).
  [A comparison with people](https://arxiv.org/abs/2610.14960) finds that what they lack is less a larger context than a better way to move
  in the program, to fetch the right part, and to keep what was learnt.
- Traffic gives interfaces. [mitmproxy2swagger](https://github.com/alufers/mitmproxy2swagger) turns captures into OpenAPI, with a person who
  corrects the routes between two passes. [OASIS](https://arxiv.org/abs/2611.36386) writes a contract from the code, then has an agent check
  it against the service that runs.
- On Linux, [strace, ss and eBPF](https://www.bigiron.cc/guides/the-2026-linux-tracing-stack-tools-decision-guide) share the work: strace sees
  each call of one program without any right, and slows it; eBPF sees the whole system, for an administrator.
- On macOS, `fs_usage` and its like need an administrator; `lsof` does not.

## Written on 1 January 2027

1. **Cold** (`src/observe/binary.mjs`): ELF, Mach-O, PE, WebAssembly, jar, apk, ipa, read by Peer itself, without a program of the system.
2. **Captures** (`traffic.mjs`, `contract.mjs`): HAR, pcap, pcapng → whom, how much, and the interface, with an OpenAPI file.
3. **Hot, one program** (`live.mjs`): in the sandbox, under strace.
4. **Hot, the computer** (`tools/sonde/src/watch.mjs`): devices, programs, connections, ports, files, machines nearby. Linux, macOS, Windows.
5. **In a task**: what is given is read, and a session asks for more in `.peer-task/observe.json` ([the page](../docs/work/observe.md)).

## Decisions

| Question | Decision | Why |
|---|---|---|
| Report values, to help the model? | No, names and shapes only | A capture holds passwords and the words of people, and a report ends in prompts and pull requests |
| May a session watch the computer? | No, only what it starts in its sandbox | It reads hostile words all day; the computer holds everything else |
| Listen to the whole network? | No | It takes an administrator, and hears other people |
| Open what is encrypted? | No. A HAR, made by the person, holds it | Putting oneself in the middle weakens the computer that it is done on |
| A disassembler? | Not yet | What the file, the calls and the traffic say answers most questions first, for a small model |

## Proof

- `test/observe.test.mjs`: made-up files, files cut or changed at each place, a capture out of order, a real program in the real sandbox, and a
  task whose session asks. `tools/sonde/test/watch.test.mjs`: a device that comes with its parts, one program among others, a Mac.
- By hand on Linux: node, curl, two programs of Windows, a library of macOS, a real capture of the local network card.
- Left: a real model that works from a report; macOS and Windows themselves.

## Next

- Functions: Ghidra without its window, in the sandbox, one function at a time.
- A program that runs on a Mac: what it does to files there needs an administrator.
- Names asked for without network: a machine of ours that answers them, to see what a program would say next.
- Compare two runs, and say only what changed.
