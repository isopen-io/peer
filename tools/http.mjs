#!/usr/bin/env node
// THE SERVICE of an acceptance test: the same language as a browser, for a program that answers over HTTP.
// Started IN the sandbox, with the service. It speaks to that service only, whatever the address it is given.
//
//   node http.mjs '{"work","port","start","base"}'
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { answer, ENDED, rest } from './screen.mjs';

const MOST = 20_000; const HEAVY = 4_000_000;
const METHODS = ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'];

// A path, never an address: the service under test is the only one that may be asked.
export const addressOf = (origin, base, path) => {
  if (!path.startsWith('/')) return null;
  const url = new URL(`${origin}${base.replace(/\/$/, '')}${path}`);
  return url.origin === origin ? url.href : null;
};
const bodyOf = async (response) => {
  const parts = []; let size = 0;
  for await (const part of response.body ?? []) { parts.push(part); size += part.length; if (size > HEAVY) break; }
  const bytes = Buffer.concat(parts);
  if (bytes.includes(0)) return `(${bytes.length} bytes that are not text)`;
  const text = bytes.toString('utf8');
  return text.length > MOST ? `${text.slice(0, MOST - 200)}\n[… cut, ${size > HEAVY ? 'more than ' : ''}${text.length} characters in all]` : text;
};

export const service = ({ origin, base = '/' }) => {
  let last = 'nothing was asked yet'; const headers = new Map(); const cookies = new Map();
  const ask = async (method, path, body) => {
    const address = addressOf(origin, base, path);
    if (!address) return 'address: a path of the service, for example /health';
    const sent = { ...Object.fromEntries(headers), ...(cookies.size > 0 ? { cookie: [...cookies].map(([k, v]) => `${k}=${v}`).join('; ') } : {}), ...(body === undefined ? {} : { 'content-type': 'application/json' }), connection: 'close' };
    // A redirection is an answer to read, not one to follow: it may lead to another host.
    const r = await fetch(address, { method, headers: sent, body, redirect: 'manual', signal: AbortSignal.timeout(60_000) });
    r.headers.getSetCookie().forEach((c) => { const [, k, v] = c.match(/^\s*([^=;]+)=([^;]*)/) ?? []; if (k) cookies.set(k, v); });
    const to = r.headers.get('location');
    last = [`${method} ${path}`, `status ${r.status}`, `content-type ${r.headers.get('content-type') ?? 'none'}`, ...(to ? [`location ${to}`] : []), '', method === 'HEAD' ? '' : await bodyOf(r)].join('\n').trimEnd();
    return last;
  };
  return {
    url: (path) => ask('GET', path.trim()),
    request: (line) => {
      const [, method, path, body] = line.trim().match(/^(\S+)\s+(\S+)(?:\s+(.+))?$/) ?? [];
      if (!METHODS.includes(method?.toUpperCase())) return `absent: request <${METHODS.join('|')}> <path> [json]`;
      if (body !== undefined) { if (['GET', 'HEAD'].includes(method.toUpperCase())) return `absent: ${method} carries no body`; try { JSON.parse(body); } catch (e) { return `absent: the body is not JSON: ${e.message}`; } }
      return ask(method.toUpperCase(), path, body);
    },
    header: (line) => { const [, name, value] = line.trim().match(/^([\w-]+):?(?:\s+(.*))?$/) ?? []; if (!name) return 'absent: header <name> <value>'; if (value) headers.set(name.toLowerCase(), value); else headers.delete(name.toLowerCase()); return 'ok'; },
    tree: () => last,
    sleep: async (s) => { await rest(s); return 'ok'; },
  };
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { work, port, start, base } = JSON.parse(process.argv[2]);
  const child = spawn('/bin/sh', ['-c', start], { cwd: work, stdio: 'inherit', detached: true });
  const stop = () => { try { process.kill(-child.pid, 'SIGKILL'); } catch { /* already gone */ } };
  process.on('exit', stop);
  for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => process.exit(0));
  child.on('exit', (code) => { console.error(`the service ended with code ${code}`); process.exit(ENDED); });
  const origin = `http://127.0.0.1:${port + 1}`;
  // Any answer will do, even a refusal: it is there.
  const there = () => fetch(origin, { redirect: 'manual', headers: { connection: 'close' }, signal: AbortSignal.timeout(5000) }).then(() => true, () => false);
  for (const end = Date.now() + 240_000; !(await there());) { if (Date.now() > end) { console.error(`the service does not listen on port ${port + 1}`); process.exit(ENDED); } await rest(0.3); }
  answer(port, service({ origin, base }), 'SERVICE READY');
}
