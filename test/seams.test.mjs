import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import test from 'node:test';

const folder = mkdtempSync(join(tmpdir(), 'peer-seams-')); process.env.PEER_HOME = folder;
const { allDoctorLines, DOCTORS, FOLLOWERS, keepAll } = await import('../src/seams.mjs');
const { codeAt, newSecret, stepAt, verify } = await import('../src/interfaces/totp.mjs');
const { platform, use } = await import('../src/platform.mjs');

const part = (name, text) => { const f = join(folder, name); writeFileSync(f, text); return pathToFileURL(f).href; };

test('each part keeps itself beside the loop, and one that fails does not stop the others', async () => {
  const bad = part('bad.mjs', 'export const keep = () => { throw new Error("no"); }; export const doctorLines = keep;');
  const good = part('good.mjs', 'export const seen = []; export const keep = (s) => seen.push(s()); export const doctorLines = () => [{ ok: true, good: "well" }];');
  await keepAll(() => 7, [bad, good]);
  assert.deepEqual((await import(good)).seen, [7]);
  assert.deepEqual((await allDoctorLines([bad, good])).map((l) => l.ok), [false, true]);
});
test('every part that is listed answers its call', async () => {
  for (const f of FOLLOWERS) assert.equal(typeof (await import(new URL(`../src/${f}`, import.meta.url))).keep, 'function', f);
  for (const f of DOCTORS) assert.equal(typeof (await import(new URL(`../src/${f}`, import.meta.url))).doctorLines, 'function', f);
});
test('a test can stand in for the ways of a system', () => {
  const before = use({ alert: () => 'told' });
  assert.equal(platform().alert(), 'told'); use(before);
});
test('the codes are those of RFC 6238, taken once, and never late', () => {
  const secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
  assert.equal(codeAt(secret, stepAt(59_000)), '287082'); assert.equal(codeAt(secret, stepAt(1_111_111_109_000)), '081804'); assert.equal(codeAt(secret, stepAt(20_000_000_000_000)), '353130');
  assert.equal(verify(secret, '287082', 59_000), 1);
  assert.equal(verify(secret, '287082', 59_000, 1), null); assert.equal(verify(secret, '287082', 180_000), null);
  assert.equal(verify(secret, '28708', 59_000), null); assert.equal(verify(secret, undefined, 59_000), null);
  assert.match(newSecret(), /^[A-Z2-7]{32}$/);
});
