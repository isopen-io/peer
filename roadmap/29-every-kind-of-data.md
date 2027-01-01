# 29 — Every kind of data, by several models, and the voices of people

## Goal

A session works on words, pictures, pages, films, sounds and music, and makes any of them, a cloned voice included, on the
computer of the person.

## What exists, read on 1 January 2027

Read at the source (the repository or the licence of each model), unless the line says otherwise. Nothing was run on a Mac.

**One model for everything, or several?** Several, with a model that leads.

- Models that take text, picture, sound and film and answer in speech exist in the open: [Qwen3-Omni](https://github.com/QwenLM/Qwen3-Omni).
  They are good at everything and the best at nothing, and one of them fills the memory that Peer shares between all.
- On long films, [a benchmark](https://arxiv.org/html/2512.16978v2) finds noises and music the weakest part of such models, and a
  dedicated transcriber with a dedicated model for sounds closes most of that gap.
- The warning, from [Audio-Mind](https://arxiv.org/pdf/2605.28480): a leader that only reads what the specialist wrote may lose what
  the specialist had heard. So a session must be able to **ask again** with its own question. Peer does for pictures and pages
  (`look.json`), and since today for a sound.

**Lending a voice.** All of these start from a few seconds of recording.

| Model | Licence | Languages | On a Mac with mlx-audio | For Peer |
|---|---|---|---|---|
| [Qwen3-TTS Base](https://github.com/QwenLM/Qwen3-TTS), 0.6B and 1.7B | Apache 2.0 | 10, French included | yes | **chosen**: the family and the program that Peer already uses |
| [VoxCPM2](https://github.com/OpenBMB/VoxCPM), 2B | Apache 2.0 | 30, 48 kHz | yes | the next one to measure |
| [MOSS-TTS 1.5](https://github.com/OpenMOSS/MOSS-TTS) | Apache 2.0 | 31 | yes | long narrations |
| [Chatterbox](https://github.com/resemble-ai/chatterbox), 0.5B | MIT, kept as an archive without support | 23 | yes | no longer maintained |
| [Fish Audio](https://github.com/fishaudio/fish-speech) | its own, paid above a yearly revenue | 80 and more | yes | not by default |

The version of Qwen3-TTS that Peer shipped, "CustomVoice", has nine voices and **does not clone**. Only "Base" does, with the exact words
of the recording ([mlx-audio](https://github.com/Blaizzy/mlx-audio/blob/main/mlx_audio/tts/models/qwen3_tts/README.md)).

**Hearing more than words.**

| Model | Licence | Hears | For Peer |
|---|---|---|---|
| [Qwen2-Audio 7B](https://huggingface.co/Qwen/Qwen2-Audio-7B-Instruct) | Apache 2.0 | voices, noises, music; about half a minute | **chosen**: 4.2 GB, in mlx-audio |
| [MOSS-Audio](https://github.com/OpenMOSS/MOSS-Audio), 4B and 8B | Apache 2.0 | the same, with times | better on paper; not in mlx-audio, where its sister for music is |
| [MiDashengLM](https://github.com/xiaomi-research/dasheng-lm) | Apache 2.0 | the same | not in mlx-audio |
| [Audio Flamingo](https://github.com/NVIDIA/audio-flamingo) | weights not for commerce | the same, up to half an hour | no |

**The law.** Article 50 of the European AI Act asks for a mark that a machine can read on generated sounds, and for a visible or audible
notice on what imitates a person ([a law firm's reading](https://www.orrick.com/en/Insights/2026/08/EU-AI-Act-Transparency-Obligations-for-AI-Generated-Content-Article-50),
not the text itself). Peer marks each sound; the notice to the public is for whoever publishes it.

## Written on 1 January 2027

1. `with_voice` in the catalogue, and `peer voice`: a recording of a person who agreed, kept on the computer, chosen by its name in a
   film, a task or `peer make` ([the voices of people](../docs/work/studio.md#the-voices-of-people)).
2. `use.listen`: a model that tells noises and music, beside the one that writes words ([hearing](../docs/work/pictures.md#hearing)). A session
   asks it its own question.

## Decisions

| Question | Decision | Why |
|---|---|---|
| Who adds a voice? | The owner of the computer, in a terminal, with the words of the agreement | A page, a phone or a model could take the voice of anybody |
| One large model of every kind? | No | It would take the place of the one that writes, and be worse at each kind |
| A check that the clone sounds like the person? | Not yet | Each speaker model has its own scale: a threshold taken from its page would say nothing here. It needs measures first |

## Left

- Run each of these on a Mac: time, memory, and whether French sounds right.
- A measure of likeness between the recording and what was made, on a scale of our own.
- Sounds in step with a film, and one source taken out of a mix: both exist in mlx-audio.
