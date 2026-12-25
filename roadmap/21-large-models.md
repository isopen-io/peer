# 21 — Large models: colibri offered where it helps

## Today (read in the code)

`docs/platform.md` describes colibri; nothing in Peer offers it. A `url` in the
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
