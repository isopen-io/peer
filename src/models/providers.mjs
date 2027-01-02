// THE PROVIDERS: who answers for a model that is not on this machine, in which language and at which address. Pure.
//
// A provider may speak several languages, its own first. Each address was read in a package that the provider, or a tool of the
// trade, publishes at npm, or asked of the provider itself (docs/settings/clouds.md says when and which). The others are not here.

// What each language adds to the address of its provider.
export const LANGUAGES = { openai: '/chat/completions', responses: '/responses', anthropic: '/messages' };

const every = (at, ...speaks) => Object.fromEntries(speaks.map((s) => [s, at]));
// `most`: how the longest answer is called in the language "openai", where it is not max_tokens. `bearer`: its key goes in the
// usual header even where it speaks "anthropic".
export const PROVIDERS = {
  anthropic: { at: every('https://api.anthropic.com/v1', 'anthropic') },
  openai: { at: every('https://api.openai.com/v1', 'responses', 'openai'), most: 'max_completion_tokens' },
  google: { at: every('https://generativelanguage.googleapis.com/v1beta/openai', 'openai') },
  mistral: { at: every('https://api.mistral.ai/v1', 'openai') },
  openrouter: { at: every('https://openrouter.ai/api/v1', 'openai', 'responses') },
  deepseek: { at: every('https://api.deepseek.com/v1', 'openai') },
  groq: { at: every('https://api.groq.com/openai/v1', 'openai'), most: 'max_completion_tokens' },
  together: { at: every('https://api.together.xyz/v1', 'openai') },
  xai: { at: every('https://api.x.ai/v1', 'responses', 'openai') },
  cerebras: { at: every('https://api.cerebras.ai/v1', 'openai') },
  deepinfra: { at: every('https://api.deepinfra.com/v1/openai', 'openai') },
  fireworks: { at: every('https://api.fireworks.ai/inference/v1', 'openai') },
  huggingface: { at: every('https://router.huggingface.co/v1', 'openai') },
  minimax: { at: { anthropic: 'https://api.minimax.io/anthropic/v1', ...every('https://api.minimax.io/v1', 'openai', 'responses') }, bearer: true },
  moonshot: { at: { openai: 'https://api.moonshot.ai/v1', anthropic: 'https://api.moonshot.ai/anthropic/v1', responses: 'https://api.moonshot.ai/v1' }, bearer: true },
  zai: { at: every('https://api.z.ai/api/paas/v4', 'openai') },
};

// What each tool speaks. A tool of your own is given one address, and the servers of a machine speak "openai" there.
// Without a tool, Peer itself asks, in the language that src/models/talk.mjs holds.
const TOOLS = { opencode: ['openai', 'anthropic'], claude: ['anthropic'], codex: ['responses'] };
const ITSELF = ['openai', 'anthropic'];
export const spokenBy = (tool) => (tool === undefined ? ITSELF : Object.hasOwn(TOOLS, tool) ? TOOLS[tool] : ['openai']);
// The language they share: the one the provider prefers, which loses nothing of what its model can do.
export const languageOf = (tool, provider) => Object.keys(provider.at).find((s) => spokenBy(tool).includes(s));
// Said when they share none, with what fits.
export const misfit = (tool, provider) => {
  if (languageOf(tool, provider)) return null;
  const they = Object.keys(provider.at); const fits = Object.keys(TOOLS).filter((t) => languageOf(t, provider));
  const who = tool === undefined ? 'Peer itself speaks' : `the tool ${tool} speaks`;
  return `${who} ${spokenBy(tool).join(' or ')}, and the provider "${provider.name}" ${they.join(' and ')}: ${[fits.length > 0 && tool !== undefined ? `give it the tool ${[...fits, ...(they.includes('openai') ? ['one of your own'] : [])].join(' or ')}` : '', 'choose a model of another provider', 'or name a gateway that translates as one more provider'].filter(Boolean).join(', ')}`;
};

// --- where an address is ----------------------------------------------------------------------------
const OWN_NAMES = ['.local', '.lan', '.internal', '.home.arpa', '.localhost', '.ts.net'];
const privateNumber = ([a, b]) => a === 127 || a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31) || (a === 169 && b === 254) || (a === 100 && b >= 64 && b <= 127) || (a === 0 && b === 0);
// Of this machine or of its own network. A name that only the world's directory knows is not.
export const isPrivate = (url) => {
  const host = (() => { try { return new URL(url).hostname.toLowerCase().replace(/\.$/, ''); } catch { return ''; } })();
  if (host.startsWith('[')) { const six = host.slice(1, -1); const four = six.match(/^::ffff:([0-9a-f]+):([0-9a-f]+)$/); return six === '::1' || six === '::' || /^f[cd]|^fe[89ab]/.test(six) || (four !== null && privateNumber([parseInt(four[1], 16) >> 8, parseInt(four[1], 16) & 255])); }
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) return privateNumber(host.split('.').map(Number));
  return host !== '' && (!host.includes('.') || OWN_NAMES.some((end) => host.endsWith(end)));
};
// A server of this network that asks for no key is not "elsewhere": nothing leaves for a stranger. One that asks for a key, even
// here, is often a gateway to somebody else. `agent` is what resolveAgent gives; `keyed` says whether a key is kept for it.
export const isElsewhere = ({ url, provider }, keyed = false) => keyed || !isPrivate(provider?.at ?? url);

// --- what peer.yaml says of them --------------------------------------------------------------------
// The address is what comes before the path of its language. One that is only a name gets the usual /v1.
const addressOf = (url) => { const clean = url.replace(/\/+$/, ''); return new URL(clean).pathname === '/' ? `${clean}/v1` : clean; };
// A provider by its name: what is built in, changed by what peer.yaml says. Null when nobody knows it.
export const providerNamed = (name, all = {}) => {
  const own = Object.hasOwn(all, name) ? all[name] : undefined; const known = Object.hasOwn(PROVIDERS, name) ? PROVIDERS[name] : undefined;
  if (!own && !known) return null;
  const speaks = own?.speaks === undefined ? Object.keys(known?.at ?? { openai: '' }) : [own.speaks].flat();
  const at = Object.fromEntries(speaks.map((s) => [s, own?.url !== undefined ? addressOf(own.url) : known?.at[s]]).filter(([, a]) => a));
  const itself = own?.url === undefined ? known : undefined;
  // `key` says where the key is: a name of the environment, a command, or Peer's own file. One that is built in cannot do without;
  // another may have none, and then none is asked for.
  return { name, at, key: own?.key ?? { kept: true }, needed: Boolean(own?.key ?? itself), ...(own?.header && { header: own.header }), ...(itself && { most: itself.most ?? 'max_tokens' }), ...(itself?.bearer && { bearer: true }) };
};
// What an agent keeps of it, for the language it speaks: one address, and the header that carries the key.
export const spokenTo = ({ name, at, key, needed, header, most, bearer }, speaks) => ({ name, at: at[speaks], key, needed, header: header ?? (speaks === 'anthropic' && !bearer ? 'x-api-key' : 'authorization'), ...(most && { most }) });

const isMap = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const urlProblem = (url) => {
  if (typeof url !== 'string') return 'expected an address such as https://models.example.com/v1';
  const u = (() => { try { return new URL(url); } catch { return null; } })();
  if (!u || !['https:', 'http:'].includes(u.protocol)) return 'expected an address such as https://models.example.com/v1';
  if (u.username || u.password) return 'no password in an address: "peer keys add" keeps the key';
  if (u.search || u.hash) return 'expected an address without "?" or "#"';
  if (Object.values(LANGUAGES).some((p) => u.pathname.replace(/\/+$/, '').endsWith(p))) return `give what comes before ${Object.values(LANGUAGES).join(', ')}`;
  return u.protocol === 'http:' && !isPrivate(url) ? 'use https: a key and your code would travel in clear' : null;
};
// Nothing here repeats what was written for a key: it may be the key itself.
const keyProblem = (key, name) => {
  const says = `say where it is, { env: NAME } or { command: "…" }, or nothing and "peer keys add ${name}": never the key itself`;
  if (!isMap(key) || Object.keys(key).length !== 1 || !['env', 'command'].includes(Object.keys(key)[0])) return says;
  if (key.env !== undefined) return typeof key.env === 'string' && /^[A-Z][A-Z0-9_]{0,63}$/.test(key.env) ? null : `env: give the name of an environment variable, never the key itself`;
  return typeof key.command === 'string' && key.command.trim() !== '' ? null : says;
};
export const providerProblems = (all) => (isMap(all) ? Object.entries(all) : []).flatMap(([name, p]) => {
  const at = `providers.${name}`; if (!isMap(p)) return [];
  const known = Object.hasOwn(PROVIDERS, name) ? PROVIDERS[name] : undefined; const speaks = p.speaks === undefined ? [] : [p.speaks].flat();
  return [
    ...(!/^[a-z0-9][a-z0-9-]*$/.test(name) ? [`${at}: use lower-case letters, digits and dashes`] : []),
    ...(p.speaks !== undefined && (speaks.length === 0 || speaks.some((s) => typeof s !== 'string' || !Object.hasOwn(LANGUAGES, s))) ? [`${at}.speaks: expected ${Object.keys(LANGUAGES).join(', ')}, or a list of them`] : []),
    ...(p.url === undefined && !known ? [`${at}.url: missing (built in: ${Object.keys(PROVIDERS).join(', ')})`] : []),
    ...(p.url === undefined && known ? speaks.filter((s) => typeof s === 'string' && Object.hasOwn(LANGUAGES, s) && !known.at[s]).map((s) => `${at}.speaks: "${name}" has no known address for ${s}, give its url`) : []),
    ...(p.url !== undefined && urlProblem(p.url) ? [`${at}.url: ${urlProblem(p.url)}`] : []),
    ...(p.key !== undefined && keyProblem(p.key, name) ? [`${at}.key: ${keyProblem(p.key, name)}`] : []),
    ...(p.header !== undefined && !(typeof p.header === 'string' && /^[A-Za-z][A-Za-z0-9-]{0,63}$/.test(p.header)) ? [`${at}.header: expected the name of a header, such as api-key`] : []),
  ];
});
