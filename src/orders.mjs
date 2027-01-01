// WHAT A PERSON ORDERS of one piece of work, beside its text: how far its specialist goes, and what its merge may do without.
// Pure functions, no input or output.
//
// No model reads these words: the same sentence always gives the same order, and it is shown before anything follows it. A
// sentence that Peer cannot be sure of gives no right: at worst, it waits for a person.

// The last one is more than a longer review: it is a way to work by itself, whatever the subject, until the goal is reached. See
// src/shape.mjs, src/pieces.mjs and docs/efforts/sama.md.
export const EFFORTS = ['low', 'medium', 'high', 'max', 'sama'];
export const WHOLE = 'sama';
// These two go on for as long as the work moves: what holds it is looked at again by another session (src/again.mjs). The others stop
// when their tries or their hours are spent, and say what held them.
export const persists = (effort) => ['max', WHOLE].includes(effort);
export const rankOf = (effort) => EFFORTS.indexOf(effort);
// What a person may do without, and how it is said. A red CI, a secret, a security finding, a sensitive file, a native suite and
// a change asked by a person are not in this list: whoever wants those merged presses the button.
export const WAIVERS = {
  ci: 'waiting for the CI', tests: 'what the tests prove', screen: 'a look at the screen', choices: 'your word on the choices of the plan', media: 'a look at the media it brings',
};

// --- the words --------------------------------------------------------------------------------------
export const simple = (text) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’`]/g, "'").toLowerCase();
// What somebody quotes, or shows as code, is not what they say.
const spoken = (text) => String(text ?? '').replace(/```[\s\S]*?(```|$)/g, '\n').replace(/`[^`\n]*`/g, ' ').split('\n').filter((l) => !/^\s*>/.test(l)).join('\n');
const sentences = (text) => spoken(text).split(/(?<=[.;!?…])\s|\n/).map((s) => s.trim()).filter(Boolean);

const LEVELS = { sama: 'sama', max: 'max(?:imal|imale|imum)?', high: 'high|eleve|haut', medium: 'medium|moyen|normal|standard', low: 'low|light|bas|faible|leger|minimal|minimum' };
const LEVEL = Object.values(LEVELS).join('|');
const levelOf = (word) => EFFORTS.find((e) => new RegExp(`^(?:${LEVELS[e]})$`).test(word));
const EFFORT = new RegExp(`\\beffort\\s*(?:[:=]|est|is|au|at|a|to|level|de niveau)?\\s*(${LEVEL})\\b|\\b(${LEVEL})(?:\\s+(?:level of\\s+)?|\\s+d')effort\\b|\\bmode (${WHOLE})\\b|\\b(${WHOLE}) mode\\b`, 'g');
const efforts = (plain) => [...plain.matchAll(EFFORT)].filter((m) => !/\b(?:pas|not|no|sans|without|jamais|never)\b[^,]{0,25}$/.test(plain.slice(0, m.index))).map((m) => ({ effort: levelOf(m.slice(1).find(Boolean)) }));

// "TU" are unit tests, and "tu" is whoever reads.
const read = (said) => simple(said.replace(/\bTUs?\b(?! [A-Z])/g, 'tests unitaires')).replace(/\b(les|des|aux) tus?\b/g, '$1 tests unitaires');
const TESTS = /\btests?\b/; const CI = /\bci\b|\bpipelines?\b|\bworkflows?\b|\bgithub actions?\b|\bchecks?\b|\bintegration continue\b/;
const NAMED = [['ci', CI], ['tests', TESTS], ['screen', /\becrans?\b|\bscreens?\b|\brecette\b|\bacceptance\b/], ['choices', /\bchoix\b|\bchoices\b/], ['media', /\bmedias?\b|\bimages?\b|\bpictures?\b|\bvideos?\b/]];
const namedIn = (text) => NAMED.filter(([, like]) => like.test(text)).map(([name]) => name);

// "Merge the two lists" is about the code. The order is about the pull request: it says so, or stops there, or gives a condition.
const LINKS = 'si|if|sans|without|quand|when|once|une fois|apres|after|des que|as soon as|as long as|lorsque|meme|even|malgre|despite|et|and|mais|but|avant|before|tant que|until|unless|sauf|only|seulement';
const THING = '(?:it|this|that|ca|cela|now|yet|encore|maintenant|directly|directement|for now|pour l\'instant|(?:the|this|la|cette|le|ce)\\s+(?:pr|mr|pull[- ]requests?|branche?))';
const ENDS = `(?:-l[ea])?(?:\\s+${THING})*(?=\\s*(?:$|[.,;:!?)…]|\\b(?:${LINKS})\\b))`;
const VERB = '(?:merge|merger|mergez|merging|fusionne|fusionner|fusionnez)';
const MERGES = new RegExp(`\\b${VERB}${ENDS}`);
const NEVER = [
  `\\bne (?:(?:le|la) |l')?(?:merge|fusionne)z? (?:pas|jamais)${ENDS}`, `\\b(?:merge|fusionne)z? (?:pas|jamais)${ENDS}`, `\\bne (?:surtout )?(?:pas|jamais) (?:(?:le|la) |l')?(?:merger|fusionner)${ENDS}`, `\\b(?:sans|without) (?:(?:le|la) |l')?(?:merger|fusionner|merging)${ENDS}`,
  `\\bpas de (?:merge|fusion)${ENDS}`, `\\b(?:do not|don't|dont|never|no|not) (?:merge|merging)${ENDS}`, '\\bje (?:(?:le|la) |l\')?(?:merge|fusionne)(?:rai)? moi[- ]meme\\b', "\\bi(?:'ll| will|'d rather| want to)? merge (?:it |this )?myself\\b", '\\bhold (?:off )?(?:on )?(?:the |this )?merg(?:e|ing)\\b',
].map((r) => new RegExp(r));
const UNLESS = /\b(?:avant|tant que|sans|before|until|unless|without)\b(.*)$/;
const NO_WAIT = /\bn'attend(?:s|ez|re)?(?! que)\b|\battend(?:s|ez) pas\b|\bne (?:pas|plus) (?:l'|les? |la )?attendre\b|\bsans attendre\b|\b(?:pas (?:besoin |la peine |utile )?|inutile )d'attendre\b|\b(?:do not|don't|dont|no need to|not|without|never) wait(?:ing)?\b/;
const WAIT = /\battend(?:s|ez|re)\b|\bwait for\b/;
const WITHOUT = /\b(?:sans|without|meme si|meme sans|even if|even without|even though|malgre|despite)\b(.*)$/;
const LOGIC = /\b(?:si|if|des que|as long as|as soon as|once|du moment que)\b.*\b(?:logi(?:que|c|cal)|coheren\w*|makes sense|tient la route)\b/;
const RED = /\brouges?\b|\bred\b|\bechou\w*|\bfail\w*|\bcasse\w*|\bbroken\b/;
const WHEN = /\b(?:si|if|quand|when|once|une fois|apres|after|des que|as soon as|as long as|lorsque|seulement|only|sauf|unless)\b/;
const YES = new RegExp(`^(?:(?:ok|oui|yes|go|lgtm|d'accord|c'est bon|parfait|peer|tu peux|vous pouvez|you can|you may|please|go ahead(?: and)?|pour|to|now|maintenant)[\\s,:.!]*)*(?:(?:le|la) |l')?${VERB}${ENDS}`);

// What one sentence orders. `pull`: it was written on the pull request, so it is about it; elsewhere, it must speak of the merge.
const orderedBy = (plain, { pull, about }) => {
  if (NEVER.some((r) => r.test(plain))) {
    // "Not before the CI": what is asked is to wait for it, and Peer can.
    const named = namedIn(plain.match(UNLESS)?.[1] ?? '').filter((n) => n in WAIVERS);
    return named.length > 0 ? [{ with: named }] : [{ merge: 'no' }];
  }
  const merges = MERGES.test(plain); const still = plain.match(NO_WAIT);
  if (still) {
    const after = plain.slice(still.index + still[0].length); const [first] = after.split(/\b(?:et|and|puis|then|mais|but)\b|,/); const strict = /\bci\b|\btests? unitaires?\b|\bunit tests?\b/.test(first);
    if (!TESTS.test(first) && !CI.test(first)) return [];
    // "The page does not wait for the checks" is about a product, not about this merge.
    if (!pull && !about && !strict) return [];
    return [{ without: ['ci', ...(LOGIC.test(plain) ? ['tests'] : [])] }, ...(merges ? [{ merge: 'yes' }] : [])];
  }
  if (WAIT.test(plain) && (pull || merges)) { const named = namedIn(plain.slice(plain.search(WAIT))).filter((n) => ['ci', 'tests'].includes(n)); if (named.length > 0) return [{ with: ['ci'] }]; }
  if (!merges) return [];
  const [, rest] = plain.match(WITHOUT) ?? []; const named = rest === undefined ? [] : namedIn(rest);
  if (named.length > 0) return RED.test(rest) && named.includes('ci') ? [{ unread: 'Peer never merges what the CI refuses' }] : [{ without: named.includes('tests') ? [...new Set(['ci', ...named])] : named }, { merge: 'yes' }];
  if (LOGIC.test(plain)) return [{ merge: 'yes', logic: true }];
  if (!pull) return [];
  // A condition that no program can check is a person's to lift.
  if (!YES.test(plain)) return [];
  if (!WHEN.test(plain)) return [{ merge: 'yes' }];
  return TESTS.test(plain) || CI.test(plain) ? [{ merge: 'yes' }, { with: ['ci'] }] : [{ merge: 'no', condition: true }];
};

// --- the lines that carry them ----------------------------------------------------------------------
// In an issue, or under the text a person accepts: "Effort: high", "Merge: without ci, tests", "Merge: no". Each says the
// whole of it. "Effort: 3 days" is none of them, and stays in the text.
const orderLine = (line) => {
  const [, name, said] = line.match(/^[ \t>*_-]*(effort|merge)[*_]*[ \t]*:[*_]*[ \t]*(.+?)[*_. \t]*$/i) ?? []; if (!name) return null;
  const words = said.toLowerCase().trim();
  if (name.toLowerCase() === 'effort') return EFFORTS.includes(words) ? [{ effort: words }] : null;
  if (['no', 'yes'].includes(words)) return [{ merge: words, only: words === 'yes' ? [] : undefined }];
  const items = words.match(/^without\s+(.+)$/)?.[1].split(/\s*,\s*|\s+and\s+/).filter(Boolean) ?? [];
  return items.length > 0 && items.every((i) => Object.hasOwn(WAIVERS, i)) ? [{ merge: 'yes', only: items }] : null;
};
export const withoutOrders = (body) => { const lines = String(body ?? '').split('\n'); const kept = lines.filter((l) => orderLine(l) === null); return kept.length === lines.length ? String(body ?? '') : kept.join('\n').replace(/\n{3,}/g, '\n\n').trim(); };

// --- what they come to ------------------------------------------------------------------------------
// The orders of one text, in the order they are said. In an issue only the lines are read, since the rest speaks of a product.
export const linesIn = (body) => String(body ?? '').split('\n').flatMap((l) => orderLine(l) ?? []);
export const ordersIn = (text, { pull = false } = {}) => {
  const all = sentences(text); const about = all.some((s) => MERGES.test(read(s))); const logic = all.some((s) => { const p = read(s); return MERGES.test(p) && LOGIC.test(p); });
  const found = all.flatMap((s) => orderLine(s) ?? [...efforts(read(s)), ...orderedBy(read(s), { pull, about })].map((o) => ({ ...o, words: s.slice(0, 200) })));
  // "Do not wait for the unit tests. Merge if the logic holds": what is judged is the logic, in two sentences as in one.
  return logic ? found.map((o) => (o.without?.includes('ci') && !o.without.includes('tests') ? { ...o, without: [...o.without, 'tests'] } : o)) : found;
};
// A text that only orders asks for nothing else: there is nothing in it to answer.
export const onlyOrders = (text) => { const all = sentences(text); const found = new Set(ordersIn(text, { pull: true }).map((o) => o.words)); return all.length > 0 && all.every((s) => found.has(s.slice(0, 200)) || orderLine(s)); };
// Each one speaks over those before it. → { effort, merge: 'no' | undefined, without, words, by }. `words`: the ones that hold it.
export const ordersFrom = (orders) => orders.reduce((all, o) => {
  const next = { ...all };
  if (o.effort) next.effort = o.effort;
  if (o.merge === 'no') Object.assign(next, { merge: 'no', words: o.words, by: o.by, condition: o.condition });
  if (o.merge === 'yes') Object.assign(next, { merge: undefined, words: undefined, by: undefined, condition: undefined });
  if (o.only) next.without = o.only;
  if (o.without) next.without = [...next.without, ...o.without];
  if (o.with) next.without = next.without.filter((w) => !(o.with.includes(w) || (w === 'tests' && o.with.includes('ci'))));
  return { ...next, without: Object.keys(WAIVERS).filter((w) => next.without.includes(w)) };
}, { without: [] });
// Whether an order gives Peer a right that it did not have: only whoever may merge may say it. The effort "sama" does, since
// Peer then merges by itself what is proven.
export const gives = (o) => Boolean(o.without?.length > 0 || o.only?.length > 0 || o.merge === 'yes' || o.effort === WHOLE);
// What accepting this text gives: a merge without a safeguard, a merge that Peer makes by itself, or nothing.
export const waives = (body) => linesIn(body).some((o) => o.only?.length > 0);
export const givesIn = (body) => { const o = ordersFrom(linesIn(body)); return waives(body) ? 'waives' : o.effort === WHOLE && o.merge !== 'no' ? 'merges' : null; };

// --- by itself --------------------------------------------------------------------------------------
// What a person who chose "sama" has said in advance: Peer takes the choices, and the media it makes need no look before the
// merge. What proves the work, and what protects the project, is not in this list.
export const ALONE = ['choices', 'media'];
// "Sama" starts by itself, unless the person wants to read first. Read wide: at worst, Peer waits for a word.
const FIRST = [
  /\battend(?:s|ez|re)?\b[^.!?]{0,20}\b(?:mon|ma|notre|que je|que j')\b/, /\b(?:wait|hold)\b[^.!?]{0,20}\b(?:my|for me|until i)\b/, /\b(?:avant de (?:commencer|demarrer|te lancer|lancer)|before (?:you )?(?:start|begin)(?:ning|ing)?)\b/,
  /\b(?:ne (?:commence|demarre|lance|fais)[a-z]* (?:rien|pas)|(?:do not|don't|dont) (?:start|begin|do anything))\b/, /\b(?:montre|propose|soumets|presente|demande)[a-z]*[- ](?:moi|nous)\b[^.!?]{0,40}\b(?:avant|d'abord)\b/, /\b(?:show|ask|send|propose)\b[^.!?]{0,40}\b(?:first|before)\b/,
  /\b(?:je (?:veux|voudrais|souhaite|dois|vais)|laisse[z]?[- ]moi|que je)\b[^.!?]{0,30}\b(?:lire|relise|relire|lise|valide|valider|voir|voie|approuve|approuver)\b/, /\b(?:let me|i (?:want|need|would like|'d like) to)\b[^.!?]{0,20}\b(?:read|review|see|approve|check)\b/, /\b(?:avec|apres|sous reserve de) mon (?:accord|feu vert|aval|ok)\b|\b(?:with|after) my (?:approval|go|ok|agreement)\b/,
];
export const readsFirst = (text) => sentences(text).some((s) => FIRST.some((r) => r.test(read(s))));
// Why a proposal waits for a person although its effort works alone, or null: it starts. `apart`: whoever asks may not steer
// the work here. `lead`: Peer asked itself, nobody else did. An issue is rewritten on GitHub, and a task under way is changed.
export const waitsFor = ({ words = '', body = '', apart, lead, issue, about }) => (apart ? 'whoever asks may not decide what Peer merges here' : lead ? 'Peer proposes it, and nobody asked for it yet' : issue !== undefined ? 'it rewrites an issue' : about ? 'it changes a task under way'
  : waives(body) ? 'it is merged without one of its safeguards' : readsFirst(words) ? 'you asked to read it first' : null);

export const orderLines = ({ effort, merge, without = [] }) => [...(effort ? [`Effort: ${effort}`] : []), ...(merge === 'no' ? ['Merge: no'] : without.length > 0 ? [`Merge: without ${without.join(', ')}`] : [])];
export const orderWords = ({ effort, merge, without = [] }) => [effort && `effort ${effort}`, merge === 'no' ? 'not merged by Peer' : without.length > 0 && `merged without ${without.map((w) => WAIVERS[w]).join(', nor ')}`].filter(Boolean).join('; ');
// What a person will accept, with what they ordered. A line that the model wrote itself is taken out: it orders nothing.
// `former`: the text that this one replaces, whose orders stay unless the words say otherwise.
export const withOrders = (body, words, { former = '', effort } = {}) => [withoutOrders(body), ...[orderLines(ordersFrom([...linesIn(former), ...(effort ? [{ effort }] : []), ...ordersIn(words)])).join('\n')].filter(Boolean)].join('\n\n');
// Two texts may differ by their orders alone.
export const ordersKey = (body) => orderLines(ordersFrom(linesIn(body))).join('\n');
