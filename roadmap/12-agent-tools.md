# 12 — More agent tools: denied by default, granted by the project file

## Where it stands (26 December 2026)

Written, with `test/tools.test.mjs`, against the settings each tool is given.
No real OpenCode or Claude Code session has run with a list yet: that they
refuse what is outside it rests on their own rules, and the sandbox stays the
wall. What differs from the design below:

- Two files may speak: `projects.<name>.grants` in `peer.yaml`, and `tools` in
  the project file, read from the base branch. The narrower one wins, and
  silence on both sides keeps today's behaviour.
- An MCP server is lent by the machine and named by the project, never
  described there.
- Codex and a tool of one's own cannot be held to a list: a project with one
  refuses them rather than pretend.
- The journal keeps the grants of each call of a task. Point 4 asked for each
  command and its result: the tools do not report them in one form, so they
  stay in the log of the step. `peer talk` and `peer design` have no journal.
- **Sharing MCP servers over the fleet: refused.** Peer would have to open a port on one machine that hands its tools, with its
  rights and secrets, to whatever a model on another machine asks, and guard it. Each machine declares its own servers. One
  that is made to be shared already has an address of its own: the command you declare may speak to it, and answers for it.

## Goal

Agents get more hands — shell, web, MCP servers — without ever getting
a hand the project did not lend.

## Today (measured)

- Agent templates in `src/agents.mjs` / `src/config.mjs` carry `web`,
  `mcp`, `env` per agent; the provider template advertises `tools: true`
  only for the local model.
- `POLICY` in `config.mjs` separates machine policy from project policy;
  a repository cannot grant itself a host command (hooks are machine-only).
- Sandbox rules live in `src/host.mjs` (seatbelt) and `src/sandboxed.py`.

## Design

1. **Tool grants live in the project file, never in the repo.** A
   project declares `tools: { shell: [commands], web: bool, mcp: [...] }`;
   the agent template intersects it with the machine policy — the
   narrower grant wins.
2. **Shell is a list, not a flag.** Only exact commands (with argument
   patterns) run; everything else is denied and logged to the journal.
3. **MCP servers are named, not inline.** A server must be declared in
   `peer.yaml` with a fixed command; the project file may enable a
   declared server, never define one.
4. **Every use is journaled.** Tool call, command, result code — facts,
   not transcripts (see `01-journal-and-compaction.md`).

## Tiers

- All profiles: same grants, same denials. Profile 128+ machines may
  run MCP servers on the `model`-role host and share them over the
  fleet.

## Proof

- `test/tools.test.mjs`: an unlisted command is denied and journaled;
  a project file cannot add a machine-only hook or an undefined MCP
  server.
- `peer doctor` lists the effective tool grants per project.

## Done when

An agent can run exactly the commands its project file lists — and a
repo edit that tries to widen them changes nothing.
