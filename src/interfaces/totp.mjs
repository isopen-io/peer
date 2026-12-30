// A CODE THAT CHANGES EVERY 30 SECONDS (RFC 6238), as every authenticator app on a phone gives it. Taken once only.

import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export const newSecret = () => [...randomBytes(32)].map((b) => ALPHABET[b % 32]).join('');
const bytesOf = (secret) => {
  const bits = [...secret.toUpperCase().replace(/[\s=]/g, '')].map((c) => ALPHABET.indexOf(c).toString(2).padStart(5, '0')).join('');
  return Buffer.from((bits.match(/[01]{8}/g) ?? []).map((b) => parseInt(b, 2)));
};
export const stepAt = (at) => Math.floor(at / 30_000);
export const codeAt = (secret, step) => {
  const counter = Buffer.alloc(8); counter.writeBigUInt64BE(BigInt(step));
  const mac = createHmac('sha1', bytesOf(secret)).update(counter).digest();
  return String((mac.readUInt32BE(mac.at(-1) & 15) & 0x7fffffff) % 1e6).padStart(6, '0');
};
// → the step that this code belongs to, or null. Never one already used, nor an earlier one: a code that was read over a
// shoulder, or sent twice, opens nothing. The caller keeps the step it was given.
export const verify = (secret, code, at = Date.now(), lastStep = -1) => {
  if (!/^\d{6}$/.test(code ?? '')) return null;
  return [0, -1, 1].map((d) => stepAt(at) + d).find((s) => s > lastStep && s >= 0 && timingSafeEqual(Buffer.from(codeAt(secret, s)), Buffer.from(code))) ?? null;
};
