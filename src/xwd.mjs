// A PICTURE OF AN X SCREEN, as `xwd` writes it: read here, so that no other program is needed. No input or output.
// The bytes come from the sandbox: every size is checked before anything is read or made.

const MAX_PIXELS = 40_000_000;
const cannot = (why) => { throw new Error(`the picture of the screen cannot be read: ${why}`); };
// Eight bits of a colour, wherever its mask puts them.
const shiftOf = (mask) => { const at = [0, 8, 16, 24].find((s) => mask === (0xff << s) >>> 0); return at ?? cannot('colours that are not 8 bits each'); };

// → { width, height, data }, four bytes a pixel, like a PNG once read.
export const readXwd = (bytes) => {
  if (bytes.length < 100) cannot('too short');
  const word = (i) => bytes.readUInt32BE(i * 4);
  const [size, version, format, , width, height] = [0, 1, 2, 3, 4, 5].map(word);
  if (version !== 7 || format !== 2) cannot('not a picture of xwd');
  const [order, depth, line, red, green, blue, colours] = [word(7), word(11), word(12), word(14), word(15), word(16), word(19)];
  if (depth !== 32) cannot(`${depth} bits a pixel`);
  if (width === 0 || height === 0 || width * height > MAX_PIXELS || line < width * 4) cannot(`${width}×${height}`);
  const from = size + colours * 12;
  if (size < 100 || from + line * height > bytes.length) cannot('cut before its end');
  const shifts = [red, green, blue].map(shiftOf).map((s) => (order === 0 ? s / 8 : 3 - s / 8));
  const data = Buffer.alloc(width * height * 4, 255);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const at = from + y * line + x * 4; const to = (y * width + x) * 4;
      shifts.forEach((s, i) => { data[to + i] = bytes[at + s]; });
    }
  }
  return { width, height, data };
};
