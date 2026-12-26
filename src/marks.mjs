// THE LAYERS OF A MARK: what a file still says about itself once somebody has copied, cut or compressed it.
//
//   metadata     the IPTC term, written by Peer (media.mjs). Any site that rewrites the file removes it
//   watermark    hidden in the sound or in the picture by a program of the catalogue, to survive a compression
//   signature    a C2PA manifest, signed by a program of the catalogue. It breaks as soon as one byte changes
//
// Peer looks for each layer again in the file it has just written, and only says that a layer is there once found.
// A program that is missing or that fails is said: silence never means that a file was checked.

import { randomBytes } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { hostFailure, HOME, stop } from './config.mjs';
import { APP, onHost, run, say } from './host.mjs';
import { settings } from './make.mjs';
import { ffmpeg, isMarked, mark, needFfmpeg, opening, streamsOf } from './media.mjs';
import { fill, formatOf, placeholdersIn, rate, toRegExp, visible } from './rules.mjs';

export const marksOf = (all) => [all.use.mark ?? []].flat().map((name) => ({ name, ...all.models[name] }));
const scratch = async (work) => {
  mkdirSync(join(HOME, 'made'), { recursive: true });
  const folder = mkdtempSync(join(HOME, 'made', 'mark-'));
  try { return await work(folder); } finally { rmSync(folder, { recursive: true, force: true }); }
};

// --- the key of this machine --------------------------------------------------------------------------
// C2PA refuses a certificate that signs itself, so a first key signs the second and is then thrown away: nothing else
// can ever be signed in its name. openssl makes both. No authority knows them, which every report says.
const CERTIFICATE = ({ serial }) => `[req]
distinguished_name = name
prompt = no
[name]
O = Peer, a key no authority knows
CN = Peer on one machine, ${serial.slice(0, 8)}
[root]
basicConstraints = critical, CA:TRUE
keyUsage = critical, keyCertSign
subjectKeyIdentifier = hash
[leaf]
basicConstraints = critical, CA:FALSE
keyUsage = critical, digitalSignature
extendedKeyUsage = emailProtection
subjectKeyIdentifier = hash
authorityKeyIdentifier = keyid
`;
export const signingKey = () => {
  const folder = join(HOME, 'signing'); const [key, certificate] = ['key.pem', 'certificate.pem'].map((f) => join(folder, f));
  if (existsSync(key) && existsSync(certificate)) return { signing_key: key, signing_certificate: certificate };
  const next = `${folder}.${process.pid}`; const at = (f) => join(next, f);
  rmSync(next, { recursive: true, force: true }); mkdirSync(next, { recursive: true, mode: 0o700 });
  const openssl = (...args) => { const r = run('openssl', args, { cwd: next }); if (r.code !== 0) hostFailure(`openssl made no key to sign with: ${r.output.trim().slice(-400)}`); };
  try {
    const serial = () => `0x01${randomBytes(15).toString('hex')}`;
    const name = randomBytes(4).toString('hex');
    ['root', 'leaf'].forEach((who) => {
      writeFileSync(at(`${who}.conf`), CERTIFICATE({ serial: `${name}${who}` }).replace('CN = Peer on one machine', `CN = Peer on one machine, ${who}`));
      openssl('ecparam', '-name', 'prime256v1', '-genkey', '-noout', '-out', `${who}.ec`);
      openssl('pkcs8', '-topk8', '-nocrypt', '-in', `${who}.ec`, '-out', `${who}.key`);
    });
    openssl('req', '-x509', '-new', '-sha256', '-key', 'root.key', '-config', 'root.conf', '-extensions', 'root', '-days', '3650', '-set_serial', serial(), '-out', 'root.pem');
    openssl('req', '-new', '-sha256', '-key', 'leaf.key', '-config', 'leaf.conf', '-out', 'leaf.csr');
    openssl('x509', '-req', '-sha256', '-in', 'leaf.csr', '-CA', 'root.pem', '-CAkey', 'root.key', '-set_serial', serial(), '-extfile', 'leaf.conf', '-extensions', 'leaf', '-days', '3649', '-out', 'leaf.pem');
    mkdirSync(folder, { recursive: true, mode: 0o700 });
    writeFileSync(key, readFileSync(at('leaf.key')), { mode: 0o600 });
    writeFileSync(certificate, readFileSync(at('leaf.pem')));
  } finally { rmSync(next, { recursive: true, force: true }); }
  say(`a key to sign with was made for this machine: ${key}`);
  return { signing_key: key, signing_certificate: certificate };
};

// --- calling a program of the catalogue ---------------------------------------------------------------
const call = async (model, which, { file, out }, folder, minutes) => {
  const named = [model.run, model.find, model.config].flatMap((t) => placeholdersIn(t ?? ''));
  const values = { file, model: model.model ?? '', programs: join(APP, 'marks'), config: join(folder, 'mark.json'), ...(out ? { out } : {}), ...(named.some((n) => n.startsWith('signing_')) && which === 'run' ? signingKey() : {}) };
  const text = (template, options) => { try { return fill(template, options ? Object.fromEntries(Object.entries(values).map(([k, v]) => [k, JSON.stringify(v)])) : values, options); } catch (e) { return stop(`models.${model.name}: ${e.message}`); } };
  if (which === 'run' && model.config) writeFileSync(values.config, text(model.config, { quoted: false }), { mode: 0o600 });
  const r = await onHost(text(model[which]), { cwd: folder, minutes });
  return { ...r, missing: r.code === 127 };
};
const installs = (model) => (model.install ? `\nInstall it: ${model.install}` : '');
// Said before hours of work, not after: the program each mark starts with is there.
export const needMarks = async (all) => {
  for (const model of marksOf(all)) {
    const r = await onHost(`command -v ${model.run.trim().split(/\s+/)[0]}`, { cwd: HOME, minutes: 1 });
    if (r.code !== 0) stop(`use.mark: ${model.name} is chosen and its program is missing.${installs(model)}\nOr go on without this layer: peer config set use.mark '[…]'`);
  }
};

// What one program says of one file. An answer that fits none of its patterns proves nothing.
const TELL = {
  signature: {
    found: 'a signature is there, and the file has not changed since. It says that a trained model made it, not who signed',
    absent: 'no signature', broken: 'the file was changed after it was signed, or its signature is not valid', other: 'a signature that does not say a trained model made the file',
  },
  watermark: { found: 'the watermark Peer puts is there', absent: 'no watermark', other: 'a watermark that is not the one Peer puts', broken: 'a damaged watermark' },
};
export const readAnswer = (model, { code, output, missing }) => {
  if (missing) return { state: 'not checked', detail: `its program is missing.${installs(model)}` };
  const says = (k) => model.answers[k] !== undefined && toRegExp(model.answers[k]).test(output);
  const state = code === 0 && says('found') ? 'found' : ['broken', 'other', 'absent'].find(says);
  return state ? { state, detail: TELL[model.layer][state] } : { state: 'not checked', detail: `its program gave no answer Peer can read (code ${code}): ${visible(output.trim().slice(-300))}` };
};

// --- what a program can read --------------------------------------------------------------------------
// A watermark lives in one stream, given alone in the one form its program takes. A signature covers the whole file.
const PICTURES = ['png', 'jpg', 'webp']; const SOUNDS = ['wav', 'flac', 'mp3', 'm4a', 'ogg'];
const streamFor = (model, format, streams) => {
  if (PICTURES.includes(format)) return model.takes.includes('png') ? { where: 'picture', form: 'png' } : null;
  if (model.takes.includes('mp4') && streams.video) return { where: 'pictures', form: 'mp4' };
  if (model.takes.includes('wav') && streams.audio) return { where: 'sound', form: 'wav' };
  return null;
};
const COPY = { png: ['-frames:v', '1'], wav: ['-map', '0:a:0', '-c:a', 'pcm_s24le'], mp4: ['-map', '0:v:0', '-c', 'copy'] };
const take = (file, format, { form }, out) => (format === form && form !== 'mp4' ? copyFileSync(file, out) : ffmpeg([...opening(format), '-i', file, ...COPY[form], out]));
// How each file is written again around a marked stream. Another form is left as it is, and said.
const AGAIN = { png: ['-c:v', 'png', '-frames:v', '1'], jpg: ['-c:v', 'mjpeg', '-q:v', '2', '-frames:v', '1'], wav: ['-c:a', 'pcm_s24le'], flac: ['-c:a', 'flac'], mp3: ['-c:a', 'libmp3lame', '-b:a', '320k'], m4a: ['-c:a', 'aac', '-b:a', '256k'], mp4: ['-c', 'copy', '-c:a', 'aac', '-b:a', '192k'] };
const rebuild = (file, format, streams, marked, out) => {
  if (PICTURES.includes(format)) { ffmpeg([...opening('png'), '-i', marked.picture, ...AGAIN[format], out]); return; }
  const from = [file, marked.pictures, marked.sound].filter(Boolean); const at = (f) => from.indexOf(f ?? file);
  ffmpeg([...from.flatMap((f) => ['-i', f]), ...(streams.video ? ['-map', `${at(marked.pictures)}:v:0`] : []), ...(streams.audio ? ['-map', `${at(marked.sound)}:a:0`] : []), ...(format === 'mp4' ? ['-map', '0:s?'] : []),
    '-map_metadata', '0', ...(streams.audio ? ['-map_metadata:s:a:0', '0:s:a:0'] : []), ...(streams.audio && !marked.sound ? ['-c', 'copy'] : AGAIN[format]), ...(format === 'mp4' ? ['-movflags', '+faststart'] : []), out]);
};
const known = (file) => { const format = formatOf(readFileSync(file)); return AGAIN[format] || PICTURES.includes(format) || SOUNDS.includes(format) || format === 'webm' ? format : null; };

const look = async (model, file, format, streams, folder, minutes) => {
  const label = { layer: model.layer, name: model.name };
  if (model.layer === 'signature') {
    if (!model.takes.includes(format)) return { ...label, state: 'not checked', detail: `this program is not used on .${format} files` };
    return { ...label, ...readAnswer(model, await call(model, 'find', { file }, folder, minutes)) };
  }
  const stream = streamFor(model, format, streams);
  if (!stream) return null;
  const alone = join(folder, `look.${stream.form}`);
  rmSync(alone, { force: true }); take(file, format, stream, alone);
  return { ...label, where: stream.where, ...readAnswer(model, await call(model, 'find', { file: alone }, folder, minutes)) };
};

// --- putting them -------------------------------------------------------------------------------------
// `source` gives the sound before its last compression, when there is one: it is then compressed once, not twice.
export const putMarks = async (file, { all = settings(), sound } = {}) => {
  const minutes = all.limits.make_minutes; const chosen = marksOf(all);
  if (chosen.length === 0) { mark(file); return []; }
  const format = known(file);
  if (!format) return chosen.map(({ layer, name }) => ({ layer, name, state: 'absent', detail: 'no program marks this kind of file' }));
  return scratch(async (folder) => {
    const streams = streamsOf(file); const marked = {}; const left = [];
    const failed = (model, r) => stop(`${model.name} did not mark the file (code ${r.code}): ${visible(r.output.trim().slice(-800))}${r.missing ? installs(model) : ''}`);
    for (const [i, model] of chosen.filter((m) => m.layer === 'watermark').entries()) {
      const stream = streamFor(model, format, streams);
      if (!stream) continue;
      if (!AGAIN[format]) { left.push({ layer: model.layer, name: model.name, where: stream.where, state: 'absent', detail: `Peer does not write .${format} again to hold it` }); continue; }
      const from = join(folder, `from-${i}.${stream.form}`); const out = join(folder, `to-${i}.${stream.form}`);
      if (marked[stream.where]) copyFileSync(marked[stream.where], from); else if (stream.where === 'sound' && sound) copyFileSync(sound, from); else take(file, format, stream, from);
      say(`a watermark in the ${stream.where}, with ${model.name}`);
      const r = await call(model, 'run', { file: from, out }, folder, minutes);
      if (r.code !== 0 || !existsSync(out) || formatOf(readFileSync(out)) !== stream.form) failed(model, r);
      marked[stream.where] = out;
    }
    if (Object.keys(marked).length > 0) { const next = join(folder, `whole.${format}`); rebuild(file, format, streams, marked, next); copyFileSync(next, file); }
    mark(file);
    // Last of all: whatever changes a signed file breaks its signature.
    for (const model of chosen.filter((m) => m.layer === 'signature' && m.takes.includes(format))) {
      const from = join(folder, `unsigned.${format}`); const out = join(folder, `signed.${format}`);
      copyFileSync(file, from); rmSync(out, { force: true });
      const r = await call(model, 'run', { file: from, out }, folder, minutes);
      if (r.code !== 0 || !existsSync(out) || formatOf(readFileSync(out)) !== format) failed(model, r);
      copyFileSync(out, file);
    }
    const seen = [];
    const whole = join(folder, `seen.${format}`); copyFileSync(file, whole);
    for (const model of chosen) if (!left.some((l) => l.name === model.name)) { const found = await look(model, whole, format, streams, folder, minutes); if (found) seen.push(found); }
    return [...left, ...seen];
  });
};
// One line of a report for each layer. A layer that was put and is not found again is not claimed, and blocks nothing.
export const layerChecks = (layers) => layers.map((l) => ({ name: `${l.layer}, ${l.name}${l.where ? `, ${l.where}` : ''}`, state: l.state === 'found' ? 'passed' : 'note', detail: l.state === 'found' ? l.detail : `not in this file: ${l.detail}` }));

// --- peer mark check ----------------------------------------------------------------------------------
const plainFile = (file) => { if (!file || !statSync(file, { throwIfNoEntry: false })?.isFile()) stop(`no file ${file ?? ''}`); return file; };
// Copied under a name of Peer's own, by what it holds: a name such as %d.png means a series of pictures to ffmpeg.
const inScratch = (file, work) => scratch(async (folder) => {
  const format = known(plainFile(file)) ?? stop(`${file} is neither a picture, a sound nor a video that Peer can read`);
  const copy = join(folder, `file.${format}`); copyFileSync(file, copy);
  return work({ folder, copy, format });
});
export const readMarks = (file, all = settings()) => inScratch(file, async ({ folder, copy, format }) => {
  const streams = streamsOf(copy); const layers = [{ layer: 'metadata', name: 'IPTC term', ...(isMarked(copy) ? { state: 'found', detail: 'the metadata says that a trained model made it' } : { state: 'absent', detail: 'the metadata does not say it' }) }];
  for (const model of marksOf(all)) { const found = await look(model, copy, format, streams, folder, all.limits.make_minutes); if (found) layers.push(found); }
  return layers;
});
export const checkMarks = async (file) => {
  needFfmpeg();
  const all = settings(); const layers = await readMarks(file, all);
  layers.forEach((l) => console.log(`${l.state.padEnd(12)} ${l.layer}, ${l.name}${l.where ? ` (${l.where})` : ''}: ${l.detail}`));
  ['watermark', 'signature'].filter((k) => !layers.some((l) => l.layer === k)).forEach((k) => console.log(`${'not checked'.padEnd(12)} ${k}: ${marksOf(all).some((m) => m.layer === k) ? 'no program chosen in use.mark reads this kind of file' : 'no program is chosen for it in use.mark: peer models'}`));
  console.log('\nA file that holds no layer may still be made by a model: each of them can be removed.');
};

// --- peer mark test -----------------------------------------------------------------------------------
// A watermark is worth what is left of it after the usual compression, and what it never sees where there is none.
const SQUEEZE = {
  picture: ['jpg', ['-c:v', 'mjpeg', '-q:v', '5', '-frames:v', '1']], sound: ['mp3', ['-map', '0:a:0', '-c:a', 'libmp3lame', '-b:a', '128k']],
  film: ['mp4', ['-map', '0:v:0', '-map', '0:a:0?', '-c:v', 'libx264', '-crf', '28', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k']],
};
export const testMarks = async (files) => {
  if (files.length === 0) stop('usage: peer mark test <file>... : pictures, sounds and videos of yours that Peer did not make');
  needFfmpeg();
  const all = settings(); const marks = marksOf(all).filter((m) => m.layer === 'watermark'); const tally = {};
  if (marks.length === 0) stop('no watermark is chosen in use.mark: "peer models" lists them');
  await needMarks(all);
  for (const file of files) {
    await inScratch(file, async ({ folder, copy, format }) => {
      const streams = streamsOf(copy); const [form, how] = SQUEEZE[PICTURES.includes(format) ? 'picture' : streams.video ? 'film' : 'sound'];
      const before = await readMarks(copy, all);
      await putMarks(copy, { all });
      const small = join(folder, `small.${form}`); ffmpeg([...opening(format), '-i', copy, ...how, small]);
      const after = await readMarks(small, all);
      const both = (list) => list.filter((l) => l.layer === 'watermark');
      // An answer that could not be read is not a miss, and not a success either: it stops the test.
      [...both(before), ...both(after)].filter((l) => l.state === 'not checked').forEach((l) => stop(`${l.name}: ${l.detail}`));
      both(after).forEach((l) => { const t = tally[`${l.name}, ${l.where}`] ??= { files: 0, kept: 0, wrong: 0 }; t.files += 1; t.kept += l.state === 'found' ? 1 : 0; t.wrong += both(before).some((b) => b.name === l.name && b.where === l.where && b.state === 'found') ? 1 : 0; });
      say(`${basename(file)}: ${both(after).map((l) => `${l.name} ${l.state}`).join(', ') || 'no watermark reads this kind of file'}`);
    });
  }
  const share = (n, of) => { const r = rate(n, of); return `${n} of ${of} (between ${Math.round(r.low * 100)} % and ${Math.round(r.high * 100)} %, 19 times out of 20)`; };
  Object.entries(tally).forEach(([name, t]) => console.log(`${name}\n  found again after one compression   ${share(t.kept, t.files)}\n  found in the originals              ${share(t.wrong, t.files)}: these files should hold none`));
  return tally;
};
