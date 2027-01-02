// THE LANGUAGE BETWEEN AGENTS: A2A 1.0, the open protocol of the Linux Foundation. The card that says what an agent does, the
// messages, the tasks and their states, and the JSON-RPC envelope. Pure: no input, no output.
//
// What comes from the other side is hostile: each field is read by its form, cut, and its hidden characters shown. Peers speak the
// same language among themselves, with one extension for what makes a contract (contract.mjs).

import { randomUUID } from 'node:crypto';
import { exact } from '../rules.mjs';

export const VERSION = '1.0';
export const EXTENSION = 'https://github.com/isopen-io/peer/blob/main/docs/work/team.md#the-extension';
export const CARD_PATH = '/.well-known/agent-card.json';
export const TYPE = 'application/json';

// --- what goes wrong, by its number ------------------------------------------------------------------
export const FAULTS = {
  parse: -32700, request: -32600, method: -32601, params: -32602, internal: -32603, 'no-task': -32001, 'not-cancelable': -32002, push: -32003,
  unsupported: -32004, type: -32005, answer: -32006, 'no-card': -32007, extension: -32008, version: -32009,
};
export class Fault extends Error { constructor(name, words) { super(words); this.name = 'Fault'; this.fault = name; this.code = FAULTS[name] ?? FAULTS.internal; } }
const fault = (name, words) => { throw new Fault(name, words); };

// --- reading what others wrote ------------------------------------------------------------------------
const MOST = { words: 60_000, line: 300, parts: 20, skills: 40, tasks: 100, bytes: 6_000_000 };
const isMap = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const at = (v, name) => (isMap(v) && Object.hasOwn(v, name) ? v[name] : undefined);
export const wordsOf = (v, most = MOST.words) => (typeof v === 'string' ? exact(v.slice(0, most).replaceAll('\r\n', '\n')).slice(0, most) : '');
const line = (v, most = MOST.line) => wordsOf(v, most).replace(/\s+/g, ' ').trim();
const list = (v, most) => (Array.isArray(v) ? v.slice(0, most) : []);
// A name that the other side gave: it is compared and written in files, so nothing else than these characters.
export const isId = (v) => typeof v === 'string' && /^[A-Za-z0-9][\w.:-]{0,127}$/.test(v);
// Data is words, numbers, lists and maps, not deeper than a contract is.
const deep = (v, left = 8) => (left === 0 ? true : v !== null && typeof v === 'object' && Object.values(v).some((x) => deep(x, left - 1)));
export const plainData = (v) => (isMap(v) && !deep(v) ? v : null);

// --- the states of a task ------------------------------------------------------------------------------
export const STATES = ['submitted', 'working', 'input-required', 'completed', 'failed', 'canceled', 'rejected', 'auth-required'];
export const OVER = ['completed', 'failed', 'canceled', 'rejected'];
const onWire = (s) => `TASK_STATE_${s.toUpperCase().replaceAll('-', '_')}`;
const stateFrom = (v) => STATES.find((s) => onWire(s) === v) ?? null;

// --- messages ------------------------------------------------------------------------------------------
export const textPart = (text) => ({ text: String(text) });
export const dataPart = (data) => ({ data, mediaType: TYPE });
export const filePart = (name, type, bytes) => ({ raw: Buffer.from(bytes).toString('base64'), filename: name, mediaType: type });
const readPart = (p) => {
  const type = line(at(p, 'mediaType'), 100); const name = line(at(p, 'filename'), 200);
  if (typeof at(p, 'text') === 'string') return { text: wordsOf(p.text) };
  if (at(p, 'data') !== undefined) { const data = plainData(p.data); return data ? { data } : { other: 'data that is not a map, or too deep' }; }
  if (typeof at(p, 'raw') === 'string') return p.raw.length <= MOST.bytes * 4 / 3 + 4 && /^[A-Za-z0-9+/_-]*={0,2}$/.test(p.raw) ? { bytes: Buffer.from(p.raw, 'base64'), name, type } : { other: 'a file that is too large, or not written in base64' };
  // An address is never followed: what it holds was not sent.
  if (typeof at(p, 'url') === 'string') return { other: `a file at ${line(p.url, 200)}, which Peer does not fetch` };
  return { other: 'a part that cannot be read' };
};
// `said`: what the extension carries, one map with its `kind`.
export const message = ({ role = 'agent', words = null, said = null, files = [], id = randomUUID(), context = null, task = null, more = null }) => ({
  messageId: id, role: role === 'user' ? 'ROLE_USER' : 'ROLE_AGENT', ...(context && { contextId: context }), ...(task && { taskId: task }),
  parts: [...(words ? [textPart(words)] : []), ...(said ? [dataPart(said)] : []), ...files],
  ...(said && { extensions: [EXTENSION] }), ...(more && { metadata: more }),
});
const gathered = (parts) => ({
  words: parts.flatMap((p) => (p.text === undefined ? [] : [p.text])).join('\n\n').slice(0, MOST.words), data: parts.flatMap((p) => (p.data ? [p.data] : [])),
  files: parts.flatMap((p) => (p.bytes ? [p] : [])), other: parts.flatMap((p) => (p.other ? [p.other] : [])),
});
export const readMessage = (v) => {
  if (!isMap(v)) fault('params', 'it holds no message'); if (!isId(v.messageId)) fault('params', 'the message has no name of its own (messageId)');
  if (!Array.isArray(v.parts) || v.parts.length === 0) fault('params', 'the message holds nothing'); if (v.parts.length > MOST.parts) fault('params', `a message holds ${MOST.parts} parts at most`);
  const name = (k) => (v[k] === undefined || v[k] === '' || v[k] === null ? null : isId(v[k]) ? v[k] : fault('params', `"${k}" is not a name`)); const read = gathered(v.parts.map(readPart));
  return { id: v.messageId, role: v.role === 'ROLE_AGENT' ? 'agent' : 'user', context: name('contextId'), task: name('taskId'), ...read, more: plainData(v.metadata) ?? {},
    said: list(v.extensions, 20).includes(EXTENSION) ? read.data.find((d) => typeof d.kind === 'string') ?? null : null };
};

// --- tasks ---------------------------------------------------------------------------------------------
// `result`: what a task that is completed brings, in one artifact.
export const task = ({ id, context = id, state, said = null, words = null, at: when = Date.now(), result = null }) => ({
  id, contextId: context, status: { state: onWire(state), timestamp: new Date(when).toISOString(), ...((said || words) && { message: message({ words, said, context, task: id }) }) },
  ...(result && { artifacts: [{ artifactId: `${id}-result`, name: result.name ?? 'result', parts: message({ words: result.words ?? null, said: result.said ?? null, files: result.files ?? [] }).parts, ...(result.said && { extensions: [EXTENSION] }) }] }),
});
export const readTask = (v) => {
  if (!isMap(v) || !isId(v.id) || !isMap(v.status)) fault('answer', 'its answer is not a task'); const state = stateFrom(v.status.state) ?? fault('answer', 'its task is in no state that exists');
  const status = isMap(v.status.message) ? gathered(list(v.status.message.parts, MOST.parts).map(readPart)) : gathered([]); const ours = (data) => data.find((d) => typeof d.kind === 'string') ?? null;
  const made = list(v.artifacts, MOST.parts).filter(isMap).map((a) => gathered(list(a.parts, MOST.parts).map(readPart))); const when = Date.parse(at(v.status, 'timestamp'));
  return { id: v.id, context: isId(v.contextId) ? v.contextId : null, state, at: Number.isFinite(when) ? when : null, words: status.words, said: ours(status.data),
    result: { words: made.map((m) => m.words).filter(Boolean).join('\n\n').slice(0, MOST.words), said: ours(made.flatMap((m) => m.data)), files: made.flatMap((m) => m.files) } };
};
// What answers a message is a task, or a message when there was nothing to keep.
export const readSent = (v) => {
  if (isMap(at(v, 'task'))) return { task: readTask(v.task), message: null }; if (!isMap(at(v, 'message'))) fault('answer', 'its answer is neither a task nor a message');
  try { return { task: null, message: readMessage(v.message) }; } catch (e) { return fault('answer', e.message); }
};

// --- the envelope ---------------------------------------------------------------------------------------
export const call = (method, params, id = randomUUID()) => ({ jsonrpc: '2.0', id, method, params });
const isCallId = (v) => v === null || Number.isSafeInteger(v) || (typeof v === 'string' && v.length <= 200);
// → { id, method, params }. `id` is on the fault too: an answer names the call it answers.
export const readCall = (v) => {
  const id = isMap(v) && isCallId(v.id) ? v.id : null; const no = (name, words) => { const f = new Fault(name, words); f.id = id; throw f; };
  if (Array.isArray(v)) no('request', 'one call at a time'); if (!isMap(v) || v.jsonrpc !== '2.0' || typeof v.method !== 'string' || v.id === undefined || !isCallId(v.id)) no('request', 'this is not a call of JSON-RPC 2.0');
  if (v.params !== undefined && !isMap(v.params)) no('params', '"params" is a map');
  return { id, method: v.method.slice(0, 100), params: v.params ?? {} };
};
export const answered = (id, result) => ({ jsonrpc: '2.0', id, result });
export const faulted = (id, e) => ({ jsonrpc: '2.0', id: id ?? null, error: { code: e instanceof Fault ? e.code : FAULTS.internal, message: e instanceof Fault ? e.message : 'this agent failed: its owner sees why' } });
// The result, or the fault in the words of the other side.
export const readAnswer = (v, id) => {
  if (!isMap(v) || v.jsonrpc !== '2.0') fault('answer', 'its answer is not one of JSON-RPC 2.0'); const code = at(v.error, 'code');
  if (isMap(v.error)) fault(Object.keys(FAULTS).find((n) => FAULTS[n] === code) ?? 'internal', line(v.error.message) || `it refused, number ${Number.isSafeInteger(code) ? code : 'unknown'}`);
  if (v.id !== id) fault('answer', 'its answer is for another call'); if (v.result === undefined) fault('answer', 'its answer holds nothing'); return v.result;
};
// A caller that names no version speaks the one before (0.3), as the protocol says.
export const versionProblem = (header) => (String(header ?? '').split(',').map((s) => s.trim()).some((s) => /^1(\.\d+)?$/.test(s)) ? null : new Fault('version', `this agent speaks A2A ${VERSION}: say so in the header "A2A-Version"`));

// --- the card --------------------------------------------------------------------------------------------
// `team`: what this Peer says to another Peer, in the extension. Nothing private: whoever reaches the address may read it.
export const card = ({ name, words, url, version, skills, key = true, team = {} }) => ({
  name, description: words, version, supportedInterfaces: [{ url, protocolBinding: 'JSONRPC', protocolVersion: VERSION }],
  capabilities: { streaming: false, pushNotifications: false, extendedAgentCard: false, extensions: [{ uri: EXTENSION, description: 'Work given between Peers: offer, bid, award, question, answer, news, delivery.', required: false, params: team }] },
  ...(key && { securitySchemes: { key: { httpAuthSecurityScheme: { scheme: 'Bearer', description: 'The key that "peer team key <name>" showed once.' } } }, securityRequirements: [{ schemes: { key: { list: [] } } }] }),
  defaultInputModes: ['text/plain', TYPE], defaultOutputModes: ['text/plain', TYPE], skills: skills.map((s) => ({ tags: [], ...s })),
});
export const readCard = (v) => {
  if (!isMap(v) || line(v.name, 100) === '') fault('answer', 'there is no card of an agent here'); const ways = list(v.supportedInterfaces, 20).filter(isMap);
  const way = ways.find((w) => w.protocolBinding === 'JSONRPC' && /^1(\.\d+)?$/.test(w.protocolVersion) && typeof w.url === 'string' && w.url.length <= 2000);
  if (!way) fault('version', 'this agent does not speak A2A 1.0 over JSON-RPC'); const ours = list(at(v.capabilities, 'extensions'), 50).find((e) => at(e, 'uri') === EXTENSION);
  return { name: line(v.name, 100), words: line(v.description, 1000), version: line(v.version, 60), url: way.url, needsKey: list(v.securityRequirements, 20).length > 0,
    skills: list(v.skills, MOST.skills).filter(isMap).map((s) => ({ id: line(s.id, 100), name: line(s.name, 100), words: line(s.description) })), team: ours ? plainData(ours.params) ?? {} : null };
};
