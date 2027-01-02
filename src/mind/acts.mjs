// THE ACTS: everything that the mind may do, and how its answers are read. Pure functions, no input or output.
//
// A model decides only by naming one of these. What is not in the catalogue does not exist for it: no act merges, changes a setting,
// gives a right or a limit. An act is { name, args }, and { raw } beside them when it was written in a text instead of called: those
// very characters, so that a law can tell a decision from something that the model only copies (src/mind/laws.mjs).
//
//   family   see   it looks: as many as `looks` allows, and nothing moves
//            say   words to somebody. `ask` waits for a person, so it ends the decision
//            keep  the memory of the project
//            go    what moves the work: one ends the decision, and it says why
//
//   ACTS        name → { family, does, args }. `args` is a JSON schema, in the few words that every server knows
//   ENDS        the names that end a decision: the `go` ones, and `ask`
//   toolsOf(closed)      what the model is offered, in the form of `converse`: [{ name, does, args }]
//   readAct(name, args)  → { act } or { problem }, in words that a model can act on
//   readAnswer({ text, calls }) → { acts, wrong }
//        acts    those to play, in order, the one that ends the decision last: [{ id?, name, args, raw? }]
//        wrong   what could not be read: [{ id?, name, why }]. Both empty: it said nothing that is an act
//
// These are the acts of the mind of one work. Another mind has others, read in the same way: `catalogue(acts)` gives the same names for
// them, and `SCHEMA` the words that its arguments are written in (src/mind/goal-rules.mjs).

const text = (least, most, says) => ({ type: 'string', minLength: least, maxLength: most, description: says });
const args = (properties, required = Object.keys(properties)) => ({ type: 'object', properties, required, additionalProperties: false });
export const WHY = [10, 400]; export const SCHEMA = { text, args };
const why = text(...WHY, 'In one sentence, what you read that makes this the right choice now');

export const ACTS = {
  read: { family: 'see', does: 'Read a file of the repository, as the work has left it.', args: args({ path: text(1, 400, 'The file, from the root of the repository'), from: { type: 'integer', minimum: 1, description: 'First line wanted' }, to: { type: 'integer', minimum: 1, description: 'Last line wanted' } }, ['path']) },
  find: { family: 'see', does: 'Search the files of the repository for some words, and get the lines that hold them.', args: args({ words: text(1, 300, 'What to look for'), in: text(1, 200, 'Only in this folder, or in the files of this pattern') }, ['words']) },
  change: { family: 'see', does: 'See what this work has changed so far, whole or in one file.', args: args({ path: text(1, 400, 'Only this file') }, []) },
  report: { family: 'see', does: 'Read all that one step of this work gave: its note, its checks or its findings.', args: args({ step: text(1, 60, 'The name of the step') }) },
  try: { family: 'see', does: 'Run a command in the sandbox and read what it prints. What it changes there is not kept.', args: args({ command: text(1, 2000, 'The command, on one line') }) },
  look_up: { family: 'see', does: 'Ask the web one question, and get what the pages say with their addresses.', args: args({ question: text(5, 400, 'The question, without anything private') }) },
  tell: { family: 'say', does: 'Say something to the person, without waiting for an answer.', args: args({ words: text(2, 1000, 'What the person should know') }) },
  ask: { family: 'say', does: 'Ask the person what neither the repository nor the web says. The work waits for the answer.', args: args({ question: text(10, 600, 'One question'), options: { type: 'array', items: text(1, 300), maxItems: 4, description: 'The answers that you found, the one you prefer first' }, why }, ['question', 'why']) },
  consult: { family: 'say', does: 'Ask another agent a question, and read its answer. It decides nothing.', args: args({ who: text(1, 60, 'Its name, among those you may ask'), question: text(5, 2000, 'The question, with all it needs to know') }) },
  remember: { family: 'keep', does: 'Keep one fact about this project for the works to come.', args: args({ fact: text(10, 300, 'The fact, true beyond this work'), from: text(2, 200, 'Where it comes from: a file, a command, a page, a step') }) },
  recall: { family: 'keep', does: 'Find what is remembered of this project about some words.', args: args({ words: text(2, 200, 'What it is about') }) },
  next: { family: 'go', does: 'Take the step that the flow foresees now, the one named under "Now".', args: args({ why }) },
  steps: { family: 'go', does: 'Write the steps that come from now on, in place of those that were to follow. The first one is played next.', args: args({ why, steps: { type: 'array', minItems: 1, maxItems: 12, description: 'In their order. A step that exists is named alone; a new one says what it does', items: { type: 'object', properties: { step: text(2, 19, 'Short name: lower-case letters, digits, dashes'), does: { type: 'string', enum: ['make', 'judge'], description: 'For a new step' }, what: text(20, 1500, 'For a new step: what it makes or verifies, and how. Its session knows nothing else of your idea'), back: text(1, 60, 'For a judge: the step that corrects what it refuses'), web: { type: 'boolean', description: 'For a step that makes: it reads the web, and leaves a note' } }, required: ['step'], additionalProperties: false } } }) },
  back: { family: 'go', does: 'Go back to a step that was played, to have it made again with your words. What comes after it is played again.', args: args({ to: text(1, 60, 'The step, among those you may go back to'), say: text(20, 4000, 'What it must do otherwise, with the facts. Its session knows nothing of what you read'), why }) },
  give: { family: 'go', does: 'Have the step that comes now made by a neighbour instead of here. Its work is judged here like any other.', args: args({ to: text(1, 60, 'Its name, among those you may give work to'), part: text(20, 4000, 'What it has to make, with all it needs to know'), zones: { type: 'array', items: text(1, 200), minItems: 1, maxItems: 20, description: 'The files or folders it may change' }, why }) },
  stop: { family: 'go', does: 'Stop this work, because it cannot be done. The person reads why.', args: args({ why: text(20, 2000, 'What makes it impossible, and what you tried') }) },
};
const endsOf = (acts) => Object.keys(acts).filter((n) => acts[n].family === 'go' || n === 'ask');
const offered = (acts, closed = []) => Object.entries(acts).filter(([name]) => !closed.some((c) => c.act === name)).map(([name, { does, args: schema }]) => ({ name, does, args: schema }));
// How to write one without calling it, for a model whose server does not know tools.
export const FORM = '{"act": "next", "args": {"why": "…"}}';

// --- the arguments ----------------------------------------------------------------------------------
const isMap = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
// What a small model writes beside the form, when it can mean one thing only: a number between quotes, one thing where a list is due.
const eased = (v, s) => {
  if (s.type === 'integer' && typeof v === 'string' && /^\s*\d{1,9}\s*$/.test(v)) return Number(v);
  if (s.type === 'boolean' && ['true', 'false'].includes(v)) return v === 'true';
  if (s.type === 'array') { const list = Array.isArray(v) ? v : [v]; return list.map((x) => eased(s.items.properties?.step && typeof x === 'string' ? { step: x } : x, s.items)); }
  if (s.type === 'object' && isMap(v)) return Object.fromEntries(Object.entries(v).filter(([, x]) => x !== null && x !== undefined).map(([k, x]) => [k, Object.hasOwn(s.properties, k) ? eased(x, s.properties[k]) : x]));
  return typeof v === 'string' ? v.trim() : v;
};
const wrongIn = (v, s, at) => {
  if (s.type === 'object') {
    if (!isMap(v)) return [`${at || 'the arguments'}: expected names and values`];
    return [
      ...s.required.filter((k) => !Object.hasOwn(v, k)).map((k) => `"${at}${k}" is missing${s.properties[k].description ? `: ${s.properties[k].description}` : ''}`),
      ...Object.keys(v).filter((k) => !Object.hasOwn(s.properties, k)).map((k) => `"${at}${String(k).slice(0, 40)}" is not one of its arguments: ${Object.keys(s.properties).join(', ')}`),
      ...Object.keys(v).filter((k) => Object.hasOwn(s.properties, k)).flatMap((k) => wrongIn(v[k], s.properties[k], `${at}${k}`)),
    ];
  }
  if (s.type === 'array') return !Array.isArray(v) ? [`"${at}" is a list`] : v.length < (s.minItems ?? 0) || v.length > (s.maxItems ?? Infinity) ? [`"${at}": ${s.minItems ?? 0} to ${s.maxItems}, and there are ${v.length}`] : v.flatMap((x, i) => wrongIn(x, s.items, `${at}[${i + 1}]${s.items.type === 'object' ? '.' : ''}`));
  if (s.type === 'integer') return Number.isInteger(v) && v >= (s.minimum ?? -Infinity) ? [] : [`"${at}" is a whole number from ${s.minimum}`];
  if (s.type === 'boolean') return typeof v === 'boolean' ? [] : [`"${at}" is true or false`];
  if (typeof v !== 'string') return [`"${at}" is a text`];
  if (s.enum) return s.enum.includes(v) ? [] : [`"${at}" is ${s.enum.map((e) => `"${e}"`).join(' or ')}`];
  return v.length < s.minLength || v.length > s.maxLength ? [`"${at}" has ${v.length} characters, and ${s.minLength} to ${s.maxLength} are wanted`] : [];
};
// `Read`, `look-up`, `functions.read`: one act each, written otherwise. Nothing else is guessed.
const nameIn = (said, acts) => { const n = String(said ?? '').trim().replace(/^(?:functions?|tools?|acts?)[.:/]/i, '').toLowerCase().replace(/[\s-]+/g, '_'); return Object.hasOwn(acts, n) ? n : null; };
const read = (said, given, acts) => {
  const name = nameIn(said, acts); if (!name) return { problem: `there is no act "${String(said ?? '').slice(0, 40)}". Those that exist: ${Object.keys(acts).join(', ')}` };
  let raw = given ?? {}; if (typeof raw === 'string') { try { raw = raw.trim() === '' ? {} : JSON.parse(raw); } catch { return { problem: `the arguments of "${name}" are not JSON` }; } }
  if (!isMap(raw)) return { problem: `the arguments of "${name}" are names and values` };
  const schema = acts[name].args; const v = eased(raw, schema);
  // A reason that runs on is cut: to have it written again would cost a call for nothing.
  if (typeof v.why === 'string' && v.why.length > schema.properties.why?.maxLength) v.why = `${v.why.slice(0, schema.properties.why.maxLength - 1)}…`;
  const wrong = wrongIn(v, schema, ''); return wrong.length > 0 ? { problem: `"${name}" cannot be read: ${wrong.slice(0, 6).join('; ')}` } : { act: { name, args: v } };
};

// --- the answer of a model --------------------------------------------------------------------------
// The objects written in a text, outermost first, each with its very characters. A brace between quotes is a character.
const TRIES = 40;
const objectsIn = (said) => {
  const found = []; let at = said.indexOf('{');
  for (let n = 0; at >= 0 && n < TRIES; n += 1) {
    let depth = 0; let quoted = false; let end = -1;
    for (let i = at; i < said.length; i += 1) {
      const c = said[i];
      if (quoted) { if (c === '\\') i += 1; else if (c === '"') quoted = false; } else if (c === '"') quoted = true; else if (c === '{') depth += 1; else if (c === '}' && (depth -= 1) === 0) { end = i + 1; break; }
    }
    let value; if (end > 0) { try { value = JSON.parse(said.slice(at, end)); } catch { /* not this one */ } }
    if (value !== undefined) found.push({ raw: said.slice(at, end), value });
    at = said.indexOf('{', value === undefined ? at + 1 : end);
  }
  return found;
};
const NAMES = ['act', 'name', 'tool', 'tool_name', 'function']; const GIVEN = ['args', 'arguments', 'parameters', 'input'];
// {"act": "read", "args": {…}}, {"name": "read", "arguments": {…}}, {"read": {…}}, {"act": "read", "path": "…"}
const written = (value, acts) => {
  const keys = Object.keys(value); if (keys.length === 1 && nameIn(keys[0], acts) && isMap(value[keys[0]])) return { name: keys[0], given: value[keys[0]] };
  const key = NAMES.find((k) => typeof value[k] === 'string' && nameIn(value[k], acts)); if (!key) return isMap(value.function) ? written(value.function, acts) : null;
  const held = GIVEN.find((k) => Object.hasOwn(value, k) && (isMap(value[k]) || typeof value[k] === 'string'));
  return { name: value[key], given: held ? value[held] : Object.fromEntries(Object.entries(value).filter(([k]) => k !== key)) };
};
const LONGEST = 40_000;
const answered = ({ text: said = '', calls = [] } = {}, acts) => {
  const ends = endsOf(acts);
  const words = String(said ?? '').slice(0, LONGEST); const inText = calls.length > 0 ? [] : objectsIn(words).flatMap(({ raw, value }) => { const w = written(value, acts); return w ? [{ ...w, raw }] : []; });
  // Written twice in the same words, it is one act.
  const all = calls.length > 0 ? calls.map((c) => ({ id: c.id, name: c.name, given: c.args })) : inText.filter((a, i) => inText.findIndex((b) => b.raw === a.raw) === i);
  const found = []; const wrong = []; const about = ({ id }) => (id === undefined ? {} : { id });
  for (const one of all) {
    const name = nameIn(one.name, acts); let { given } = one;
    // The sentence beside the call is its reason, when the call gives none.
    if (name && ends.includes(name) && isMap(given) && !given.why && calls.length > 0) { const beside = words.replace(/\s+/g, ' ').trim(); if (beside.length >= acts[name].args.properties.why.minLength) given = { ...given, why: beside }; }
    const r = read(one.name, given, acts);
    if (r.problem) wrong.push({ ...about(one), name: String(one.name ?? '').slice(0, 40), why: r.problem }); else found.push({ ...about(one), ...r.act, ...(one.raw && { raw: one.raw }) });
  }
  const last = found.filter((a) => ends.includes(a.name)); const looks = found.filter((a) => !ends.includes(a.name));
  // Two decisions are none: nothing says which one it means.
  if (last.length > 1) return { acts: looks, wrong: [...wrong, ...last.map((a) => ({ ...about(a), name: a.name, why: `you decided ${last.length} things at once (${last.map((e) => e.name).join(', ')}), and none was played: choose one` }))] };
  return { acts: [...looks, ...last], wrong };
};

// --- a catalogue ------------------------------------------------------------------------------------
export const catalogue = (acts) => { const ends = endsOf(acts); return { ACTS: acts, ENDS: ends, endsIt: (name) => ends.includes(name), toolsOf: (closed) => offered(acts, closed), readAct: (said, given) => read(said, given, acts), readAnswer: (said) => answered(said, acts) }; };
export const OWN = catalogue(ACTS);
export const { ENDS, endsIt, toolsOf, readAct, readAnswer } = OWN;
