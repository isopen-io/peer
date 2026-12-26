"""A watermark in a picture, with TrustMark (https://github.com/adobe/trustmark, MIT).

  trustmark_mark.py put <in.png> <out.png>
  trustmark_mark.py find <in.png>            prints one line: "peer-mark: found", "peer-mark: other" or "peer-mark: absent"
"""

import sys

from PIL import Image
from trustmark import TrustMark

# Seven of the eight letters that the strongest error correction leaves room for.
SECRET = "PEER-AI"


def model():
    return TrustMark(verbose=False, model_type="Q", loadRemover=False)


def put(source, target):
    picture = Image.open(source)
    marked = model().encode(picture.convert("RGB"), SECRET)
    if "A" in picture.getbands():
        marked.putalpha(picture.getchannel("A"))
    marked.save(target)


def find(source):
    secret, there, _ = model().decode(Image.open(source).convert("RGB"))
    print("peer-mark: " + ("absent" if not there else "found" if secret == SECRET else "other"))


if __name__ == "__main__":
    {"put": put, "find": find}[sys.argv[1]](*sys.argv[2:])
