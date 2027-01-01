// SOUND AND PICTURES, measured and assembled by ffmpeg.
//
// Every argument is a number, a name Peer chose or an absolute path. No word written by a model reaches a filter.

import { spawnSync } from 'node:child_process';
import { readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { crc32 } from 'node:zlib';
import { hostFailure, stop } from './config.mjs';
import { run } from './host.mjs';
import { formatOf } from './rules.mjs';

const HOUR = 3_600_000;
// Read by people and by programs: the second half is the IPTC term for media made by a trained model.
export const MARK = 'AI-generated content. digitalSourceType=http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia';

export const needFfmpeg = () => ['ffmpeg', 'ffprobe'].forEach((p) => { if (run(p, ['-version']).code !== 0) stop(`${p} is missing: brew install ffmpeg`); });
// A program somebody stopped says nothing of the file it was reading. ffmpeg catches SIGINT and SIGTERM and ends with 255, or 123 when they insist;
// a shell adds the number of the signal to 128.
const STOPPED = [123, 129, 130, 137, 143, 255];
const child = (cmd, args, { cwd, encoding = 'utf8' } = {}) => {
  const r = spawnSync(cmd, args, { cwd, encoding, timeout: HOUR, maxBuffer: 256 * 1024 * 1024 });
  if (r.error || r.signal || STOPPED.includes(r.status)) hostFailure(`${cmd} was stopped before its end (${r.error?.message ?? r.signal ?? `code ${r.status}`}): nothing is concluded from it. Run the same command again`);
  return { code: r.status, output: encoding === 'buffer' ? String(r.stderr) : `${r.stdout}${r.stderr}`, raw: r.stdout };
};
export const ffmpeg = (args, { cwd } = {}) => {
  const r = child('ffmpeg', ['-hide_banner', '-nostdin', '-v', 'error', '-y', ...args], { cwd });
  if (r.code !== 0) hostFailure(`ffmpeg: ${r.output.trim().slice(-800)}`);
};

// --- reading what ffmpeg says ------------------------------------------------------------------------
const num = (s) => (s !== undefined && /^[-+]?[\d.]+$/.test(s) ? Number(s) : null);
const all = (text, pattern) => [...text.matchAll(pattern)].map((m) => m.slice(1).map(Number));
export const readProbe = (json) => {
  const { streams = [], format = {} } = JSON.parse(json);
  const video = streams.find((s) => s.codec_type === 'video'); const audio = streams.find((s) => s.codec_type === 'audio');
  const [a, b] = (video?.avg_frame_rate ?? '0/1').split('/').map(Number);
  const tags = [format.tags, ...streams.map((s) => s.tags)].flatMap((t) => Object.values(t ?? {}));
  const total = num(format.duration) ?? 0; const frames = num(video?.nb_read_frames);
  return {
    seconds: total, subtitles: streams.filter((s) => s.codec_type === 'subtitle').length, marked: tags.some((t) => String(t).includes('trainedAlgorithmicMedia')),
    video: video ? { width: video.width, height: video.height, fps: b > 0 ? Number((a / b).toFixed(3)) : 0, seconds: frames && a > 0 && b > 0 ? Number(((frames * b) / a).toFixed(3)) : num(video.duration) ?? 0 } : null,
    audio: audio ? { rate: Number(audio.sample_rate), channels: audio.channels, seconds: num(audio.duration) ?? total } : null,
  };
};
// A silence, or a still picture, that lasts until the end has no end line in some versions.
const spans = (text, start, end, total) => {
  const from = all(text, start).map(([t]) => Math.max(0, t)); const to = all(text, end).map(([t]) => t);
  return from.map((t, i) => ({ start: t, seconds: Math.max(0, (to[i] ?? total) - t) }));
};
export const readBlack = (text) => all(text, /black_start:([\d.]+) black_end:[\d.]+ black_duration:([\d.]+)/g).map(([start, seconds]) => ({ start, seconds }));
export const readFrozen = (text, total) => spans(text, /freeze_start: (-?[\d.]+)/g, /freeze_end: ([\d.]+)/g, total);
export const readSilence = (text, total) => spans(text, /silence_start: (-?[\d.e-]+)/g, /silence_end: ([\d.]+)/g, total);
export const readLevels = (text) => {
  const last = (pattern) => num([...text.matchAll(pattern)].at(-1)?.[1]);
  const loudness = last(/\bI:\s+(\S+) LUFS/g); const samples = last(/Number of samples: (\S+)/g);
  return {
    // -70 is what the meter shows when it never heard anything loud enough to measure.
    loudness: loudness === null || loudness <= -70 ? null : loudness, peak: last(/\bPeak:\s+(\S+) dBFS/g), top: last(/Peak level dB: (\S+)/g),
    flat: last(/Flat factor: (\S+)/g) ?? 0, peaks: samples ? (last(/[^s] Peak count: (\S+)/g) ?? 0) / samples : 0,
  };
};

// Changes with the way of measuring: a measure kept from an older way is made again.
export const MEASURED = 2;
// A picture is opened by what it holds. By its name, ffmpeg would read %d as a series of pictures, and a jpg called .png as a broken png.
const PICTURES = { png: 'png_pipe', jpg: 'jpeg_pipe', webp: 'webp_pipe' }; const FILMS = { mp4: 'mov', webm: 'matroska' };
// A file that a model may have written names its reader too: left to guess, ffmpeg would take a list of addresses for a film, and open them.
export const readerOf = (bytes) => PICTURES[formatOf(bytes)] ?? FILMS[formatOf(bytes)] ?? null;
const PLAYED = { ...FILMS, m4a: 'mov', mp3: 'mp3', wav: 'wav', flac: 'flac', ogg: 'ogg' }; export const soundReaderOf = (bytes) => PLAYED[formatOf(bytes)] ?? null;
export const opening = (format) => (PICTURES[format] ? ['-f', PICTURES[format]] : []);
// The null output complains about uneven timestamps, and ffmpeg 6 about the end of every Opus sound: neither says anything of
// the file. A sound that is really damaged also ends ffmpeg with a code.
export const damageIn = (output) => output.split('\n').filter((l) => l.trim() && !/^\[null @/.test(l) && !/^\[opus @ \S+\] Error parsing Opus packet header\.\s*$/.test(l)).join('\n');
export const measure = (file) => {
  const bytes = readFileSync(file); const picture = PICTURES[formatOf(bytes)]; const opened = opening(formatOf(bytes));
  const info = child('ffprobe', ['-v', 'error', '-count_frames', '-show_streams', '-show_format', '-of', 'json', ...opened, file]);
  const nothing = { by: MEASURED, errors: '', seconds: 0, video: null, audio: null, subtitles: 0, marked: false, black: [], frozen: [], silence: [], loudness: null, peak: null, top: null, flat: 0, peaks: 0 };
  let probe;
  try { probe = readProbe(info.raw); } catch { return { ...nothing, errors: 'not a readable file' }; }
  if (!probe.video && !probe.audio) return { ...nothing, errors: info.output.trim().slice(-300) || 'neither picture nor sound' };
  // -xerror: the first damaged packet is a failure, not a warning.
  const read = child('ffmpeg', ['-hide_banner', '-nostdin', '-v', 'error', '-xerror', ...opened, '-i', file, '-map', '0:v?', '-map', '0:a?', '-f', 'null', '-']);
  const said = damageIn(read.output);
  const errors = read.code !== 0 || said !== '' ? said.slice(-300) || `ffmpeg ended with code ${read.code}` : '';
  if (errors) return { ...nothing, ...probe, errors };
  if (picture) return { ...nothing, ...probe, seconds: 0, marked: pictureMarked(bytes) };
  const seen = child('ffmpeg', ['-hide_banner', '-nostdin', '-nostats', '-v', 'info', '-i', file,
    ...(probe.video ? ['-map', '0:v:0', '-vf', 'blackdetect=d=0.4:pix_th=0.10,freezedetect=n=-60dB:d=0.5'] : []),
    ...(probe.audio ? ['-map', '0:a:0', '-af', 'silencedetect=n=-50dB:d=0.4,ebur128=peak=true:framelog=verbose,astats=measure_perchannel=none'] : []),
    '-f', 'null', '-']);
  if (seen.code !== 0) hostFailure(`ffmpeg cannot measure ${file}: ${seen.output.trim().slice(-600)}`);
  const text = seen.output;
  return { ...nothing, ...probe, black: readBlack(text), frozen: readFrozen(text, probe.video?.seconds ?? 0), silence: readSilence(text, probe.seconds), ...(probe.audio ? readLevels(text) : {}) };
};

// The samples of a sound, in one channel at a low rate: what the estimates of tempo and key read.
export const samplesOf = (file, rate) => {
  const r = child('ffmpeg', ['-hide_banner', '-nostdin', '-v', 'error', '-i', file, '-map', '0:a:0', '-ac', '1', '-ar', String(rate), '-f', 'f32le', '-'], { encoding: 'buffer' });
  if (r.code !== 0) hostFailure(`ffmpeg cannot read the sound of ${file}: ${r.output.trim().slice(-600)}`);
  // Copied: the buffer of a process may start anywhere in the memory, and four bytes make a sample.
  return new Float32Array(Uint8Array.from(r.raw).buffer, 0, Math.floor(r.raw.length / 4));
};

// --- the mark ---------------------------------------------------------------------------------------
// The pieces a picture is made of, without its points and without its C2PA manifest, which holds the same term: a
// signature is another layer, and must not pass for this one.
const TERM = 'trainedAlgorithmicMedia';
const piecesOf = (b) => {
  const format = formatOf(b); const found = [];
  if (format === 'png') for (let at = 8; at + 12 <= b.length;) { const size = b.readUInt32BE(at); found.push([b.toString('latin1', at + 4, at + 8), b.subarray(at + 8, at + 8 + size)]); at += 12 + size; }
  if (format === 'webp') for (let at = 12; at + 8 <= b.length;) { const size = b.readUInt32LE(at + 4); found.push([b.toString('latin1', at, at + 4), b.subarray(at + 8, at + 8 + size)]); at += 8 + size + (size % 2); }
  if (format === 'jpg') for (let at = 2; at + 4 <= b.length && b[at] === 0xff && b[at + 1] !== 0xda;) { const size = b.readUInt16BE(at + 2); found.push([b[at + 1] === 0xeb ? 'C2PA' : 'jpg', b.subarray(at + 4, at + 2 + size)]); at += 2 + Math.max(2, size); }
  return found.filter(([type]) => !['IDAT', 'caBX', 'C2PA', 'VP8 ', 'VP8L'].includes(type));
};
export const pictureMarked = (bytes) => piecesOf(bytes).some(([, data]) => data.includes(TERM));
export const isMarked = (file) => {
  const bytes = readFileSync(file);
  if (PICTURES[formatOf(bytes)]) return pictureMarked(bytes);
  try { return readProbe(child('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', file]).raw).marked; } catch (e) { if (e instanceof SyntaxError) return false; throw e; }
};
// What a file is made of, without decoding it.
export const streamsOf = (file) => { const { video, audio } = readProbe(child('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', ...opening(formatOf(readFileSync(file))), file]).raw); return { video: Boolean(video), audio: Boolean(audio) }; };
// Pictures get it by hand: ffmpeg would encode them again.
export const markPicture = (bytes, text = MARK) => {
  const words = Buffer.from(text, 'latin1');
  if (formatOf(bytes) === 'png') {
    const body = Buffer.concat([Buffer.from('tEXtComment\0', 'latin1'), words]);
    const size = Buffer.alloc(4); size.writeUInt32BE(body.length - 4); const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body) >>> 0);
    // After the signature and the header, which is always 25 bytes.
    return Buffer.concat([bytes.subarray(0, 33), size, body, crc, bytes.subarray(33)]);
  }
  if (formatOf(bytes) === 'jpg') { const head = Buffer.from([0xff, 0xfe, 0, 0]); head.writeUInt16BE(words.length + 2, 2); return Buffer.concat([bytes.subarray(0, 2), head, words, bytes.subarray(2)]); }
  return null;
};
// A file that cannot carry the mark stays as it was, and the report says so.
export const mark = (file) => {
  const bytes = readFileSync(file);
  if (['png', 'jpg', 'webp'].includes(formatOf(bytes))) { const marked = markPicture(bytes); if (marked) writeFileSync(file, marked); return; }
  const next = `${file}.marked${extname(file)}`;
  try {
    const r = child('ffmpeg', ['-hide_banner', '-nostdin', '-v', 'error', '-y', '-i', file, '-map', '0', '-c', 'copy', '-metadata', `comment=${MARK}`, next]);
    if (r.code === 0) renameSync(next, file);
  } finally { rmSync(next, { force: true }); }
};

// Three pictures of a shot, near its start, in its middle and near its end, small enough for a model to read them fast.
export const threePictures = (clip, length, folder) => [0.1, 0.5, 0.9].map((part, i) => {
  const out = join(folder, `seen-${i}.jpg`);
  ffmpeg(['-ss', (length * part).toFixed(3), '-i', clip, '-map', '0:v:0', '-vf', "scale='min(768,iw)':-2", '-frames:v', '1', '-c:v', 'mjpeg', '-q:v', '3', out]);
  return readFileSync(out);
});
// The key pictures of a film on one sheet, in the order of the shots: from left to right, then down.
export const contactSheet = (files, { width, height }, out) => {
  const [w, h] = [480, Math.max(2, Math.round((480 * height) / width / 2) * 2)]; const columns = Math.min(4, files.length);
  ffmpeg([...files.flatMap((f) => [...opening(formatOf(readFileSync(f))), '-i', f]), '-filter_complex',
    `${files.map((_, i) => `[${i}:v:0]trim=end_frame=1,scale=${w}:${h}:force_original_aspect_ratio=decrease,pad=${w}:${h}:-1:-1,setsar=1,fps=25,format=yuvj420p[p${i}]`).join(';')};${files.map((_, i) => `[p${i}]`).join('')}concat=n=${files.length}:v=1:a=0,tile=${columns}x${Math.ceil(files.length / columns)}:margin=8:padding=8[sheet]`,
    '-map', '[sheet]', '-frames:v', '1', '-c:v', 'mjpeg', '-q:v', '3', out]);
};

// --- the edit ---------------------------------------------------------------------------------------
export const concatList = (files) => files.map((f) => `file '${f.replaceAll("'", "'\\''")}'\n`).join('');

// The pictures a file really holds, decoded one by one.
const framesOf = (file) => Number(child('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-count_frames', '-show_entries', 'stream=nb_read_frames', '-of', 'csv=p=0', file]).raw.trim());
const conform = (clip, frames, { width, height, fps }, out) => ffmpeg(['-i', clip, '-map', '0:v:0', '-vf',
  `scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height},setsar=1,fps=${fps},tpad=stop_mode=clone:stop_duration=1,format=yuv420p`,
  '-frames:v', String(frames), '-c:v', 'libx264', '-crf', '17', '-an', '-map_metadata', '-1', out]);

const gain = (level, target) => (level === null || level === undefined ? 0 : Math.max(-30, Math.min(30, target - level))).toFixed(2);
// The music steps back while someone speaks: the voices themselves press it down.
export const mixGraph = ({ total, voices, sounds, music }) => {
  const t = total.toFixed(3); const even = 'aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo';
  const placed = (x, i, target, name) => `[${i}:a:0]${even},atrim=end=${x.seconds.toFixed(3)},volume=${gain(x.loudness, target)}dB,adelay=${Math.round(x.start * 1000)}:all=1[${name}${i}]`;
  const group = (list, first, target, name) => (list.length === 0 ? [] : [
    ...list.map((x, i) => placed(x, first + i, target, name)),
    `${list.map((_, i) => `[${name}${first + i}]`).join('')}amix=inputs=${list.length}:normalize=0:duration=longest,apad,atrim=end=${t}[${name}]`,
  ]);
  const parts = [...group(voices, 0, -16, 'voice'), ...group(sounds, voices.length, -26, 'sound')];
  const outs = [...(voices.length > 0 ? ['voice'] : []), ...(sounds.length > 0 ? ['sound'] : [])];
  if (music) {
    parts.push(`[${voices.length + sounds.length}:a:0]${even},atrim=end=${t},volume=${gain(music.loudness, -20)}dB,apad,atrim=end=${t},afade=t=out:st=${Math.max(0, total - 1.5).toFixed(3)}:d=1.5[bed]`);
    if (voices.length > 0) { parts.push('[voice]asplit=2[said][key]', '[bed][key]sidechaincompress=threshold=0.02:ratio=8:attack=20:release=500[ducked]'); outs[0] = 'said'; }
    outs.push(voices.length > 0 ? 'ducked' : 'bed');
  }
  if (outs.length === 0) return `anullsrc=r=48000:cl=stereo,atrim=end=${t}[mix]`;
  return [...parts, `${outs.map((o) => `[${o}]`).join('')}amix=inputs=${outs.length}:normalize=0:duration=longest,atrim=end=${t}[mix]`].join(';');
};

// One gain for the whole piece, then a limiter for the peaks: the dynamics of the music stay. Measured again after each pass.
// The limiter never takes more than 9 dB: a sound made of short peaks stays quieter than asked rather than crushed.
const normalise = (from, to, target) => {
  let level = measure(from);
  if (level.loudness === null) { ffmpeg(['-i', from, '-ar', '48000', '-c:a', 'pcm_s24le', to]); return; }
  const most = 9 - 2 - (level.peak ?? -2);
  let up = Math.min(most, target - level.loudness);
  for (let pass = 0; pass < 4; pass += 1) {
    ffmpeg(['-i', from, '-map', '0:a:0', '-af', `aresample=192000,volume=${up.toFixed(2)}dB,alimiter=limit=0.794:level=0:attack=2:release=60,aresample=48000`, '-c:a', 'pcm_s24le', '-map_metadata', '-1', to]);
    level = measure(to);
    if (level.loudness === null || Math.abs(level.loudness - target) <= 0.3 || (up === most && level.loudness < target)) return;
    up = Math.min(most, up + target - level.loudness);
  }
};

const THREE = { en: 'eng', fr: 'fra', es: 'spa', de: 'deu', it: 'ita', pt: 'por', nl: 'nld', ja: 'jpn', zh: 'zho', ko: 'kor', ru: 'rus', ar: 'ara' };
export const editFilm = ({ clips, cuts, format, voices, sounds, music, subtitles, title, language, loudness }, folder, out) => {
  clips.forEach((c, i) => {
    const cut = join(folder, `cut-${i}.mp4`); conform(c, cuts[i].frames, format, cut);
    // One picture missing, and every shot after this one would play before its sound.
    const held = framesOf(cut);
    if (held !== cuts[i].frames) stop(`shot ${i + 1}: its video gives ${held} pictures of the ${cuts[i].frames} the film needs: ${c}`);
  });
  writeFileSync(join(folder, 'cuts.txt'), concatList(clips.map((_, i) => `cut-${i}.mp4`)));
  ffmpeg(['-f', 'concat', '-safe', '1', '-i', 'cuts.txt', '-c', 'copy', 'pictures.mp4'], { cwd: folder });
  const heard = [...voices, ...sounds, ...(music ? [music] : [])];
  const total = cuts.reduce((t, c) => t + c.seconds, 0);
  ffmpeg([...heard.flatMap((x) => ['-i', x.file]), '-filter_complex', mixGraph({ total, voices, sounds, music }), '-map', '[mix]', '-c:a', 'pcm_f32le', join(folder, 'mix.wav')]);
  normalise(join(folder, 'mix.wav'), join(folder, 'sound.wav'), loudness);
  if (subtitles) writeFileSync(join(folder, 'film.srt'), subtitles);
  ffmpeg(['-i', join(folder, 'pictures.mp4'), '-i', join(folder, 'sound.wav'), ...(subtitles ? ['-i', join(folder, 'film.srt')] : []),
    '-map', '0:v:0', '-map', '1:a:0', ...(subtitles ? ['-map', '2:s:0', '-c:s', 'mov_text', '-metadata:s:s:0', `language=${THREE[language] ?? 'und'}`] : []),
    '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-metadata:s:a:0', `language=${THREE[language] ?? 'und'}`,
    '-metadata', `title=${title}`, '-metadata', `comment=${MARK}`, '-movflags', '+faststart', out]);
};
export const masterTrack = ({ take, title, loudness }, folder, out) => {
  normalise(take, join(folder, 'master.wav'), loudness);
  ffmpeg(['-i', join(folder, 'master.wav'), '-c:a', 'flac', '-metadata', `title=${title}`, '-metadata', `comment=${MARK}`, out]);
};
