// Providers that are not there: servers of this machine that answer as the real ones do, and keep what they were asked.
import { createServer } from 'node:http';
import { after } from 'node:test';

const events = (list, named) => list.map((e) => (e === null ? 'data: [DONE]\n\n' : `${named ? `event: ${e.type}\n` : ''}data: ${JSON.stringify(e)}\n\n`)).join('');
// An answer: what to say, what to call, and how it ends. Said in pieces, as a real one does.
const pieces = (text) => text.match(/[\s\S]{1,7}/g) ?? [];
export const openaiStream = ({ text = '', calls = [], finish, usage = { prompt_tokens: 100, completion_tokens: 20, prompt_tokens_details: { cached_tokens: 40 } }, more = {} }) => events([
  { id: 'c', choices: [{ index: 0, delta: { role: 'assistant', content: '', ...more } }] }, ...pieces(text).map((content) => ({ id: 'c', choices: [{ index: 0, delta: { content } }] })),
  ...calls.flatMap((c, index) => [{ id: 'c', choices: [{ index: 0, delta: { tool_calls: [{ index, id: c.id, type: 'function', function: { name: c.name, arguments: '' }, ...c.more }] } }] }, ...pieces(c.raw ?? JSON.stringify(c.args)).map((a) => ({ id: 'c', choices: [{ index: 0, delta: { tool_calls: [{ index, function: { arguments: a } }] } }] }))]),
  { id: 'c', choices: [{ index: 0, delta: {}, finish_reason: finish ?? (calls.length > 0 ? 'tool_calls' : 'stop') }] }, ...(usage ? [{ id: 'c', choices: [], usage }] : []), null,
]);
export const anthropicStream = ({ thinking, text = '', calls = [], finish, details, usage = { input_tokens: 50, cache_read_input_tokens: 40, cache_creation_input_tokens: 10 }, out = 20 }) => {
  const blocks = [...(thinking ? [{ start: { type: 'thinking', thinking: '', signature: '' }, deltas: [{ type: 'thinking_delta', thinking }, { type: 'signature_delta', signature: 'signed' }] }] : []), ...(text ? [{ start: { type: 'text', text: '' }, deltas: pieces(text).map((t) => ({ type: 'text_delta', text: t })) }] : []),
    ...calls.map((c) => ({ start: { type: 'tool_use', id: c.id, name: c.name, input: {} }, deltas: pieces(c.raw ?? JSON.stringify(c.args)).map((partial_json) => ({ type: 'input_json_delta', partial_json })) }))];
  return events([{ type: 'message_start', message: { id: 'm', type: 'message', role: 'assistant', content: [], stop_reason: null, usage: { ...usage, output_tokens: 1 } } }, { type: 'ping' },
    ...blocks.flatMap((b, index) => [{ type: 'content_block_start', index, content_block: b.start }, ...b.deltas.map((delta) => ({ type: 'content_block_delta', index, delta })), { type: 'content_block_stop', index }]),
    { type: 'message_delta', delta: { stop_reason: finish ?? (calls.length > 0 ? 'tool_use' : 'end_turn'), ...(details && { stop_details: details }) }, usage: { output_tokens: out } }, { type: 'message_stop' }], true);
};
export const streamed = (body, more) => (q, r) => { r.writeHead(200, { 'content-type': 'text/event-stream', ...more }); r.end(body); };
export const refused = (status, body, headers = {}) => (q, r) => { r.writeHead(status, { 'content-type': 'application/json', ...headers }); r.end(typeof body === 'string' ? body : JSON.stringify(body)); };

// `answers` are taken one after the other, the last one for ever. What was asked is in `seen`.
export const imitate = async (...answers) => {
  const seen = []; const left = [...answers];
  const server = createServer((q, r) => { const parts = []; q.on('data', (b) => parts.push(b)); q.on('end', () => { const text = Buffer.concat(parts).toString('utf8'); let body; try { body = JSON.parse(text); } catch { body = text; } const asked = { method: q.method, path: q.url, headers: q.headers, body }; seen.push(asked); const say = left.length > 1 ? left.shift() : left[0]; say(asked, r); }); q.on('error', () => {}); });
  await new Promise((done) => server.listen(0, '127.0.0.1', done)); after(() => { server.closeAllConnections(); server.close(); });
  return { url: `http://127.0.0.1:${server.address().port}`, port: server.address().port, seen, server, say: (...next) => { left.length = 0; left.push(...next); } };
};
