"""A watermark in a sound, with AudioSeal (https://github.com/facebookresearch/audioseal, MIT).

  audioseal_mark.py put <in.wav> <out.wav>
  audioseal_mark.py find <in.wav>            prints one line: "peer-mark: found", "peer-mark: other" or "peer-mark: absent"

The model listens at 16 kHz. The watermark is made there and added to the sound at its own rate, so nothing of the sound is lost.
ffmpeg reads and writes the files.
"""

import json
import os
import subprocess
import sys

import numpy as np
import torch

# Compiling its networks takes a minute for a sound of thirty seconds.
os.environ.setdefault("NO_TORCH_COMPILE", "1")
from audioseal import AudioSeal  # noqa: E402

RATE = 16000
PIECE = 30 * RATE
# "PE", in 16 bits. A sound without a watermark gives random bits: 137 of the 65536 possible ones are this close.
MESSAGE = [int(b) for c in b"PE" for b in format(c, "08b")]
WRONG_BITS = 2


def ffmpeg(args, data=None):
    return subprocess.run(["ffmpeg", "-v", "error", "-y", *args], input=data, stdout=subprocess.PIPE, check=True).stdout


def read(path, *options):
    return np.frombuffer(ffmpeg(["-nostdin", "-i", path, "-map", "0:a:0", *options, "-f", "f32le", "-"]), dtype=np.float32)


def pieces(sound):
    # The last piece joins the one before when it is short: the model needs something to listen to.
    cuts = list(range(0, max(1, len(sound) - RATE), PIECE)) + [len(sound)]
    for start, end in zip(cuts, cuts[1:]):
        yield torch.from_numpy(sound[start:end].copy())[None, None, :]


def put(source, target):
    probe = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "a:0", "-show_entries", "stream=sample_rate,channels", "-of", "json", source], stdout=subprocess.PIPE, check=True)
    stream = json.loads(probe.stdout)["streams"][0]
    rate, channels = int(stream["sample_rate"]), int(stream["channels"])
    model = AudioSeal.load_generator("audioseal_wm_16bits").eval()
    message = torch.tensor([MESSAGE])
    with torch.no_grad():
        mark = np.concatenate([model.get_watermark(p, message=message)[0, 0].numpy() for p in pieces(read(source, "-ac", "1", "-ar", str(RATE)))])
    raw = ["-f", "f32le", "-ac", "1", "-ar", str(RATE), "-i", "-", "-ar", str(rate), "-f", "f32le", "-"]
    added = np.frombuffer(ffmpeg(raw, mark.astype(np.float32).tobytes()), dtype=np.float32)
    sound = read(source).reshape(-1, channels).copy()
    count = min(len(sound), len(added))
    sound[:count] += added[:count, None]
    ffmpeg(["-f", "f32le", "-ac", str(channels), "-ar", str(rate), "-i", "-", "-c:a", "pcm_s24le", target], np.clip(sound, -1, 1).astype(np.float32).tobytes())


def find(source):
    model = AudioSeal.load_detector("audioseal_detector_16bits").eval()
    heard, bits, total = 0.0, np.zeros(16), 0
    with torch.no_grad():
        for piece in pieces(read(source, "-ac", "1", "-ar", str(RATE))):
            result, message = model(piece)
            size = piece.shape[-1]
            heard += float((result[0, 1] > 0.5).float().mean()) * size
            bits += message[0].numpy() * size
            total += size
    wrong = sum(int(b > 0.5) != m for b, m in zip(bits / max(1, total), MESSAGE))
    there = total > 0 and heard / total > 0.5
    print("peer-mark: " + ("absent" if not there else "found" if wrong <= WRONG_BITS else "other"))


if __name__ == "__main__":
    {"put": put, "find": find}[sys.argv[1]](*sys.argv[2:])
