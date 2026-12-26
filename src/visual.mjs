// PICTURES OF A SCREEN: read, compared, and prepared for a model. No input or output, and no program.
//
// A software task must not need ffmpeg, so the PNG of a screenshot is read here, with node:zlib alone.
// The bytes come from a page the model wrote: sizes are checked before anything is unpacked.

import { crc32, deflateSync, inflateSync } from 'node:zlib';
import { lastVerdict } from './rules.mjs';

const SIGNATURE = Buffer.from('\x89PNG\r\n\x1a\n', 'latin1');
const MAX_PIXELS = 40_000_000;
const CHANNELS = { 0: 1, 2: 3, 4: 2, 6: 4 };
const cannot = (why) => { throw new Error(`the screenshot cannot be read: ${why}`); };

// → { width, height, data }, four bytes a pixel.
export const readPicture = (bytes) => {
  if (!bytes?.subarray(0, 8).equals(SIGNATURE)) cannot('not a PNG');
  let head; let palette; let ended = false; const packed = [];
  for (let at = 8; at + 12 <= bytes.length;) {
    const size = bytes.readUInt32BE(at); const type = bytes.toString('latin1', at + 4, at + 8); const body = bytes.subarray(at + 8, at + 8 + size);
    if (body.length !== size) cannot('cut before its end');
    if (type === 'IHDR' && size === 13) head = body;
    if (type === 'PLTE') palette = body;
    if (type === 'IDAT') packed.push(body);
    if (type === 'IEND') { ended = true; break; }
    at += size + 12;
  }
  if (!head || !ended) cannot(head ? 'cut before its end' : 'no header');
  const [width, height, depth, colour, interlaced] = [head.readUInt32BE(0), head.readUInt32BE(4), head[8], head[9], head[12]];
  const channels = colour === 3 ? 1 : CHANNELS[colour];
  if (width === 0 || height === 0 || width * height > MAX_PIXELS) cannot(`${width}×${height}`);
  if (!channels || ![8, 16].includes(depth) || (colour === 3 && (depth !== 8 || !palette)) || interlaced) cannot(`format ${colour}, ${depth} bits${interlaced ? ', interlaced' : ''}`);
  const step = channels * (depth / 8); const line = width * step;
  let raw;
  try { raw = inflateSync(Buffer.concat(packed), { maxOutputLength: (line + 1) * height }); } catch (e) { cannot(e.message); }
  if (raw.length !== (line + 1) * height) cannot('lines are missing');
  const lines = Buffer.alloc(line * height);
  for (let y = 0; y < height; y += 1) {
    const from = y * (line + 1) + 1; const to = y * line; const filter = raw[from - 1];
    if (filter > 4) cannot(`filter ${filter}`);
    for (let i = 0; i < line; i += 1) {
      const a = i >= step ? lines[to + i - step] : 0; const b = y > 0 ? lines[to + i - line] : 0;
      let guess = 0;
      if (filter === 1) guess = a; else if (filter === 2) guess = b; else if (filter === 3) guess = (a + b) >> 1;
      else if (filter === 4) { const c = i >= step && y > 0 ? lines[to + i - line - step] : 0; const [pa, pb, pc] = [Math.abs(b - c), Math.abs(a - c), Math.abs(a + b - 2 * c)]; guess = pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      lines[to + i] = raw[from + i] + guess;
    }
  }
  const data = Buffer.alloc(width * height * 4); const wide = depth / 8;
  for (let p = 0; p < width * height; p += 1) {
    const at = p * step; const to = p * 4;
    if (colour === 3) { palette.copy(data, to, lines[at] * 3, lines[at] * 3 + 3); data[to + 3] = 255; } else {
      const grey = channels < 3;
      data[to] = lines[at]; data[to + 1] = lines[grey ? at : at + wide]; data[to + 2] = lines[grey ? at : at + 2 * wide];
      data[to + 3] = channels === 2 ? lines[at + wide] : channels === 4 ? lines[at + 3 * wide] : 255;
    }
  }
  return { width, height, data };
};

const chunk = (type, data) => { const body = Buffer.concat([Buffer.from(type), data]); const n = Buffer.alloc(8); n.writeUInt32BE(data.length, 0); n.writeUInt32BE(crc32(body), 4); return Buffer.concat([n.subarray(0, 4), body, n.subarray(4)]); };
export const writePicture = ({ width, height, data }) => {
  const head = Buffer.alloc(13); head.writeUInt32BE(width, 0); head.writeUInt32BE(height, 4); head.set([8, 6, 0, 0, 0], 8);
  const lines = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y += 1) data.copy(lines, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  return Buffer.concat([SIGNATURE, chunk('IHDR', head), chunk('IDAT', deflateSync(lines)), chunk('IEND', Buffer.alloc(0))]);
};

export const blank = (width, height, [r, g, b] = [255, 255, 255]) => { const data = Buffer.alloc(width * height * 4); for (let i = 0; i < data.length; i += 4) { data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255; } return { width, height, data }; };
// Draws on a picture that this module has just made, never on one it was given.
const paint = (picture, x, y, w, h, [r, g, b]) => {
  for (let j = Math.max(0, y); j < Math.min(picture.height, y + h); j += 1) for (let i = Math.max(0, x); i < Math.min(picture.width, x + w); i += 1) { const at = (j * picture.width + i) * 4; picture.data[at] = r; picture.data[at + 1] = g; picture.data[at + 2] = b; picture.data[at + 3] = 255; }
  return picture;
};
const lay = (on, picture, x, y) => { for (let j = 0; j < picture.height; j += 1) picture.data.copy(on.data, ((y + j) * on.width + x) * 4, j * picture.width * 4, (j + 1) * picture.width * 4); return on; };

// Two renderings of the same text differ by a shade at the edges of its letters: that is not a difference.
const SHADE = 16;
// What differs: the share of the pixels, and the smallest box that holds them all. What only one of the two pictures
// covers differs, and a change of size is said.
export const compare = (before, after) => {
  const width = Math.max(before.width, after.width); const height = Math.max(before.height, after.height);
  let count = 0; let [left, top, right, bottom] = [width, height, -1, -1];
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const inside = (p) => x < p.width && y < p.height;
      let differs = !(inside(before) && inside(after));
      if (!differs) { const a = (y * before.width + x) * 4; const b = (y * after.width + x) * 4; for (let c = 0; c < 4; c += 1) if (Math.abs(before.data[a + c] - after.data[b + c]) > SHADE) { differs = true; break; } }
      if (differs) { count += 1; left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = y; }
    }
  }
  return {
    percent: (100 * count) / (width * height), box: count === 0 ? null : { x: left, y: top, width: right - left + 1, height: bottom - top + 1 },
    resized: before.width !== after.width || before.height !== after.height ? `${before.width}×${before.height} became ${after.width}×${after.height}` : null,
  };
};
// In percent. Both pictures come from the same machine, minutes apart, so noise is rare: a clock's digits. A button that
// grows by 4 pixels a side is already less than half a percent of a phone's screen.
export const TOLERANCE = 0.05;
export const beyond = ({ percent, resized }, tolerance = TOLERANCE) => resized !== null || percent > tolerance;
export const sayDifference = ({ percent, box, resized }) => [
  box === null ? 'identical' : `${percent < 0.01 ? 'less than 0.01' : percent.toFixed(2)} % of the pixels differ, inside ${box.width}×${box.height} at (${box.x},${box.y})`, resized && `size: ${resized}`,
].filter(Boolean).join('; ');

// A phone's screenshot has three pixels for one point: a whole number of them becomes one, and text stays readable.
const LONGEST = 1600;
const shrink = (picture, by) => {
  if (by === 1) return picture;
  const small = blank(Math.max(1, Math.floor(picture.width / by)), Math.max(1, Math.floor(picture.height / by)));
  for (let y = 0; y < small.height; y += 1) {
    for (let x = 0; x < small.width; x += 1) {
      for (let c = 0; c < 4; c += 1) {
        let sum = 0; let n = 0;
        for (let j = y * by; j < Math.min(picture.height, (y + 1) * by); j += 1) for (let i = x * by; i < Math.min(picture.width, (x + 1) * by); i += 1) { sum += picture.data[(j * picture.width + i) * 4 + c]; n += 1; }
        small.data[(y * small.width + x) * 4 + c] = Math.round(sum / n);
      }
    }
  }
  return small;
};
const scaleOf = (...pictures) => Math.ceil(Math.max(...pictures.flatMap((p) => [p.width, p.height])) / LONGEST);
export const forModel = (picture) => shrink(picture, scaleOf(picture));

const RED = [230, 0, 40];
// Before on the left, after on the right, and what differs framed in both.
export const sideBySide = (before, after, box) => {
  const by = scaleOf(before, after); const [a, b] = [shrink(before, by), shrink(after, by)];
  const gap = 24; const sheet = blank(a.width + gap + b.width, Math.max(a.height, b.height), [128, 128, 128]);
  lay(sheet, a, 0, 0); lay(sheet, b, a.width + gap, 0);
  if (!box) return sheet;
  const [x, y, w, h] = [Math.floor(box.x / by) - 5, Math.floor(box.y / by) - 5, Math.ceil(box.width / by) + 10, Math.ceil(box.height / by) + 10];
  // The frame stays on its side of the sheet, even around something that touches the edge.
  [[0, a.width], [a.width + gap, b.width]].forEach(([from, width]) => {
    const [l, r] = [Math.max(0, x), Math.min(width, x + w)]; const [t, d] = [Math.max(0, y), Math.min(sheet.height, y + h)];
    if (r <= l) return;
    [[l, t, r - l, 3], [l, d - 3, r - l, 3], [l, t, 3, d - t], [r - 3, t, 3, d - t]].forEach(([i, j, ww, hh]) => paint(sheet, from + i, j, ww, hh, RED));
  });
  return sheet;
};

// THE MARK. A number is drawn under each picture handed to a model, and is said nowhere else. Read back, it shows that
// the picture was opened by something that sees: a model that only claims to have looked cannot guess it.
const DIGITS = ['0110100110011001100110010110', '0010011000100010001000100111', '0110100100010010010010001111', '1110000100010110000100011110', '0010011010101010111100100010', '1111100010001110000100011110', '0110100010001110100110010110', '1111000100010010001001000100', '0110100110010110100110010110', '0110100110010111000100010110'];
export const mark = (picture, number) => {
  const dot = Math.max(5, Math.round(picture.width / 100)); const digits = String(number); const wide = (digits.length * 6 + 2) * dot;
  const sheet = lay(blank(Math.max(picture.width, wide), picture.height + 11 * dot), picture, 0, 0);
  [...digits].forEach((d, n) => [...DIGITS[Number(d)]].forEach((on, i) => { if (on === '1') paint(sheet, (2 + n * 6 + (i % 4)) * dot, picture.height + (2 + Math.floor(i / 4)) * dot, dot, dot, [0, 0, 0]); }));
  return sheet;
};

// --- what the model says of them ----------------------------------------------------------------------
const map = (v) => (v !== null && typeof v === 'object' && !Array.isArray(v) ? v : {});
// Words of a model, on one line: they end in a pull request, where they mention nobody and close nothing.
const plain = (v) => String(v ?? '').replace(/[`@#<>[\]\s]+/g, ' ').trim().slice(0, 300);
export const readLooks = (output, pictures) => {
  let said = {};
  try { said = map(JSON.parse(lastVerdict(output))); } catch { /* no verdict: nothing was looked at */ }
  const numbers = map(said.looked); const judged = map(said.differences);
  return {
    opened: pictures.filter((p) => Object.hasOwn(numbers, p.name) && String(numbers[p.name]).trim() === String(p.mark)).map((p) => p.name),
    differences: Object.fromEntries(Object.entries(judged).map(([k, v]) => [k, { intended: map(v).intended, why: plain(map(v).why) }])),
  };
};

// One line on whether anybody looked. It never says that the screen is right: the criteria do.
export const lookFinding = (platform, sees, pictures, opened) => ({
  criterion: `the ${platform} screen was looked at, not only its names and positions`,
  ...(!sees ? { state: 'unverifiable', seen: 'vision unavailable: the model of this step cannot see pictures' }
    : opened.length > 0 ? { state: 'proven', seen: `${opened.length} of ${pictures.length} pictures opened, their numbers read back` }
      : { state: 'unverifiable', seen: pictures.length === 0 ? 'the model took no picture' : `the model was given ${pictures.length} picture(s) and read back the number of none` }),
});
// A difference is a question, answered by whoever opened the pictures. Anything less than an answer leaves it to a human.
export const differenceFinding = (shot, { sees, opened, differences }) => {
  const criterion = `${shot.platform}, "${shot.name}": compared with the base branch`;
  const as = (state, more) => ({ criterion, state, seen: [shot.said, more].filter(Boolean).join('. ') });
  if (shot.said === undefined) return { criterion, state: 'unverifiable', seen: shot.why };
  if (!shot.beyond) return as('proven', shot.exact ? '' : `Within the tolerance of ${shot.tolerance} %`);
  const answer = Object.hasOwn(differences, shot.name) ? differences[shot.name] : {};
  if (!sees) return as('unverifiable', 'Nobody has judged it: the model of this step cannot see pictures');
  if (!opened.includes(shot.picture)) return as('unverifiable', 'Nobody has judged it: the model did not open the two pictures');
  if (typeof answer.intended !== 'boolean' || answer.why === '') return as('unverifiable', 'The model did not say whether the task asks for it');
  return as(answer.intended ? 'proven' : 'false', `${answer.intended ? 'Asked for by the task' : 'Not asked for'}: ${answer.why}`);
};
