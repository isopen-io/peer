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

## Written, 26 December 2026

- `peer make` marks its files like `peer produce`.
- The kind `mark` in the catalogue, with `c2patool` (signature), `audioseal`
  (sound) and `trustmark` (pictures). None is used until
  `peer config set use.mark '[audioseal, trustmark, c2patool]'`.
- `peer mark check <file>`, and `peer mark test <file>...`, which compresses
  marked copies of your files once and counts what is found again, and what is
  found in the originals.

`docs/work/studio.md` gives sources, licences and dates. c2patool was really run,
on Linux: seven formats signed, read again, and one changed byte seen.

## Not proven, or missing

- **The 19 files of 20 were not measured.** The weights of both watermark
  models could not be downloaded here, so nobody has seen them find their
  watermark. On a Mac: `peer mark test` on 20 files Peer did not make.
- None of the three programs was run on a Mac.
- The pictures of a film have no watermark: no open program was found that
  says it works on a Mac. Only its sound has one, and a silent film none.
- `track.flac` is not signed: c2patool would make it unreadable for some
  players.
- What a task makes (`src/assets.mjs`) carries the chosen layers too, except a 3D object, which has none.
- The key is known by no authority: the signature says that the file did not
  change, not who made it.
