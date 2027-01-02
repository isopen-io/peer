// THE MACHINE'S SIZE: how much of its memory a text model may take, and how many tasks fit at the same minute.
// It changes how fast a result comes back, never what the result must prove. No input or output here, but `doctorLines`.

import { totalmem } from 'node:os';

export const TIERS = [24, 48, 96, 128];
export const memoryHere = () => Math.round(totalmem() / 1024 ** 3);
export const tierOf = (gb, setting = 'auto') => (TIERS.includes(setting) ? setting : gb <= 40 ? 24 : gb <= 56 ? 48 : gb <= 112 ? 96 : 128);
// In GB, or null for no cap. 8 GB are left to the system, the sandbox and the application under test.
const CAPS = { 24: 20, 48: 36, 96: 64 };
export const capFor = (tier, gb) => (CAPS[tier] === undefined ? null : Math.max(4, Math.min(CAPS[tier], gb - 8)));
// `limit` is the person's own: it lowers the number, and never raises it.
export const writersFor = (tier, limit = 0) => { const most = { 24: 1, 48: 1, 96: 2, 128: 3 }[tier]; return limit > 0 ? Math.min(limit, most) : most; };
// Work that only reads, beside the task (src/beside.mjs). The model server answers one request at a time: a second reader would
// only wait behind the first, on any machine.
export const investigatorsFor = (tier) => (tier === 24 ? 0 : 1);
export const freeDiskFor = (tier) => (tier === 24 ? 25 : 40);

// What a person did not write follows the machine: what they wrote is theirs.
export const sized = (defaults, raw, gb = memoryHere()) => {
  const tier = tierOf(gb, raw?.tier); const cap = capFor(tier, gb); const usual = gigabytes(defaults.engine.memory);
  return {
    ...defaults,
    engine: { ...defaults.engine, memory: cap !== null && cap < usual ? `${cap}G` : defaults.engine.memory },
    limits: { ...defaults.limits, free_disk_gb: freeDiskFor(tier) },
  };
};
export const gigabytes = (text) => { const [, n, unit] = /^\s*(\d+(?:\.\d+)?)\s*([MGT])/i.exec(text ?? '') ?? []; return n === undefined ? null : Number(n) * { M: 1 / 1024, G: 1, T: 1024 }[unit.toUpperCase()]; };

// Read in docs/engine/platform.md, for the entries that do not say it themselves: weights, with room for the context.
const KNOWN = { 'unsloth/Muse-Glimmer-1.5-30B-GGUF:UD-IQ4_XS': 15.7, 'ISTA-DASLab/NemoChonk-Nano-95B-A7B-Preview-GSQ-RCO-GGUF:IQ2_S': 40 };
// GB a text model asks of this machine: 0 when it runs elsewhere, null when nobody has said.
export const needOf = ({ engine, models }, name) => {
  const entry = Object.hasOwn(models, name) ? models[name] : engine;
  return entry.url || entry.provider ? 0 : KNOWN[entry.model] ?? gigabytes(entry.memory);
};
export const fits = (need, tier, gb) => {
  const cap = capFor(tier, gb);
  return need === null ? 'unknown' : need > gb ? 'refuse' : cap !== null && need > cap ? 'warn' : 'ok';
};
export const verdict = (settings, name, gb = memoryHere()) => {
  const tier = tierOf(gb, settings.tier); const need = needOf(settings, name); const cap = capFor(tier, gb);
  const state = fits(need, tier, gb);
  return { state, why: {
    refuse: `${name} asks for about ${need} GB, and this machine has ${gb}: choose a smaller model, or give the "url" of a server that runs it elsewhere`,
    warn: `${name} asks for about ${need} GB, above the ${cap} of this machine's profile: it is served if you choose it, close other heavy programs`,
    unknown: `${name} does not say its "memory": Peer cannot tell whether it fits`, ok: `${name} fits`,
  }[state] };
};

// Only where its authors measured a useful speed (docs/engine/platform.md). `vram` in GB: the largest NVIDIA card, 0 without one.
export const colibriAdvice = ({ os, ram, vram }) => {
  if (vram >= 24 && ram >= 60) return { offer: true, why: `an NVIDIA card of ${vram} GB: colibri can run a model larger than the memory, as a second reviewer. Start it, then "peer models add colibri <url>", which measures it here` };
  if (os === 'macos' && ram >= 128) return { offer: true, why: 'for rare and slow work only: "peer models add colibri <url>" measures it here' };
  return { offer: false, why: vram > 0 ? `it needs an NVIDIA card of 24 GB and about 60 GB of memory, this machine has ${vram} and ${ram}` : os === 'macos' ? `0.30 token/s measured by its authors on a 48 GB Mac, and this one has ${ram}` : 'no NVIDIA card was found' };
};
export const largestCard = (output) => Math.round(Math.max(0, ...output.split('\n').map((l) => l.trim()).filter((l) => /^\d+$/.test(l)).map(Number)) / 1024);

// Said by `peer doctor`. A model that does not fit is missing only if it is one of those in use.
export const linesFor = (settings, { gb, os, vram, closes = true }) => {
  const tier = tierOf(gb, settings.tier); const cap = capFor(tier, gb); const writers = closes ? writersFor(tier, settings.limits.writers) : 1;
  const own = gigabytes(settings.engine.memory);
  const used = new Set([settings, ...Object.values(settings.projects ?? {})].flatMap((p) => [p, ...(p.parts ?? [])]).flatMap((p) => [p.use?.text, p.use?.vision, ...Object.values(p.agents ?? {}).map((a) => a?.model), ...(p.flow ?? []).map((s) => s?.model)]));
  const advice = colibriAdvice({ os, ram: gb, vram });
  const said = (text) => ({ ok: true, good: text, bad: text });
  const model = (name) => { const { state, why } = verdict(settings, name, gb); return { ok: state !== 'refuse' || !(name === 'default' ? used.has(undefined) || used.has(name) : used.has(name)), good: why, bad: why }; };
  return [
    said(`profile ${tier}${settings.tier === 'auto' ? '' : ' (chosen in peer.yaml)'}: ${gb} GB of memory, ${cap === null ? 'no cap for a text model' : `${cap} at most for a text model`}, room for ${writers === 1 ? 'one task' : `${writers} tasks`} at a time`),
    said(`serves ${settings.engine.model} with ${settings.engine.memory}${cap !== null && own > cap ? `: you chose more than the ${cap} GB of this profile` : ''}`),
    ...['default', ...Object.keys(settings.models).filter((n) => settings.models[n].kind === 'text')].map(model),
    said(`colibri, for models larger than the memory: ${advice.offer ? '' : 'not offered here, '}${advice.why}`),
  ];
};
export const doctorLines = async () => {
  const [{ machine }, { run }, { closesPorts, OS }] = await Promise.all(['./config.mjs', './host.mjs', './platform.mjs'].map((f) => import(f)));
  const card = run('nvidia-smi', ['--query-gpu=memory.total', '--format=csv,noheader,nounits'], { timeout: 10_000, killSignal: 'SIGKILL' });
  return linesFor(machine(), { gb: memoryHere(), os: OS, closes: closesPorts(), vram: card.code === 0 ? largestCard(card.raw) : 0 });
};
