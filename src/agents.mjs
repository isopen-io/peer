// THE AGENTS: who works, with which tool, which model and which rights. All of it comes from peer.yaml.
//
// A tool is a program that drives a model: OpenCode, Claude Code and Codex are built in, and any other one can be
// described by its command. Every tool runs in the same sandbox, whatever its own settings say.

import { homedir } from 'node:os';
import { join } from 'node:path';
import { DEFAULT_MODEL, fill } from './rules.mjs';
import { cannotHold } from './grants.mjs';
import { languageOf, misfit, providerNamed, spokenTo } from './models/providers.mjs';

export const BUILT_IN = ['opencode', 'claude', 'codex'];
// The sandbox already makes the repository read-only; these spare the model a useless attempt.
const NEVER = ['git push *', 'git commit *', 'git checkout *', 'git reset *', 'git stash *', 'gh *'];
// A command allowed with what follows is allowed alone too.
const allowed = (agent) => agent.shell.flatMap((c) => (c.endsWith(' *') ? [c.slice(0, -2), c] : [c]));
const denied = (agent) => [...NEVER, ...(agent.deny_commands ?? [])];

// A name of the catalogue says everything about its model: where it answers, and its context. Anything else is the model's own identifier.
// With a provider, `speaks` and `provider` say in which language, where and with which key; without one, a server speaks the language of its tool.
export const resolveAgent = (name, { agents, engine, models = {}, providers = {} }) => {
  const { model, url, context, ...rest } = agents[name];
  const local = `http://127.0.0.1:${engine.port}`;
  // A model of this Mac sees pictures unless its command turns that off; for another server, "vision" says it.
  const sees = (own, serve) => own ?? !/--language-only/.test(serve ?? '');
  const known = model !== undefined && Object.hasOwn(models, model) ? models[model] : undefined;
  if (known?.provider) {
    const provider = providerNamed(known.provider, providers); const wrong = provider ? misfit(rest.tool, provider) : `"${known.provider}" is not a provider`; if (wrong) throw new Error(`the model "${model}": ${wrong}`);
    const speaks = languageOf(rest.tool, provider); const to = spokenTo(provider, speaks);
    return { name, edit: true, web: false, mcp: {}, env: {}, ...rest, entry: model, model: known.model, url: to.at.replace(/\/v1$/, ''), context: known.context ?? engine.context, vision: known.vision ?? false, speaks, provider: to, ...(known.price && { price: known.price }) };
  }
  if (known || model === DEFAULT_MODEL) return { name, edit: true, web: false, mcp: {}, env: {}, ...rest, entry: model, model: known?.model ?? engine.model, url: (known?.url ?? local).replace(/\/$/, ''), context: known?.context ?? engine.context, vision: known?.url ? known.vision ?? false : sees(known ? known.vision : engine.vision, known?.serve ?? engine.serve) };
  const a = agents[name];
  return { name, edit: true, web: false, mcp: {}, env: {}, vision: a.url ? false : sees(engine.vision, engine.serve), ...a, model: a.model ?? engine.model, url: (a.url ?? local).replace(/\/$/, ''), context: a.context ?? engine.context };
};

// The agent of a step: the one it names, or the first, with the model of the step when it has its own.
export const agentOf = (all, name, model) => {
  const found = name && Object.hasOwn(all.agents, name) ? name : Object.keys(all.agents)[0];
  return resolveAgent(found, model === undefined ? all : { ...all, agents: { ...all.agents, [found]: { ...all.agents[found], model } } });
};

// OpenCode speaks to each server in the language that it prefers.
const PACKAGES = { anthropic: '@opencode/ai/providers/anthropic-compatible' };
export const opencodeConfig = (template, agent) => ({
  ...template,
  websearch: agent.web ? { provider: agent.search ?? 'exa' } : false,
  providers: { local: { ...template.providers.local, ...(PACKAGES[agent.speaks] && { package: PACKAGES[agent.speaks] }), settings: { baseURL: `${agent.url}/v1`, apiKey: 'local' }, models: { model: { name: agent.model, modelID: agent.model, capabilities: { input: agent.vision ? ['text', 'image'] : ['text'], output: ['text'], tools: true }, limit: { context: agent.context, output: 16384 } } } } },
  policies: [
    ...template.policies,
    ...(agent.web ? [] : ['webfetch:*', 'websearch:*'].map((resource) => ({ action: 'tool.use', resource, effect: 'deny' }))),
    // The last rule that matches decides: everything is closed, the list is opened, and what is never allowed is closed again.
    ...(agent.shell ? [{ action: 'tool.use', resource: 'shell:*', effect: 'deny' }, ...allowed(agent).map((c) => ({ action: 'tool.use', resource: `shell:${c}`, effect: 'allow' }))] : []),
    ...denied(agent).map((c) => ({ action: 'tool.use', resource: `shell:${c}`, effect: 'deny' })),
  ],
  mcp: { servers: Object.fromEntries(Object.entries(agent.mcp).map(([name, s]) => [name, s.url
    ? { type: 'remote', url: s.url, ...(s.headers ? { headers: s.headers } : {}) } : { type: 'local', command: s.command, ...(s.env ? { environment: s.env } : {}) }])) },
});

const claude = (agent, { prompt, box }) => {
  const off = [...(agent.web ? [] : ['WebSearch', 'WebFetch']), ...(agent.edit ? [] : ['Edit', 'Write', 'NotebookEdit']), ...denied(agent).map((c) => `Bash(${c})`)];
  const servers = Object.fromEntries(Object.entries(agent.mcp).map(([name, s]) => [name, s.url
    ? { type: 'http', url: s.url, ...(s.headers ? { headers: s.headers } : {}) } : { command: s.command[0], args: s.command.slice(1), ...(s.env ? { env: s.env } : {}) }]));
  return {
    // `--bare`: no CLAUDE.md (a large one can fill the context alone), no extensions, no keychain.
    cmd: ['claude', '--bare', '-p', prompt, '--model', agent.model, '--permission-mode', agent.shell ? 'dontAsk' : 'bypassPermissions', '--append-system-prompt-file', join(box, 'config/opencode/AGENTS.md'),
      '--strict-mcp-config', ...(Object.keys(servers).length > 0 ? ['--mcp-config', JSON.stringify({ mcpServers: servers })] : []), '--no-session-persistence',
      // Without the bypass, only what is named here runs; the rest is refused without a question.
      ...(agent.shell ? ['--allowedTools', 'Read', 'Glob', 'Grep', ...(agent.edit ? ['Edit', 'Write', 'NotebookEdit'] : []), ...(agent.web ? ['WebSearch', 'WebFetch'] : []), ...Object.keys(servers).map((n) => `mcp__${n}`), ...allowed(agent).map((c) => `Bash(${c})`)] : []),
      '--disallowedTools', ...off],
    env: {
      CLAUDE_CONFIG_DIR: join(box, 'claude'), CLAUDE_CODE_TMPDIR: join(box, 'tmp'), ANTHROPIC_BASE_URL: agent.url, ANTHROPIC_API_KEY: 'local',
      ANTHROPIC_DEFAULT_OPUS_MODEL: agent.model, ANTHROPIC_DEFAULT_SONNET_MODEL: agent.model, ANTHROPIC_DEFAULT_HAIKU_MODEL: agent.model,
      CLAUDE_CODE_MAX_CONTEXT_TOKENS: String(agent.context), CLAUDE_CODE_AUTO_COMPACT_WINDOW: String(agent.context),
      CLAUDE_CODE_DISABLE_EXPERIMENTAL_BETAS: '1', CLAUDE_CODE_ATTRIBUTION_HEADER: '0',
      CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1', DISABLE_AUTOUPDATER: '1',
    },
    read: [join(homedir(), '.local/share/claude'), join(homedir(), '.local/bin')],
  };
};

const toml = (v) => (Array.isArray(v) ? `[${v.map(toml).join(',')}]` : typeof v === 'object' ? `{${Object.entries(v).map(([k, x]) => `${JSON.stringify(k)}=${toml(x)}`).join(',')}}` : JSON.stringify(v));
const codex = (agent, { prompt, box }) => {
  const settings = {
    model: agent.model, model_provider: 'local', web_search: agent.web ? 'live' : 'disabled',
    'model_providers.local': { name: 'Local', base_url: `${agent.url}/v1`, env_key: 'LOCAL_KEY', wire_api: 'responses' },
    model_context_window: agent.context, model_auto_compact_token_limit: Math.floor(agent.context * 0.9),
    ...Object.fromEntries(Object.entries(agent.mcp).map(([name, s]) => [`mcp_servers.${name}`, s.url
      ? { url: s.url, ...(s.headers ? { http_headers: s.headers } : {}) } : { command: s.command[0], args: s.command.slice(1), ...(s.env ? { env: s.env } : {}) }])),
  };
  return {
    // Codex's own sandbox does not nest inside ours: nono is the one that protects.
    cmd: ['codex', ...Object.entries(settings).flatMap(([k, v]) => ['-c', `${k}=${toml(v)}`]), 'exec', '--dangerously-bypass-approvals-and-sandbox', '--skip-git-repo-check', '--ephemeral', prompt],
    env: { CODEX_HOME: join(box, 'codex'), LOCAL_KEY: 'local' }, read: [],
  };
};

export const agentCommand = (agent, tools, { prompt, title, box }) => {
  const loose = cannotHold(agent); if (loose) throw new Error(loose);
  const built = {
    opencode: () => ({ cmd: ['opencode', 'run', '--standalone', '--auto', '--agent', agent.edit ? 'build' : 'reviewer', '--model', 'local/model', '--title', title, prompt], env: {}, read: [] }),
    claude: () => claude(agent, { prompt, box }), codex: () => codex(agent, { prompt, box }),
  };
  const own = tools[agent.tool];
  const values = { prompt, title, model: agent.model, url: agent.url, context: agent.context, rules: join(box, 'config/opencode/AGENTS.md'), box };
  const { cmd, env, read } = own
    ? { cmd: ['/bin/sh', '-c', fill(own.run, values)], env: Object.fromEntries(Object.entries(own.env ?? {}).map(([k, v]) => [k, fill(v, values, { quoted: false })])), read: (own.read ?? []).map((d) => d.replace(/^~(?=\/)/, homedir())) }
    : (built[agent.tool] ?? (() => { throw new Error(`unknown tool: ${agent.tool}`); }))();
  return { cmd, env: { ...env, ...agent.env }, read };
};
