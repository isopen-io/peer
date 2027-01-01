// THE SHAPE OF ONE PIECE OF WORK: how often each of its loops may be played, from the settings, from its size and from the
// words of a person. Pure functions, no input or output.
//
// No model reads these words: the same sentence always gives the same limits, and the graph shows them before anything runs.
// A limit says how many times a step may be played: 8 reviews are 8 readings, so 7 corrections at most.

import { simple, WHOLE, withoutOrders } from './orders.mjs';
import { kindOf } from './rules.mjs';

export const MOST = 20;
// A person sees a long list of criteria coming: so does Peer, and has its plan read before any code.
export const LARGE = { from: 8, limits: { spec: 3 } };
// What the effort "sama" adds to one task (docs/efforts/sama.md): another session reads its plan before any code, and an idea that has
// failed is left for another one, twice from the tests and twice from the plan. Counted like any other loop: the graph is proved with it.
export const SAMA = { limits: { spec: 3 }, ways: { code: 2, make: 2, plan: 2 } };
// The loops that no step of the flow holds: the checks on the merged tree, the jobs of a CI, a base that moves, and the
// specialist who reads the pull request (src/specialist.mjs).
export const OURS = ['merge', 'ci', 'moves', 'specialist'];
export const STEPS = ['plan', 'spec', 'make', 'test', 'code', 'hidden', 'review', 'security', 'acceptance', ...OURS];
export const MADE = { film: ['voices', 'sounds', 'music', 'cast', 'pictures', 'shots'], music: ['takes', 'stems'] };

// --- the words --------------------------------------------------------------------------------------
const NUMBERS = { un: 1, une: 1, one: 1, deux: 2, two: 2, trois: 3, three: 3, quatre: 4, four: 4, cinq: 5, five: 5, six: 6, sept: 7, seven: 7, huit: 8, eight: 8, neuf: 9, nine: 9, dix: 10, ten: 10 };
const N = `(\\d{1,4}|${Object.keys(NUMBERS).join('|')})`;
const CAP = "(?:au (?:plus|trop|maximum|max)|maximum(?: de| of)?|max\\.?|pas plus d[e']|jusqu'[aà]|at (?:the )?most|no more than|up to|a maximum of)";
const READ = '(?:re)?views?|relectures?|revues?|verifications?|controles?|validations?';
const TRY = 'essais?|tentatives?|tries|try|attempts?|fois|times?|corrections?|boucles?|loops?|iterations?|passes?|rounds?|retakes?';
const FORMS = [new RegExp(`${CAP}\\s+${N}\\s+(?:(${READ})|(?:${TRY}))\\b`, 'g'), new RegExp(`\\b${N}\\s+(?:(${READ})|(?:${TRY}))\\s+(?:${CAP})(?![\\w'])`, 'g')];
const SOFTWARE = [['specialist', /\bspecialist(?:e?s?)\b/], ['spec', /\bspecs?\b|specification|cahier des charges|requirements?\b/], ['plan', /\bplans?\b|planification|\bplanning\b|conception/], ['merge', /integration|\bfusion|\bmerges?\b/], ['hidden', /\bcache[es]*\b|\bhidden\b/], ['security', /securite|\bsecurity\b/],
  ['acceptance', /\brecette\b|acceptation|\bacceptance\b|\becrans?\b|\bscreens?\b/], ['ci', /\bci\b/], ['test', /\btests?\b/], ['code', /\bcode\b|implementation|developpement|\bdevelopment\b/]];
const TARGETS = {
  software: SOFTWARE,
  film: [['voices', /\bvoix\b|\bvoices?\b|dialogues?/], ['sounds', /\bsons?\b|bruitages?|\bsounds?\b/], ['music', /musiques?|\bmusic\b/], ['cast', /personnages?|characters?/], ['pictures', /\bimages?\b|\bpictures?\b/], ['shots', /\bplans?\b|\bshots?\b|videos?\b|sequences?/]],
  music: [['takes', /\bprises?\b|\btakes?\b|\bversions?\b|chansons?|\bsongs?\b|morceaux?/], ['stems', /\bstems?\b|pistes? separees?/]],
};
const named = (text, domain) => TARGETS[domain].filter(([, like]) => like.test(text)).map(([name]) => name);
// → { limits, unclear }: the last word wins. `unclear`: a limit whose step nobody can tell, never guessed. `every`: the same
// for a film or music, whose words are about what is made: it counts for all of it.
export const limitsIn = (text, domain = 'software') => {
  const limits = {}; const unclear = []; let every;
  // A limit is said in one sentence, with the step it is about: after the number first, before it otherwise.
  for (const said of String(text ?? '').split(/(?<=[.;!?])\s|\n/)) {
    const plain = simple(said); const found = FORMS.flatMap((f) => [...plain.matchAll(f)]).sort((a, b) => a.index - b.index).filter((m, i, all) => i === 0 || m.index >= all[i - 1].index + all[i - 1][0].length);
    found.forEach((m, i) => {
      const end = m.index + m[0].length; const after = plain.slice(end, found[i + 1]?.index).split(/\s(?:mais|but|puis|then)\s/)[0]; const before = plain.slice(i === 0 ? 0 : found[i - 1].index + found[i - 1][0].length, m.index);
      const count = NUMBERS[m[1]] ?? Number(m[1]); let on = named(after, domain); if (on.length === 0 && i === 0) on = named(before, domain);
      // Several readings of the code are its review.
      if (domain === 'software' && m[2]) on = on.length === 0 ? ['review'] : on.map((n) => (n === 'code' ? 'review' : n));
      if (domain !== 'software' && count >= 1 && on.length === 0 && /essai|tentative|tries|try|attempt/.test(m[0])) { every = count; return; }
      if (count < 1 || on.length === 0) { unclear.push(said.trim().slice(0, 200)); return; }
      on.forEach((n) => { limits[n] = count; });
    });
  }
  return { limits, unclear, ...(every && { every }) };
};

// --- the line that carries them ---------------------------------------------------------------------
// In an issue, or under the text a person accepts: "Loops: spec 8, merge 8". Only this line is read there, since the rest of
// an issue may say "at most 5 attempts" about the product itself.
const LINE = /^[ \t>*_-]*(?:loops|boucles)[*_]*[ \t]*:[*_]*[ \t]*(.+)$/gim;
export const loopsLine = (limits) => `Loops: ${Object.entries(limits).map(([n, k]) => `${n} ${k}`).join(', ')}`;
const DOUBT = '> Not read as a limit of Peer\'s own loops: ';
export const withoutLoops = (body) => body.replace(LINE, '').split('\n').filter((l) => !l.startsWith(DOUBT)).join('\n').replace(/\n{3,}/g, '\n\n').trim();
// What an issue asks for, whatever its layout. A box that is ticked, a limit on the loops and an order (src/orders.mjs) ask
// for nothing else: none of them may throw work away.
export const askedIn = ({ title, body }) => withoutOrders(withoutLoops(`${title}\n${body ?? ''}`)).replace(/^([ \t]*[-*+][ \t]+)\[[xX]\]/gm, '$1[ ]').replace(/\s+/g, ' ').trim();
// What a person will accept, with the limits they asked for. A line that the model wrote itself is taken out: it sets none.
// `former`: those of the text that this one replaces, which stay unless the words say otherwise.
export const withLoops = (body, words, former = {}) => {
  const said = limitsIn(words); const { unclear } = said; const limits = { ...former, ...said.limits }; const kept = withoutLoops(body);
  return [kept, ...(Object.keys(limits).length > 0 ? [loopsLine(limits)] : []), ...(unclear.length > 0 ? [`${DOUBT}${unclear.map((u) => `"${u.replace(/\s+/g, ' ')}"`).join(', ')}. If it is one, name its step: ${STEPS.join(', ')}.`] : [])].join('\n\n');
};
export const loopsOf = (body, { known = STEPS } = {}) => {
  const limits = {}; const unclear = [];
  for (const [, rest] of String(body ?? '').matchAll(LINE)) for (const item of rest.replace(/\([^)]*\)/g, '').split(/[,;]/).map((x) => x.trim()).filter(Boolean)) {
    const [, name, count] = item.match(/^([a-z][a-z0-9-]*)\s*[:=]?\s*(\d{1,4})\.?$/i) ?? [];
    if (name && known.includes(name.toLowerCase()) && Number(count) >= 1) { limits[name.toLowerCase()] = Number(count); continue; }
    const read = limitsIn(item); if (Object.keys(read.limits).length > 0) Object.assign(limits, read.limits); else unclear.push(item.slice(0, 200));
  }
  return { limits, unclear };
};

// --- one shape --------------------------------------------------------------------------------------
export const sizeOf = (body) => (String(body ?? '').match(/^\s*[-*+]\s+\[[ xX]\]\s/gm) ?? []).length;
// Each layer speaks over the one before: the settings, the size, the words of the issue, what was said since.
// → { limits: { step: times }, why: { step: 'settings' | 'size' | 'effort' | 'words' }, size, cut }. `cut`: asked for more than `most`.
export const shapeOf = ({ loops = {}, body = '', said = {}, known = STEPS, effort }) => {
  const most = loops.most ?? MOST; const large = { ...LARGE, ...loops.large }; const size = sizeOf(body); const limits = {}; const why = {}; const cut = {};
  const layer = (all, from) => Object.entries(all ?? {}).filter(([n]) => known.includes(n)).forEach(([n, count]) => { limits[n] = Math.min(count, most); why[n] = from; if (count > most) cut[n] = count; else delete cut[n]; });
  layer(loops.limits, 'settings'); if (large.from > 0 && size >= large.from) layer(large.limits, 'size'); if (effort === WHOLE) layer(SAMA.limits, 'effort');
  layer(loopsOf(body, { known }).limits, 'words'); layer(said, 'words');
  return { limits, why, size, cut, ...(effort === WHOLE ? { ways: SAMA.ways } : {}) };
};
// The shape of a task under way changes only through a person: the settings are those of the day it started, and a limit
// that was set never disappears, so no step is taken away under it. Each change is a new revision. → the same one if nothing moved.
export const reshaped = (before, { loops, body, words = {}, known, effort }) => {
  const settings = before?.settings ?? loops; const said = { ...before?.said, ...words }; const { cut, size, ...now } = shapeOf({ loops: settings, body, said, known, effort }); const ways = now.ways ?? before?.ways;
  const limits = { ...before?.limits, ...now.limits }; const why = { ...before?.why, ...now.why }; const entries = (o) => JSON.stringify(Object.entries(o ?? {}).sort());
  if (before && entries(limits) === entries(before.limits) && entries(why) === entries(before.why) && entries(ways) === entries(before.ways)) return before;
  return { revision: (before?.revision ?? 0) + 1, settings, said, limits, why, size, cut, ...(ways && { ways }) };
};
export const shapeText = ({ limits = {}, why = {}, cut = {}, ways } = {}) => [...Object.entries(limits).map(([n, k]) => `${n} ${k}${{ words: ' (asked)', size: ' (long list of criteria)', effort: ` (${WHOLE})` }[why[n]] ?? ''}${cut[n] ? `, not ${cut[n]}: loops.most in peer.yaml` : ''}`), ...(ways ? [`another way ${ways.code} time(s) from the tests and ${ways.plan} from the plan (${WHOLE})`] : [])].join(', ');

// The flow that this work follows: its steps with their limits, and a reading of the plan when somebody asked for it.
export const shapedFlow = (flow, { limits = {}, why = {}, ways = {} } = {}) => {
  const plan = flow.findIndex((s) => kindOf(s) === 'plan'); const reader = flow.find((s) => kindOf(s) === 'review') ?? flow.find((s) => kindOf(s) === 'code');
  const whole = limits.spec === undefined || plan < 0 || flow.some((s) => kindOf(s) === 'spec' || s.step === 'spec') ? flow
    : flow.toSpliced(plan + 1, 0, { step: 'spec', kind: 'spec', agent: reader.agent, ...(reader.model && { model: reader.model }), ...(reader.minutes && { minutes: reader.minutes }) });
  return whole.map((s) => { const n = limits[s.step] !== undefined ? s.step : kindOf(s); const more = Object.hasOwn(ways, kindOf(s)) ? { ...s, restarts: Math.max(s.restarts ?? 0, ways[kindOf(s)]) } : s; return limits[n] === undefined ? more : { ...more, tries: limits[n], asked: why[n] ?? 'words' }; });
};
