// THE HANDS OF AN AGENT: which commands, which servers, whether the web, and whether a model that is elsewhere.
//
// Two files may speak. `projects.<name>.grants` in peer.yaml is this machine's word, `tools` in the project file is the
// project's, read from its base branch. A file that says nothing has no opinion; when both speak, the narrower one wins.
// A project can name a server this machine describes and lends it: it never describes one. The sandbox stays the wall:
// these lists spare the model useless attempts, and say afterwards what it had.

import { createHash } from 'node:crypto';

// The exact command, or its first words with " *" at the end. Nothing a shell or a tool's own rules would read otherwise.
export const COMMAND = /^[\w./:@%+=~-]+( [\w./:@%+=~-]+)*( \*)?$/;
export const commandProblem = (c) => (typeof c === 'string' && COMMAND.test(c) ? null : 'expected a command in plain words, such as "npm test", or "npm test *" to allow what follows');
// Tools that can be held to a list of commands. Codex has no such list, and a tool of your own does what its command says.
export const HOLDS = ['opencode', 'claude'];

const covers = (wide, narrow) => wide === narrow || (wide.endsWith(' *') && (narrow === wide.slice(0, -2) || narrow.startsWith(wide.slice(0, -1))));
const both = (a, b) => (a === undefined || b === undefined ? a ?? b
  : [...new Set([...a.filter((x) => b.some((y) => covers(y, x))), ...b.filter((x) => a.some((y) => covers(y, x)))])]);

// Whether the code of a project may go to a model that is elsewhere. Naming one in peer.yaml says yes; a "no" of anybody wins.
export const cloudGranted = (own, asked) => own?.cloud !== false && asked?.cloud !== false;
export const noCloud = (model, who) => `"${model}" is elsewhere, and ${who} refuses a model of the cloud: name one of this machine or of your network ("use" and "agents" in peer.yaml, "peer models" lists them), or take the refusal away`;

// → null when nobody says anything: an agent then has what peer.yaml gives it, as before.
export const grantsFor = (servers = {}, own, asked) => {
  if (own === undefined && asked === undefined) return null;
  const lent = own?.mcp ?? []; const named = (list) => Object.fromEntries(list.filter((n) => Object.hasOwn(servers, n)).map((n) => [n, servers[n]]));
  return {
    shell: both(own?.shell, asked?.shell) ?? null, web: own?.web !== false && asked?.web !== false, cloud: cloudGranted(own, asked),
    // What this machine lends, unless the project asks for less. `only` narrows the servers an agent has of its own.
    mcp: named(asked?.mcp ? lent.filter((n) => asked.mcp.includes(n)) : lent), only: asked?.mcp ?? null,
    refused: (asked?.mcp ?? []).filter((n) => !lent.includes(n) || !Object.hasOwn(servers, n)),
  };
};

// The agent, with these grants. `always` are Peer's own programs, without which a step cannot be done.
export const withGrants = (agent, grants, always = []) => {
  if (!grants) return agent;
  const { shell, web, mcp, only } = grants;
  const servers = { ...Object.fromEntries(Object.entries(agent.mcp).filter(([n]) => !only || only.includes(n))), ...mcp };
  return {
    ...agent, web: agent.web && web, mcp: servers, ...(shell ? { shell: [...shell, ...always] } : {}),
    ...(shell ? { instructions: `${agent.instructions ? `${agent.instructions}\n\n` : ''}Here you may run these shell commands and no other, one at a time: ${shell.length > 0 ? shell.map((c) => `\`${c}\``).join(', ') : 'none'}. Read and search files with your own tools.` } : {}),
    granted: { shell: shell ?? 'any', web: agent.web && web, mcp: Object.keys(servers).sort() },
  };
};
export const cannotHold = (agent) => (agent.shell && !HOLDS.includes(agent.tool) ? `${agent.tool} cannot be held to a list of commands, and this project has one: give the agent "${agent.name}" the tool ${HOLDS.join(' or ')}, or take the list away` : null);
// What the journal keeps: the lists, and one word that says whether they changed.
export const grantFacts = ({ granted, tool }) => ({ tool, ...granted, hash: createHash('sha256').update(JSON.stringify(granted)).digest('hex').slice(0, 12) });

export const sayGrants = (g) => [`shell: ${g.shell ? g.shell.join(', ') || 'none' : 'any command, inside the sandbox'}`, `web: ${g.web ? 'as each agent says' : 'no'}`, ...(g.cloud ? [] : ['a model elsewhere: no']), `MCP: ${Object.keys(g.mcp).join(', ') || 'none lent'}`].join(' · ');
export const linesFor = (name, g) => (g === null ? [] : [
  { ok: true, good: `${name}: ${sayGrants(g)}` },
  ...g.refused.map((s) => ({ ok: true, good: `${name} asks for the MCP server "${s}", which this machine does not lend it (mcp, and projects.${name}.grants.mcp)` })),
]);
// Said by `peer doctor`, for each project where somebody says something.
export const doctorLines = async () => {
  const [{ machine, HOME, readProjectFile }, { existsSync }, { join }] = await Promise.all([import('./config.mjs'), import('node:fs'), import('node:path')]);
  const m = machine();
  return Object.entries(m.projects).flatMap(([name, own]) => {
    const file = ['project.yaml', 'repo/.peer/project.yaml'].map((f) => join(HOME, 'projects', name, f)).find((f) => existsSync(f));
    // A project file that cannot be read is said with the project itself.
    let asked; try { asked = file && readProjectFile(file).tools; } catch { return []; }
    return linesFor(name, grantsFor(m.mcp, own.grants, asked));
  });
};
