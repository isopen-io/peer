// WHAT NO OBSERVATION REPEATS: a key, a token or a password that went past. Whoever reads the report learns that one was there, and not
// what it is. What is seen of an exchange goes further: names and shapes, and never a value (src/observe/contract.mjs).

const VALUE = '‹hidden›';
const SHAPES = [
  /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----[\s\S]{0,8000}?(?:-----END (?:[A-Z]+ )*PRIVATE KEY-----|$)/g, /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g, /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_\w{40,})/g, /\bglpat-[\w-]{20,}/g, /\bxox[abprs]-[\w-]{10,}/g, /\b[sr]k_(?:live|test)_[0-9A-Za-z]{16,}/g, /\bAIza[\w-]{35}/g, /\bsk-(?=[\w-]{0,200}\d)(?:ant-|proj-)?[\w-]{32,}/g,
  /\beyJ[\w-]{8,2000}\.[\w-]{4,4000}\.[\w-]{0,2000}/g,
];
// What a name announces, and an address that carries its own account.
const NAMED = /((?:pass(?:word|wd|phrase)?|secret|token|api[_-]?key|private[_-]?key|access[_-]?key|credentials?|authorization|cookie|session(?:id)?|signature|sig)["']?\s{0,3}(?:[:=]|=>)\s{0,3}["']?)(?!\s|%|\$|\{|<|‹)((?:(?:bearer|basic|token)\s+)?[^\s"'&,;<>}]{6,4000})/gi;
const ACCOUNT = /(\b[a-z][a-z0-9+.-]{1,20}:\/\/[^\s:/@]{0,200}:)([^\s/@]{1,400})(?=@)/gi;
const BEARER = /\b((?:bearer|basic)\s+)([\w.~+/=-]{8,4000})/gi;

// → { text, hidden: how many were }
export const hide = (given) => {
  let hidden = 0; const took = () => { hidden += 1; return VALUE; }; let text = String(given);
  for (const r of SHAPES) text = text.replace(r, took);
  for (const r of [ACCOUNT, BEARER, NAMED]) text = text.replace(r, (all, name, value) => (value.includes(VALUE) ? all : `${name}${took()}`));
  return { text, hidden };
};
