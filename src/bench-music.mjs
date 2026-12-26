// THE BENCH OF MUSIC: twenty fixed briefs, one track each, judged by a person who does not know what made them.
//
// Each track goes through the same chain as `peer produce`, except that no share of wrong words refuses it: that limit is
// what the bench looks for. The page that plays them runs on this machine only, and names neither model nor settings.

import { createHash, randomBytes } from 'node:crypto';
import { createReadStream, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { stringify } from 'yaml';
import { HOME, HostFailure, Stop, stop } from './config.mjs';
import { alone, say } from './host.mjs';
import { calibrateWords, compareEars, earReport, VERDICTS } from './ears.mjs';
import { settings } from './make.mjs';
import { BRIEFS } from './music-briefs.mjs';
import { adoptPlan, finishedTrack, produce } from './studio.mjs';
import { wordErrors } from './studio-rules.mjs';
import { sameKey, sameTempo } from './tune.mjs';

const FOLDER = join(HOME, 'bench-music'); const at = (name) => join(FOLDER, name);
const read = (name, otherwise) => (existsSync(at(name)) ? JSON.parse(readFileSync(at(name), 'utf8')) : otherwise);
const write = (name, value) => { mkdirSync(FOLDER, { recursive: true }); writeFileSync(at(`${name}.new`), `${JSON.stringify(value, null, 2)}\n`); renameSync(at(`${name}.new`), at(name)); };
const tracks = () => read('tracks.json', []); const answers = () => read('answers.json', {});

// --- making them --------------------------------------------------------------------------------------
const makeAll = async (name, briefs) => {
  const all = settings(); const chosen = name ?? all.use.music; const model = Object.hasOwn(all.models, chosen ?? '') ? all.models[chosen] : undefined;
  if (model?.kind !== 'music') stop(`"${chosen}" is not a music model (known: ${Object.keys(all.models).filter((n) => all.models[n].kind === 'music').join(', ') || 'none'})`);
  if (!all.use.transcript) say('no transcriber is chosen, so nothing will be learned about the words: peer config set use.transcript whisper');
  const { license, install, ...works } = model;
  const setup = createHash('sha256').update(JSON.stringify([works, briefs])).digest('hex').slice(0, 10); const label = `${chosen}${model.model ? ` (${model.model})` : ''}`;
  for (const [i, { id: brief, ...plan }] of briefs.entries()) {
    // What the checks refused is an answer. A program that failed is tried again: the cause may be this machine.
    const same = (t) => t.setup === setup && t.brief === brief;
    if (tracks().some((t) => same(t) && !t.again)) continue;
    say(`bench: ${i + 1} of ${briefs.length}, ${plan.title}, with ${label}`);
    const folder = at(join(setup, brief)); const start = Date.now(); let made;
    adoptPlan(folder, stringify({ kind: 'music', ...plan, seeds: [1], use: { music: chosen }, limits: { word_errors: 1 } }, { lineWidth: 0 }), []);
    try {
      await produce(folder);
      const { file, heard, tune } = finishedTrack(folder);
      made = {
        file, ...(plan.lyrics && heard !== undefined ? { wordRate: wordErrors(plan.lyrics, heard, plan.language) } : {}),
        ...(tune ? { tempo: tune.tempo !== null && sameTempo(plan.bpm, tune.tempo), key: tune.key !== null && sameKey(plan.key, tune.key) } : {}),
      };
      // What this machine interrupted, or a program that is not installed, says nothing of the model.
    } catch (e) { if (!(e instanceof Stop) || e instanceof HostFailure || /\nInstall it: /.test(e.message)) throw e; made = { failed: e.message.slice(0, 600), ...(/^no take passes the checks/.test(e.message) ? {} : { again: true }) }; say(`${plan.title}: ${e.message.split('\n')[0]}`); }
    // The name of a track on the page is drawn at random: it follows neither the order nor the model.
    write('tracks.json', [...tracks().filter((t) => !same(t)), { id: randomBytes(8).toString('hex'), setup, label, brief, ...made, minutes: Number(((Date.now() - start) / 60_000).toFixed(1)), when: new Date().toISOString() }]);
  }
  say(`${tracks().filter((t) => t.setup === setup && !t.failed).length} of ${briefs.length} tracks are there: peer bench music listen`);
};

// --- listening ----------------------------------------------------------------------------------------
const page = (nonce) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Peer: listen</title>
<style nonce="${nonce}">
:root { color-scheme: light dark; font: 17px/1.5 system-ui, sans-serif } body { max-width: 40rem; margin: 3rem auto; padding: 0 1rem }
h1 { font-size: 1.4rem; margin-bottom: .2rem } audio { width: 100%; margin: 1.2rem 0 } pre { white-space: pre-wrap; font: inherit }
fieldset { border: 1px solid; border-radius: .6rem; margin: 1rem 0; padding: .6rem 1rem 1rem } button { font: inherit; min-height: 2.8rem; padding: 0 1.1rem; margin: .4rem .5rem 0 0; border-radius: .5rem; border: 1px solid; cursor: pointer }
button[aria-pressed=true] { outline: 3px solid Highlight } [hidden] { display: none }
</style></head><body><main>
<p id="left" role="status"></p><h1 id="title"></h1><p id="brief"></p><audio id="sound" controls preload="auto"></audio>
<fieldset id="words"><legend>Without reading them, did you understand the words?</legend><button type="button" data-words="yes">Yes, most of them</button><button type="button" data-words="no">No</button><pre id="lyrics" hidden></pre></fieldset>
<fieldset id="verdict"><legend>This track, for what was asked</legend><button type="button" data-verdict="keep">Keep it</button><button type="button" data-verdict="redo">Make it again</button><button type="button" data-verdict="unusable">Unusable</button></fieldset>
</main><script nonce="${nonce}">
const $ = (id) => document.getElementById(id); let now; let understood;
const ready = () => document.querySelectorAll('[data-verdict]').forEach((b) => { b.disabled = now.sung && understood === undefined; });
const show = async () => {
  now = await (await fetch('next')).json(); understood = undefined;
  $('left').textContent = now.left === 0 ? 'Every track is judged. You can close this page: the report is in the terminal.' : now.left + ' to judge';
  ['title', 'brief', 'sound', 'words', 'verdict'].forEach((id) => { $(id).hidden = now.left === 0; });
  if (now.left === 0) { $('sound').pause(); return; }
  $('title').textContent = now.title; $('brief').textContent = now.brief + ', ' + now.bpm + ' beats a minute, ' + now.key; $('sound').src = 'sound/' + now.id;
  $('words').hidden = !now.sung; $('lyrics').hidden = true; $('lyrics').textContent = now.lyrics || '';
  document.querySelectorAll('[data-words]').forEach((b) => b.setAttribute('aria-pressed', 'false')); ready();
};
document.querySelectorAll('[data-words]').forEach((b) => b.addEventListener('click', () => {
  // The first answer counts: once the words are read, everybody hears them.
  if (understood !== undefined) return;
  understood = b.dataset.words === 'yes'; b.setAttribute('aria-pressed', 'true'); $('lyrics').hidden = false; ready();
}));
document.querySelectorAll('[data-verdict]').forEach((b) => b.addEventListener('click', async () => {
  const r = await fetch('answer', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: now.id, verdict: b.dataset.verdict, ...(now.sung ? { understood } : {}) }) });
  if (r.ok) show(); else $('left').textContent = 'This answer was not kept: ' + (await r.json()).error;
}));
show();
</script></body></html>`;

// The briefs only change with Peer: a track keeps the words it was made from by its name.
const briefOf = (t) => BRIEFS.find((b) => b.id === t.brief);
const waiting = () => { const said = answers(); return tracks().filter((t) => !t.failed && !said[t.id]).sort((a, b) => (a.id < b.id ? -1 : 1)); };
// `over` is called once the last track is judged. The address holds a secret: another program, or a page of the web, cannot guess it.
export const listenServer = async ({ over = () => {} } = {}) => {
  const secret = randomBytes(16).toString('hex');
  const server = createServer(async (q, r) => {
    const send = (status, value) => { r.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }); r.end(JSON.stringify(value)); };
    try {
      // A page of the web that points its own name at this machine still says that name.
      if (q.headers.host !== `127.0.0.1:${server.address().port}`) return send(403, { error: 'ask for 127.0.0.1' });
      if (!q.url.startsWith(`/${secret}/`)) return send(404, { error: 'nothing here' });
      const [, , what, id] = q.url.split('/');
      if (q.method === 'GET' && what === '') {
        const nonce = randomBytes(16).toString('base64');
        r.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', 'x-content-type-options': 'nosniff', 'content-security-policy': `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; media-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'` });
        return r.end(page(nonce));
      }
      if (q.method === 'GET' && what === 'next') {
        const left = waiting(); if (left.length === 0) return send(200, { left: 0 });
        const { title, brief, bpm, key, language, lyrics } = briefOf(left[0]);
        return send(200, { left: left.length, id: left[0].id, title, brief, bpm, key, language, sung: Boolean(lyrics), lyrics });
      }
      const track = tracks().find((t) => t.id === id && !t.failed);
      if (q.method === 'GET' && what === 'sound' && track) {
        const { size } = statSync(track.file); const range = q.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
        const from = range ? Number(range[1]) : 0; const to = range?.[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
        if (from > to) { r.writeHead(416, { 'content-range': `bytes */${size}` }); return r.end(); }
        // Safari plays nothing from a server that cannot give a part of a file.
        r.writeHead(range ? 206 : 200, { 'content-type': 'audio/flac', 'accept-ranges': 'bytes', 'content-length': to - from + 1, 'cache-control': 'no-store', ...(range ? { 'content-range': `bytes ${from}-${to}/${size}` } : {}) });
        return createReadStream(track.file, { start: from, end: to }).on('error', () => r.destroy()).pipe(r);
      }
      if (q.method === 'POST' && what === 'answer') {
        let text = ''; for await (const part of q) { text += part; if (text.length > 2000) return send(413, { error: 'too long' }); }
        let said; try { said = JSON.parse(text); } catch { return send(400, { error: 'not JSON' }); }
        const about = tracks().find((t) => t.id === said?.id && !t.failed);
        if (!about || !VERDICTS.includes(said.verdict)) return send(400, { error: `expected a track and one of ${VERDICTS.join(', ')}` });
        const sung = Boolean(briefOf(about).lyrics);
        if (sung && typeof said.understood !== 'boolean') return send(400, { error: 'say first whether you understood the words' });
        write('answers.json', { ...answers(), [about.id]: { verdict: said.verdict, ...(sung ? { understood: said.understood } : {}), when: new Date().toISOString() } });
        send(200, { left: waiting().length });
        if (waiting().length === 0) over();
        return undefined;
      }
      return send(404, { error: 'nothing here' });
    } catch (e) { return r.headersSent ? r.destroy() : send(500, { error: e.message }); }
  });
  await new Promise((done, fail) => { server.on('error', fail); server.listen(0, '127.0.0.1', done); });
  return { server, url: `http://127.0.0.1:${server.address().port}/${secret}/` };
};
const listen = async () => {
  if (tracks().length === 0) stop('no track yet: peer bench music run');
  if (waiting().length === 0) { say('every track is judged'); return report(); }
  await new Promise((done, fail) => {
    listenServer({ over: () => setTimeout(done, 1500) }).then(({ url, server }) => { console.log(`Open this page, on this machine only. Every answer is kept at once; Ctrl-C to go on later.\n\n  ${url}\n`); server.on('close', done); }, fail);
  });
  report();
  // The page is still connected: nothing else is waited for.
  process.exit(0);
};

// --- the report ---------------------------------------------------------------------------------------
const percent = (x) => `${Math.round(x * 100)} %`;
const report = () => {
  const all = tracks(); const said = answers();
  if (all.length === 0) stop('no track yet: peer bench music run');
  const playable = all.filter((t) => !t.failed); const done = playable.filter((t) => said[t.id]).length;
  if (done < playable.length) return console.log(`${done} of ${playable.length} tracks judged. The names stay hidden until all of them are: peer bench music listen`);
  const lines = earReport(all, said);
  lines.forEach((l) => console.log(`${l.setup}  ${l.label}
  keep              ${l.keep} of ${l.tracks}: ${percent(l.rate)} (between ${percent(l.low)} and ${percent(l.high)}, 19 times out of 20)
  make it again     ${l.redo}
  unusable          ${l.unusable}
  not made          ${l.failed}: refused by the checks, or the program failed${l.tempo ? `\n  tempo as asked    ${l.tempo.yes} of ${l.tempo.of}, by an estimate that also makes mistakes` : ''}${l.key ? `\n  key as asked      ${l.key.yes} of ${l.key.of}, by an estimate that also makes mistakes` : ''}
`));
  lines.flatMap((a, i) => lines.slice(i + 1).map((b) => [a, b])).forEach(([a, b]) => {
    const { briefs, onlyA, onlyB, chance } = compareEars(all, said, a.setup, b.setup);
    if (briefs > 0) console.log(`${a.label} and ${b.label}, on the same ${briefs} briefs\n  kept only from the first: ${onlyA}; kept only from the second: ${onlyB}. ${chance < 0.05 ? `Two equal models would differ this much ${percent(chance)} of the time` : 'Nothing is shown yet: two equal models often differ this much'}.\n`);
  });
  const songs = all.filter((t) => t.wordRate !== undefined).map((t) => ({ ...t, understood: said[t.id]?.understood })).sort((a, b) => a.wordRate - b.wordRate);
  if (songs.length === 0) return console.log('Words: nothing measured, no transcriber was chosen when the tracks were made (use.transcript).');
  const found = calibrateWords(songs);
  console.log(`| Song | Words that differ | Understood |\n|---|---|---|\n${songs.map((s) => `| ${s.brief} | ${percent(s.wordRate)} | ${s.understood ? 'yes' : 'no'} |`).join('\n')}\n`);
  console.log(found.limit === null ? `No limit of words comes out of these ${found.songs} songs: the measure does not part those you understood from the others.`
    : `The limit that best parts the songs you understood from the others: ${found.limit}. It is right for ${found.right} of ${found.songs}, on the very songs it was drawn from: expect a little less on others.\nTo use it, in production.yaml: limits: { word_errors: ${found.limit} }`);
  return undefined;
};

export const benchMusic = async ([action, ...rest] = [], { model, briefs = BRIEFS } = {}) => {
  if (rest.length > 0 || (model && action !== 'run')) stop('usage: peer bench music [report | run [--model <name>] | listen]');
  if (action === undefined || action === 'report') return report();
  if (action === 'listen') return listen();
  if (action !== 'run') return stop('usage: peer bench music [report | run [--model <name>] | listen]');
  return alone(() => makeAll(model, briefs), { wait: true });
};
