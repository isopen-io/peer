// The doors of the remote control, with an operator and a modem that are only functions.
import assert from 'node:assert/strict';
import { chmodSync, mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';

const home = mkdtempSync(join(tmpdir(), 'peer-channels-')); process.env.PEER_HOME = home;
const { channelOf, secretFile, secretOf } = await import('../src/interfaces/remote/channels.mjs');
const account = `AC${'1'.repeat(32)}`; const number = '+15550000000'; const AT = Date.parse('2026-12-26T00:05:00Z');
const sms = (sid, more = {}) => ({ sid, direction: 'inbound', from: '+33600000001', to: number, body: 'status', date_sent: 'Sat, 26 Dec 2026 00:04:00 +0000', ...more });
const operator = (...answers) => { const calls = []; return { calls, fetch: async (url, options) => { calls.push({ url: new URL(url), ...options }); const a = answers[calls.length - 1] ?? { messages: [] }; return { ok: !a.status, status: a.status ?? 200, json: async () => a }; } }; };
const twilio = (o, more = {}) => channelOf({ kind: 'twilio', account, number, ...more }, { fetch: o.fetch, secret: () => 'SK1:hush' });

test('Twilio is asked for the messages of this number only, from the day before when midnight has just passed', async () => {
  const o = operator({ messages: [sms('a'), sms('b', { direction: 'outbound-api' }), sms('c', { to: '+1999' }), sms('d', { date_sent: 'nonsense' }), sms('e', { date_sent: 'Fri, 25 Dec 2026 23:40:00 +0000' })] });
  assert.deepEqual(await twilio(o).poll(AT), [{ id: 'a', from: '+33600000001', text: 'status', at: AT - 60_000 }]);
  const [{ url, headers, redirect }] = o.calls;
  assert.equal(url.origin + url.pathname, `https://api.twilio.com/2010-04-01/Accounts/${account}/Messages.json`);
  assert.deepEqual([...url.searchParams], [['To', number], ['DateSent>', '2026-12-25'], ['PageSize', '100']]);
  assert.equal(headers.authorization, `Basic ${Buffer.from('SK1:hush').toString('base64')}`); assert.equal(redirect, 'error');
});
test('further pages are read, five at most, and never at another address', async () => {
  const next = `/2010-04-01/Accounts/${account}/Messages.json?Page=1`; const page = { messages: [sms('a')], next_page_uri: next };
  const o = operator(page, { messages: [sms('b')] }); assert.equal((await twilio(o).poll(AT)).length, 2); assert.equal(o.calls[1].url.search, '?Page=1');
  const flood = operator(...Array(9).fill(page)); await twilio(flood).poll(AT); assert.equal(flood.calls.length, 5);
  for (const elsewhere of ['https://evil.example/x', '//evil.example/x', '/2010-04-01/Accounts/other/Messages.json']) { const e = operator({ ...page, next_page_uri: elsewhere }); await assert.rejects(twilio(e).poll(AT), /another address/); assert.equal(e.calls.length, 1); }
});
test('WhatsApp is the same door with its own addresses; an SMS there is nobody', async () => {
  const o = operator({ messages: [sms('a', { from: 'whatsapp:+33600000001', to: `whatsapp:${number}` }), sms('b', { to: `whatsapp:${number}` })] });
  assert.deepEqual((await twilio(o, { whatsapp: true }).poll(AT)).map((m) => m.from), ['+33600000001', '']);
  await twilio(o, { whatsapp: true }).send('+33600000001', 'hi & bye');
  assert.equal(o.calls[1].method, 'POST'); assert.deepEqual([...o.calls[1].body], [['To', 'whatsapp:+33600000001'], ['From', `whatsapp:${number}`], ['Body', 'hi & bye']]);
});
test('a refusal says its number and nothing of the secret', async () => {
  await assert.rejects(twilio(operator({ status: 401 })).poll(AT), (e) => /401: the secret is refused/.test(e.message) && !/hush|SK1/.test(e.message));
  await assert.rejects(channelOf({ kind: 'twilio', account, number }, { fetch: () => assert.fail('no request without a secret'), secret: () => null }).poll(AT), /secret is missing/);
});
test('a modem: what has arrived is read and taken off the card; a quote names no other number', async () => {
  const calls = []; const S = '/org/freedesktop/ModemManager1/SMS/'; const box = { 1: ['received', '2026-12-26T01:04:00+01'], 2: ['receiving', ''], 3: ['sent', ''] };
  const exec = (cmd, args) => {
    calls.push([cmd, ...args].join(' ')); const text = args.join(' ');
    if (text.includes('--messaging-list-sms')) return { code: 0, text: JSON.stringify({ 'modem.messaging.sms': [`${S}1`, `${S}2`, `${S}3`, '--help'] }) };
    if (text.includes('--messaging-create-sms')) return { code: 0, text: `Successfully created new SMS: ${S}9` };
    if (text.endsWith('-J')) { const [state, timestamp] = box[args[1].at(-1)]; return { code: 0, text: JSON.stringify({ sms: { content: { number: '+33600000001', text: 'status' }, properties: { state, timestamp } } }) }; }
    return { code: 0, text: '' };
  };
  const door = channelOf({ kind: 'modem', number }, { exec }); const [m, ...others] = await door.poll(AT);
  assert.deepEqual([m.from, m.text, m.at, others.length], ['+33600000001', 'status', AT - 60_000, 0]);
  assert.deepEqual(calls.filter((c) => /delete/.test(c)), [`mmcli -m any --messaging-delete-sms=${S}1`]);
  await door.send('+33600000001', "it's',number='+1900\\"); const made = calls.find((c) => /create/.test(c)); assert.equal(made, "mmcli -m any --messaging-create-sms=number='+33600000001',text='it’s’,number=’+1900/'");
  assert.ok(calls.includes(`mmcli -s ${S}9 --send`));
  await assert.rejects(channelOf({ kind: 'modem', number }, { exec: () => ({ code: 1, text: '', output: 'no modem' }) }).poll(AT), /no modem/);
});
test('a modem: an SMS that cannot be read, or taken off, loses none of the others', async () => {
  const S = '/org/freedesktop/ModemManager1/SMS/'; let card = [1, 2, 3, 4];
  const exec = (_, args) => {
    const text = args.join(' '); const n = Number(text.match(/SMS\/(\d)/)?.[1]);
    if (text.includes('--messaging-list-sms')) return { code: 0, text: JSON.stringify({ 'modem.messaging.sms': card.map((i) => S + i) }) };
    if (text.includes('--messaging-delete-sms')) { if (n === 3) return { code: 1, text: '', output: 'busy' }; card = card.filter((i) => i !== n); return { code: 0, text: '' }; }
    return { code: 0, text: n === 2 ? 'not json' : JSON.stringify({ sms: { content: { number: '+33600000001', text: `m${n}` }, properties: { state: 'received', timestamp: '2026-12-26T01:04:00+01' } } }) };
  };
  const door = channelOf({ kind: 'modem', number }, { exec }); assert.deepEqual((await door.poll(AT)).map((m) => m.text), ['m1', 'm4']); assert.deepEqual(card, [2, 3]);
  await assert.rejects(door.poll(AT), /cannot read/, 'alone, it is a problem of the channel');
});
test('the secret: a variable, then the keeper of this system, then a file nobody else reads', () => {
  const none = () => ({ code: 1, text: '' }); const c = { account, secret_env: 'PEER_TWILIO' }; const asked = [];
  const keeper = (...a) => { asked.push(a.flat().join(' ')); return { code: 0, text: 'kept' }; };
  assert.equal(secretOf(c, { env: { PEER_TWILIO: ' mine\n' }, exec: none, os: 'linux' }), 'mine');
  assert.equal(secretOf(c, { env: {}, exec: keeper, os: 'macos' }), 'kept'); assert.equal(secretOf(c, { env: {}, exec: keeper, os: 'linux' }), 'kept');
  assert.deepEqual(asked, [`security find-generic-password -a ${account} -s peer-twilio -w`, `secret-tool lookup service peer-twilio account ${account}`]);
  const from = (os = 'linux') => secretOf(c, { env: {}, exec: none, os }); assert.equal(from(), null);
  const file = secretFile(account); mkdirSync(dirname(file)); writeFileSync(file, 'filed\n', { mode: 0o600 }); assert.equal(from(), 'filed'); assert.equal(from('windows'), null);
  chmodSync(file, 0o644); assert.throws(() => from(), /can be read by others/);
  const other = `AC${'2'.repeat(32)}`; writeFileSync(join(home, 'target'), 'x', { mode: 0o600 }); symlinkSync(join(home, 'target'), secretFile(other)); assert.throws(() => secretOf({ account: other }, { env: {}, exec: none, os: 'linux' }), /can be read by others/);
});
