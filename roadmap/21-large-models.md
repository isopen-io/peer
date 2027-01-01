# 21 — Large models: colibri offered where it helps

## Written on 26 December 2026

`peer doctor` offers colibri on a machine with an NVIDIA card of 24 GB and 60 GB of memory, where its authors measured 55
tokens/s, or on a Mac of 128 GB for rare, slow work; elsewhere it gives the reason. `peer models add <name> <url>` checks
the server, measures it, and writes the entry; under 1 token/s it writes nothing, under 10 it warns.

Not proven: no real colibri server and no NVIDIA card has been tried. The bench below has not run, so nothing says yet that
a large reviewer helps: it is offered, never chosen by Peer.

## Today (read in the code, before this lot)

`docs/engine/platform.md` describes colibri; nothing in Peer offers it. A `url` in the
catalogue already reaches such a server.

## Decision

- **Not for medium models on a Mac.** Splash is faster there, and colibri does
  not support Muse.
- **Not for large ones on a 48 GB Mac**: 0.30 token/s, measured by its authors
  on an M4 Pro ([benchmarks](https://github.com/JustVugg/colibri/blob/main/docs/benchmarks.md)).
  10 000 tokens would take more than 9 hours.
- **Yes on a PC with an NVIDIA card**, or a Mac of 128 GB for rare, slow work.

## Design

1. `peer doctor` looks at the machine and proposes colibri only where a
   published or local measure gives at least 10 tokens/s. Elsewhere it says why not.
2. `peer models add colibri <url>` writes the entry, checks that the server
   answers and measures it (`15-proof-on-this-mac.md`).
3. The first job it gets is the review: few tokens, and a second opinion.

## Done when

The bench plays the same 10 issues with and without the large model as
reviewer. It stays offered only if `delivered wrong` goes down and `solved`
does not. Otherwise the entry is removed and this file says so.
