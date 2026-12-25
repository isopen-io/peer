# 20 — Provenance that survives: signed metadata and a watermark

## Why now

The transition period of Article 50(2) of the EU AI Act for systems already on
the market [ended on 2 December 2026](https://digital-strategy.ec.europa.eu/en/faqs/code-practice-transparency-ai-generated-content).
The code of practice asks for
[at least two layers of marking where necessary](https://www.jonesday.com/en/insights/2026/06/european-commission-publishes-final-code-of-practice-on-marking-and-labelling-aigenerated-content).
Who is bound, and by what, is for a lawyer to say; Peer gives the means.

## Today (read in the code)

One layer: the IPTC term in the metadata (`MARK` in `src/media.mjs`) and a
`.json` beside the file. `peer make` writes the `.json` only.

## Design

1. `peer make` marks its files like `peer produce`.
2. A signed C2PA manifest, with a key made on this machine. A key that no
   authority knows proves that the file did not change, not who made it:
   the report says so.
3. A watermark for pictures, video and sound, as programs of the catalogue
   (new kind `mark`), so that each stays replaceable. It is chosen after a
   test: found again after a usual compression.
4. `peer mark check <file>` says which layers a file still holds.

## Done when

After one recompression (H.264 for the film, MP3 at 128 kbit/s for the track),
`peer mark check` still finds the watermark in 19 files of 20, and finds none
in 20 files that Peer did not make.
