# The platform Peer is becoming

*Definition of 25 December 2026. Figures come from the sources linked beside them; none was measured on a Mac for this document. This is a direction, not a list of features: "What exists today" says what you can use.*

Peer is one engine of proven production with three branches: software, music and film. The model proposes, programs check, and a person approves what cannot be measured. Everything runs on your machine.

| Branch | From | To | State |
|---|---|---|---|
| Software | an idea, an issue or a chat | a proven pull request | in service |
| Music | a brief and lyrics | a track, its stems, its provenance | built, tested with fake generators only |
| Film | an idea or a script | a subtitled short film of 30 to 60 s | built, tested with fake generators only |

## What exists today

- The software branch, as the [README](../../README.md) describes it: hidden checks, the tests nearest to a change played first, a second start when every try fails, and ordered issues from an idea with `peer design`. These were tested with scripted agents; what they gain with a real model is still to measure.
- `peer talk` and its local API: work asked for without an issue, clarified, accepted, then developed like one ([requests.md](../work/requests.md)). The conversation was tried with the default model; what follows it, with scripted agents only.
- `peer bench`: closed issues done again and judged by the tests people wrote ([bench.md](bench.md)). No reference rate exists yet.
- A model for each project, each part of a project, each step and each kind of work: [peer.yaml](../settings/peer-yaml.md#models).
- Agents that read pictures and search the web: [peer.yaml](../settings/peer-yaml.md#agents).
- `peer make`: one file, from one description, checked for its format, with its provenance beside it. It does not judge what the file shows or says.
- Documents: Word, PowerPoint, Excel, CSV, PDF, Mermaid, UML and HTML or SVG designs, with `peer make` or in a task ([project.yaml](../settings/project.md#documents)). Made for real on Linux with scripts written by hand; no model has written one yet.
- Media in a task: the plan asks for pictures, sounds, voices, music or videos with a list, you approve it, and the model of that part makes them ([project.yaml](../settings/project.md#media)). Tested with programs that draw test patterns.
- `peer new`, `peer approve` and `peer produce`: a film or a track from one idea, with two approvals by a person, measured checks, and a report of what was not verified ([studio.md](../work/studio.md)). **No real generator has run through this chain on a Mac yet**: it was tested with programs that draw test patterns and hum.
- The three branches in one loop: `peer talk --film` and `--music` ask for a production as for a feature, and it takes turns with the software ([studio.md](../work/studio.md#in-the-loop)). Tested with fake generators and scripted agents.
- Linux, and Windows through WSL2 ([what differs](linux-and-windows.md)). The sandbox and the code step were proven on one Linux machine; the services, the installers and WSL2 have not run yet.

## Why it is built this way

- **Checks matter more than the agent.** Across 2 models and 3 agents, changing the agent moved success by 0 to 8 points, and the tokens used by up to 40 times ([ICML 2026](https://icml.cc/virtual/2026/82739)).
- **A bigger model is not always better.** On Terminal-Bench 4.1, [Muse Glimmer 1.5 30B scores 34.8 %](https://artificialanalysis.ai/models/muse-glimmer-1-5) with 15.7 GB, ahead of several much larger open models.
- **One heavy model at a time.** About 36 GB are usable by the GPU of a 48 GB Mac. Branches take turns; doing two at the same minute takes a second machine.

## Text models on a 48 GB Mac

| Name in the catalogue | Model | Size | Terminal-Bench 4.1 | Code, M5 Pro 48 GB | Licence |
|---|---|---|---|---|---|
| `default` | [Muse Glimmer 1.5 30B](https://huggingface.co/meta-models/Muse-Glimmer-1.5-30B) | 15.7 GB | [34.8 %](https://artificialanalysis.ai/models/muse-glimmer-1-5) | 75 tokens/s | Apache 2.0 |
| `qwen4-35b` | [Qwen4-35B-A3B](https://huggingface.co/unsloth/Qwen4-35B-A3B-GGUF) | 35.2 GB, of which 11.5 read from the SSD | [21.2 %](https://sebastianraschka.com/blog/2026/muse-glimmer-1-5-vs-qwen4.html) | 187 tokens/s | Apache 2.0 |
| `nemochonk-nano` | [NemoChonk Nano 95B-A7B](https://huggingface.co/mistralai/NemoChonk-Nano-95B-A7B-Preview), a preview | [34.1 GB](https://huggingface.co/ISTA-DASLab/NemoChonk-Nano-95B-A7B-Preview-GSQ-RCO-GGUF) | [32.8 %](https://huggingface.co/mistralai/NemoChonk-Nano-95B-A7B-Preview), full weights | not measured | [Mistral 5 ecosystem](https://huggingface.co/mistralai/NemoChonk-Nano-95B-A7B-Preview/blob/main/LICENSE.md) |

Speeds come from [an independent test with Splash](https://halfpennymac.com/muse-glimmer-15-vs-qwen4-35b-48gb-mac-mini-benchmark). Qwen4 is about 2.5 times faster and solves fewer hard tasks: it suits simple parts of a project, and Muse the difficult ones and the reviews.

**NemoChonk Nano is a manual choice, not yet run by Peer.** It scores about as high as Muse, and it asks more of the machine:

- It takes about 32 GB of the 36 GB the GPU may use on a 48 GB Mac: close Xcode, simulators and other heavy programs. 64 GB is comfortable.
- It runs with llama.cpp, not Splash, whose support is [still a proposal](https://github.com/incoai/splash/pull/1483). Version 1.2.0 of llama.cpp does not know it: `brew install --HEAD llama.cpp` builds the development version.
- Its context is 48K instead of 128K. On a Mac, llama.cpp [fails after a long prompt](https://github.com/ggml-org/llama.cpp/issues/35215): 13K tokens worked and 64K did not; nothing was published in between. If it still fails, describe your own entry with a smaller `context`.
- It does not read pictures here.

`peer models try nemochonk-nano` downloads it and says whether it answers. `peer config set projects.<name>.use.text nemochonk-nano` chooses it, `default` goes back to Muse.

## Generators

| Kind | Default | Memory | Licence |
|---|---|---|---|
| image | [FLUX.2 klein 4B](https://github.com/black-forest-labs/flux2) with [mflux](https://github.com/filipstrand/mflux) | 9 to 16 GB | Apache 2.0 |
| video, with sound | [LTX-2.5](https://huggingface.co/Lightricks/LTX-2.5) with [ltx-2-mlx](https://github.com/dgrauet/ltx-2-mlx) | 16 to 40 GB (estimate) | [community](https://github.com/Lightricks/LTX-2/blob/main/LICENSE-2_x), free under $10M of yearly revenue |
| music | [ACE-Step 1.5](https://github.com/ace-step/ACE-Step-1.5) | 20 GB or more advised for its XL model | MIT |
| sound | [Stable Audio 3](https://github.com/Stability-AI/stable-audio-3) | about 5 GB | [community](https://stability.ai/license), free under $1M of yearly revenue |
| voice | [Qwen3-TTS](https://github.com/QwenLM/Qwen3-TTS) with [mlx-audio](https://github.com/Blaizzy/mlx-audio) | about 6 GB | Apache 2.0 |
| diagram | the text model, as Mermaid | none more | that model's |
| 3d | none; [TRELLIS.2](https://github.com/microsoft/TRELLIS.2) with [trellis2mlx](https://github.com/lyonsno/trellis2mlx), chosen by hand | see below | MIT, and the DINOv3 licence |

Read before choosing another one:

- **TRELLIS.2** (`trellis2`), not yet run by Peer: the entry follows the page of trellis2mlx, read on 26 December 2026. It makes a textured `glb` from one picture and takes no words: `peer make 3d --image lamp.png --model trellis2`. It needs Apple Silicon and Python 3.11. Its authors measured 6.75 GB for a shoe on a 16 GB Mac, and 63.8 GB for a complex object: start small. Microsoft's own program wants Linux and an NVIDIA GPU with 24 GB; there, describe your own command. Before the first object, in `~/trellis2mlx` with its `.venv` active: `hf auth login`, then `hf download` of `microsoft/TRELLIS.2-4B`, `microsoft/TRELLIS-image-large` and `facebook/dinov3-vitl16-pretrain-lvd1689m`. That last one is gated: you share your Hugging Face account information with its authors and accept the DINOv3 licence. This is why it is no default.
- **LTX-2.5**: making films is allowed; selling a platform that competes with Lightricks needs their written agreement. The video generator must stay replaceable.
- **ACE Music v1 Flash**: its [weights licence](https://huggingface.co/ACE-Music/ACE-Music-V1-Flash/blob/main/LICENSE) asks a written agreement for a service whose main purpose is generating music. Peer does not ship it; you may add it yourself.
- **HunyuanVideo 1.5**: its [licence](https://github.com/Tencent-Hunyuan/HunyuanVideo-1.5/blob/main/LICENSE) excludes the European Union.
- **FLUX.2 klein 9B, Qwen-Image-2.1, MusicGen**: no commercial use of the weights.

[Article 50 of the EU AI Act](https://digital-strategy.ec.europa.eu/en/faqs/transparency-obligations-under-article-50-ai-act) has applied since 2 August 2026. `peer produce` writes in the metadata of each file that it is AI-generated, and keeps a `.json` beside it. Metadata is easily removed: this is neither a watermark nor a signed C2PA manifest, which are still to build. `peer make` writes the `.json` only. This is not legal advice.

## Large models: colibri

[colibri](https://github.com/JustVugg/colibri) keeps the busy part of a model in memory and reads the rest from the SSD. It runs models far larger than the memory, at the speed of the disk. It is an optional server on a PC with an NVIDIA card, not a replacement for Splash on a Mac: it does not support Muse, has no Apple acceleration for Qwen4-35B, and gives 0.30 token/s for GLM-5.2 on a 48 GB M4 Pro ([its measurements](https://github.com/JustVugg/colibri/blob/main/docs/benchmarks.md)). On a PC with a 24 GB card and 62 GB of memory, it publishes 55.8 to 56.6 tokens/s for Qwen3.8-Flash-Next in 2 bits.

It is one entry of the catalogue with a `url`. Start it with `COLI_API_KEY=local`, `--host` and `--allowed-host`, and raise `limits.agent_silence_minutes` for a slow model.

## Plan

The lots below say what each branch still needs. Their order, their decisions and how each one is proven are in the [roadmap](../../roadmap/README.md).

| Lot | Content | Done when |
|---|---|---|
| 1. Measure | tool built (`peer bench`); to do on the Mac: 30 to 50 closed issues played again, settings of Muse, real speeds on the Mac | a reference success rate exists, over 3 passes |
| 2. Common ground | GPU queue, large files outside git, provenance | an interrupted job resumes; two heavy models never load together. Built for one Peer on one Mac: commands take turns, and the text model leaves the memory; not measured on a Mac |
| 3. Stronger software | built: hidden acceptance criteria, map of affected tests, a second start after failure, from idea to issues | the bench of lot 1 improves without regression |
| 4. Music | the whole chain and its blocking checks | 20 briefs judged blind, lyrics threshold calibrated. The chain is built; neither of these is done |
| 5. Film | storyboard, voices, shots, editing, checks | a 60 s film with only two human approvals. Done with test patterns; not with real models |
| 6. Large models | colibri offered by `peer doctor` | the bench shows a gain; otherwise it stays off |

Lot 3 rests on published measures: the gap between visible and hidden tests grows with the size of the code ([SpecBench](https://arxiv.org/abs/2605.21384)), a map of affected tests took regressions from 6.08 % to 1.82 % ([TDAD](https://arxiv.org/abs/2603.17973)), and about half of the changes that pass tests would be refused by maintainers ([METR](https://metr.org/notes/2026-03-10-many-swe-bench-passing-prs-would-not-be-merged-into-main/)).

## Not verified

- No generator of the catalogue has been run by Peer on a Mac yet. Their commands were checked against each project's documentation or source.
- The limit on words that differ (30 % for a film, 50 % for a song) is a first guess, not calibrated on any language.
- Singing and lip movement in languages other than English, and the likeness of a character between shots: no independent test found.
- The licences of LTX-2.5, ACE-Step, FLUX.2, HunyuanVideo 1.5 and Qwen3-TTS were read in their text or repository. Read the others before any commercial use.
