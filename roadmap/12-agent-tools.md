# 12 — More agent tools: denied by default, granted by the project file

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
