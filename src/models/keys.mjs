// THE KEYS of the providers: where each one is, and its value at the moment it serves.
//
// A key is in Peer's own file, which you alone can read, in a variable of the environment, or said by a command of yours. It is
// never printed, written in a journal or an error, nor given to a program of the sandbox: src/models/door.mjs adds it outside.

import { execFile } from 'node:child_process';
import { chmodSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { BadSettings, HOME, machine, stop } from '../config.mjs';
import { hide } from '../observe/hide.mjs';
import { exclusively } from '../slots.mjs';
import { isElsewhere, PROVIDERS, providerNamed } from './providers.mjs';

export const KEYS_FILE = join(HOME, 'keys.json');
// What a header may carry, on one line. Anything else was not copied right.
const KEY = /^[\x21-\x7e]{8,8192}$/;
const isMap = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

const kept = () => {
  const s = statSync(KEYS_FILE, { throwIfNoEntry: false }); if (!s) return {};
  // A system without the rights of a file (Windows) keeps them in the folder of the user.
  if (process.getuid && (s.mode & 0o077) !== 0) throw new BadSettings(`others can read ${KEYS_FILE}: chmod 600 "${KEYS_FILE}"`);
  let all; try { all = JSON.parse(readFileSync(KEYS_FILE, 'utf8')); } catch { /* said below, without a line of it */ }
  if (!isMap(all)) throw new BadSettings(`${KEYS_FILE} cannot be read: remove it, then "peer keys add <provider>"`);
  return all;
};
const write = (all) => {
  mkdirSync(HOME, { recursive: true }); const next = `${KEYS_FILE}.${process.pid}`; rmSync(next, { force: true });
  writeFileSync(next, `${JSON.stringify(all, null, 2)}\n`, { mode: 0o600, flag: 'wx' }); chmodSync(next, 0o600); renameSync(next, KEYS_FILE);
};
const changed = (work) => exclusively('keys', () => write(work(kept())), { always: true });
const known = (name) => { const { providers, models } = machine(); const p = providerNamed(name, providers); return p ?? stop(`"${name}" is not a provider (built in: ${Object.keys(PROVIDERS).join(', ')}; yours: ${Object.keys(providers).join(', ') || 'none'})${Object.hasOwn(models, name) ? `: it is a model, and a key is for its provider${models[name].provider ? `, ${models[name].provider}` : ''}` : ''}`); };

export const keepKey = (name, value) => {
  const provider = known(name); const key = String(value).trim();
  if (!provider.key.kept) stop(`providers.${name}.key already says where this key is: take that line away to keep it here`);
  if (!KEY.test(key)) stop('this is not a key: expected one line, without a space');
  changed((all) => ({ ...all, [name]: key })); return KEYS_FILE;
};
export const forgetKey = (name) => { if (!Object.hasOwn(kept(), name)) stop(`no key is kept for "${name}" (kept: ${Object.keys(kept()).join(', ') || 'none'})`); changed(({ [name]: gone, ...rest }) => rest); };

// --- where it is, never what it is ------------------------------------------------------------------
// `provider` is the one of an agent, or of providerNamed. A command is not asked here: it may open a window.
export const keyState = ({ name, key, needed }) => (key.env ? { here: Boolean(process.env[key.env]), text: `in the variable ${key.env}${process.env[key.env] ? '' : ', which is not set here'}` }
  : key.command ? { here: true, text: 'given by a command of yours' } : Object.hasOwn(kept(), name) ? { here: true, text: `kept in ${KEYS_FILE}` } : { here: false, text: needed ? 'missing' : 'none' });
const toDo = ({ name, key }) => (key.env ? `the variable ${key.env} is not set where Peer runs (a service does not see the ones of your terminal): "peer keys add ${name}" keeps the key instead, once providers.${name}.key is taken away` : `no key for the provider "${name}": "peer keys add ${name}"`);
// What is missing, in words that say what to do. Null when nothing is.
export const keyMissing = (provider) => { const { here } = keyState(provider); return here || !provider.needed ? null : toDo(provider); };
// A model of a stranger, or behind a key.
export const leaves = (agent) => isElsewhere(agent, Boolean(agent.provider) && keyState(agent.provider).here);
export const keyLines = () => {
  const { providers, models } = machine(); const used = Object.values(models).map((m) => m.provider).filter(Boolean);
  const names = [...new Set([...used, ...Object.keys(providers), ...Object.keys(kept())])].sort();
  return names.map((n) => { const p = providerNamed(n, providers); return { name: n, ...(p ? keyState(p) : { here: true, text: 'kept, for a provider that is no longer in peer.yaml' }), used: used.includes(n) }; });
};

// --- the key itself ---------------------------------------------------------------------------------
// A command may ask you for a finger or a word: its answer serves for a while, in the memory of this program alone.
const said = new Map(); const FOR = 15 * 60_000;
const fromCommand = ({ name, key: { command } }) => {
  const before = said.get(command); if (before && Date.now() - before.at < FOR) return before.value;
  const value = new Promise((done, fail) => {
    const wrong = (why) => fail(new BadSettings(`the command that gives the key of "${name}" ${why}: run it yourself (providers.${name}.key.command)`));
    execFile('/bin/sh', ['-c', command], { timeout: 60_000, maxBuffer: 1024 * 1024, encoding: 'utf8' }, (e, out) => {
      const key = String(out ?? '').trim();
      if (e) return wrong(e.killed ? 'did not answer within a minute' : `failed (${e.code ?? e.signal})`);
      return KEY.test(key) ? done(key) : wrong('did not answer with a key on one line');
    });
  });
  value.catch(() => said.delete(command)); said.set(command, { value, at: Date.now() }); return value;
};
// Null for a server that asks for none. `forget`: the provider refused the last one.
export const keyOf = async (provider, { forget = false } = {}) => {
  const { name, key, needed } = provider; if (forget && key.command) said.delete(key.command);
  if (key.command) return fromCommand(provider);
  const value = key.env ? process.env[key.env]?.trim() : kept()[name];
  if (!value) { if (needed) throw new BadSettings(toDo(provider)); return null; }
  if (!KEY.test(value)) throw new BadSettings(`the key of "${name}" is not one line without a space: "peer keys add ${name}"`);
  return value;
};
// What a provider says may hold a piece of the key, or another one.
export const without = (text, key) => { const all = key ? String(text).split(key).join('‹hidden›') : String(text); return hide(all).text; };
// The environment of this program, without the keys: for a command that a project wrote.
export const withoutKeys = (env) => { const names = Object.values(machine().providers).map((p) => p.key?.env).filter(Boolean); return Object.fromEntries(Object.entries(env).filter(([k]) => !names.includes(k))); };
