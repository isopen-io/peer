// THE DOORS OF THE REMOTE CONTROL: how a message comes in and goes out. Peer asks, nobody calls: nothing listens.
//
// Each door is { poll(at) → [{ id, from, text, at }], send(to, text) }. What it returns is only what somebody wrote:
// `remote-rules.mjs` says what it is worth.

import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { HOME, hostFailure } from '../../config.mjs';
import { run } from '../../host.mjs';
import { OS } from '../../platform.mjs';
import { FRESH } from './remote-rules.mjs';

const ask = (cmd, args) => run(cmd, args, { cwd: HOME, timeout: 15_000, killSignal: 'SIGKILL' });
const SERVICE = 'peer-twilio';
export const secretFile = (account) => join(HOME, 'secrets', `${SERVICE}-${account}`);
const fromFile = (file) => {
  if (!existsSync(file)) return null;
  const s = lstatSync(file);
  if (!s.isFile() || (s.mode & 0o077) !== 0 || (process.getuid && s.uid !== process.getuid())) hostFailure(`${file} can be read by others: chmod 600 it`);
  return readFileSync(file, 'utf8').trim() || null;
};
// Never in peer.yaml: a variable it names, then the system's own keeper, then a file only you can read.
export const secretOf = ({ account, secret_env: name }, { env = process.env, exec = ask, os = OS } = {}) => {
  if (name && env[name]?.trim()) return env[name].trim();
  const kept = { macos: ['security', ['find-generic-password', '-a', account, '-s', SERVICE, '-w']], linux: ['secret-tool', ['lookup', 'service', SERVICE, 'account', account]] }[os];
  const found = kept && exec(...kept);
  if (found?.code === 0 && found.text) return found.text;
  // Windows has no such mode: there, only the variable counts.
  return os === 'windows' ? null : fromFile(secretFile(account));
};

const API = 'https://api.twilio.com'; const PAGES = 5;
const twilio = ({ account, number, whatsapp }, { fetch, secret }) => {
  const address = (n) => (whatsapp ? `whatsapp:${n}` : n); const base = `/2010-04-01/Accounts/${account}/Messages.json`;
  const call = async (url, options = {}) => {
    const key = secret() ?? hostFailure('its secret is missing: docs/interfaces/remote.md says where to put it');
    // An API key is written SK…:secret. The account's own token works too, and opens much more.
    const authorization = `Basic ${Buffer.from(key.includes(':') ? key : `${account}:${key}`).toString('base64')}`;
    // The secret goes to this server and to no other, wherever it says to look next.
    if (url.origin !== API || url.pathname !== base) hostFailure('Twilio pointed to another address');
    const r = await fetch(url, { ...options, redirect: 'error', headers: { authorization, ...options.headers }, signal: AbortSignal.timeout(20_000) });
    if (!r.ok) hostFailure(`Twilio answered ${r.status}${[401, 403].includes(r.status) ? ': the secret is refused' : ''}`);
    return r.json();
  };
  return {
    poll: async (at) => {
      const since = at - FRESH; const found = [];
      let next = new URL(base, API);
      next.search = new URLSearchParams({ To: address(number), 'DateSent>': new Date(since).toISOString().slice(0, 10), PageSize: '100' });
      // Newest first: a flood pushes away what is old, never the command just sent.
      for (let page = 0; next && page < PAGES; page += 1) {
        const read = await call(next); const all = Array.isArray(read?.messages) ? read.messages : hostFailure('Twilio gave an answer Peer cannot read');
        const dated = all.map((m) => ({ m, at: Date.parse(m.date_sent ?? m.date_created) }));
        found.push(...dated.filter(({ m, at: t }) => m.direction === 'inbound' && m.to === address(number) && t >= since && typeof m.sid === 'string' && typeof m.from === 'string')
          .map(({ m, at: t }) => ({ id: m.sid, from: whatsapp ? (m.from.startsWith('whatsapp:') ? m.from.slice(9) : '') : m.from, text: String(m.body ?? ''), at: t })));
        next = read.next_page_uri && !dated.some((d) => d.at < since) ? new URL(read.next_page_uri, API) : null;
      }
      return found;
    },
    send: async (to, text) => { await call(new URL(base, API), { method: 'POST', body: new URLSearchParams({ To: address(to), From: address(number), Body: text }) }); },
  };
};

// A USB modem, through ModemManager. Not tried on a real one: docs/interfaces/remote.md.
const modem = (_, { exec }) => {
  const mmcli = (...args) => { const r = exec('mmcli', args); return r.code === 0 ? r.text : hostFailure(`mmcli ${args.find((a) => /^--/.test(a))?.split('=')[0] ?? ''} failed: ${r.output.trim().slice(0, 200)}`); };
  const json = (...args) => { try { return JSON.parse(mmcli(...args, '-J')); } catch (e) { if (e instanceof SyntaxError) hostFailure('mmcli gave an answer Peer cannot read'); throw e; } };
  const forget = (path) => mmcli('-m', 'any', `--messaging-delete-sms=${path}`);
  const PATH = /^\/org\/freedesktop\/ModemManager1\/SMS\/\d+$/;
  const read = (path) => {
    const { content = {}, properties = {} } = json('-s', path).sms ?? {};
    // Still arriving, or one of ours.
    if (properties.state !== 'received') return [];
    const at = Date.parse(String(properties.timestamp).replace(/([+-]\d\d)$/, '$1:00')); const from = String(content.number); const text = String(content.text);
    // Off the card first: what a crash loses is sent again by the person, what stays would be read twice. The modem
    // gives the same names again, so a message is known by what it holds.
    forget(path);
    return [{ id: createHash('sha256').update(JSON.stringify([from, properties.timestamp, text])).digest('hex').slice(0, 32), from, text, at }];
  };
  return {
    // One that cannot be read stays on the card for the next look, and takes away none of those that were: they are no
    // longer on it. Alone, it says that the modem has a problem.
    poll: async () => {
      const found = []; let wrong;
      for (const path of (json('-m', 'any', '--messaging-list-sms')['modem.messaging.sms'] ?? []).filter((p) => PATH.test(p))) { try { found.push(...read(path)); } catch (e) { wrong ??= e; } }
      if (wrong && found.length === 0) throw wrong;
      return found;
    },
    send: async (to, text) => {
      // A list of key='value': a quote in the text could close it and name another number.
      const safe = text.replace(/['"]/g, '’').replace(/\\/g, '/');
      const path = /\/org\/freedesktop\/ModemManager1\/SMS\/\d+/.exec(mmcli('-m', 'any', `--messaging-create-sms=number='${to}',text='${safe}'`))?.[0] ?? hostFailure('mmcli did not name the message it made');
      mmcli('-s', path, '--send'); forget(path);
    },
  };
};

export const channelOf = (channel, { fetch = globalThis.fetch, exec = ask, secret = () => secretOf(channel, { exec }) } = {}) => ({ twilio, modem }[channel.kind](channel, { fetch, exec, secret }));
