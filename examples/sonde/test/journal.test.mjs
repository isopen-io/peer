// The actions file, and what is read of a tree somebody else made.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { actionsOf, JOURNAL } from '../src/journal.mjs';
import { scan } from '../src/scan.mjs';
import { apply, heldOf, settle } from '../src/settings.mjs';
import { world } from './help.mjs';

const CABLE = 'sys/class/net/enp0s31f6/mtu'; const set = (setting, value, more) => ({ verb: 'set', setting, value, ...more });
const why = (r) => r.refused?.join('; ') ?? 'accepted';
const outside = (t) => { const at = mkdtempSync(join(tmpdir(), 'sonde-outside-')); t.after(() => rmSync(at, { recursive: true, force: true })); return at; };

test('a line cut by a power failure does not swallow the next one: it is held, put back, and undone', (t) => {
  const { ctx, clock, file, put } = world(t); put(JOURNAL, '{"at":"2026-12-27T09:00:00.000Z","id":"zz","verb":"set","set'); const r = apply(ctx, set('network.mtu.enp0s31f6', 9000));
  assert.equal(heldOf(ctx).action, r.action); assert.equal(actionsOf(ctx.m).length, 1); clock.at += 60_000; assert.equal(settle(ctx).now, 1500); assert.equal(file(CABLE), '1500');
  apply(ctx, set('kernel.swappiness', 30)); put(JOURNAL, `${file(JOURNAL)}\n{"id":`); assert.equal(apply(ctx, { verb: 'undo' }).now, 10); assert.doesNotMatch(file(JOURNAL), /\n\n/);
});

test('the actions file is never followed out of the tree: a link on the way, or the file itself, and nothing is done', (t) => {
  const away = outside(t); mkdirSync(join(away, 'lib')); const w = world(t); rmSync(join(w.root, 'var'), { recursive: true, force: true }); symlinkSync(away, join(w.root, 'var'));
  assert.match(why(apply(w.ctx, set('kernel.swappiness', 30))), /cannot be noted, so nothing is done: \/var is a link/); assert.deepEqual(readdirSync(join(away, 'lib')), []); assert.equal(w.file('proc/sys/vm/swappiness'), '10');
  const one = world(t); mkdirSync(join(one.root, 'var/lib/sonde'), { recursive: true }); symlinkSync(join(away, 'made'), join(one.root, JOURNAL)); assert.match(why(apply(one.ctx, set('kernel.swappiness', 30))), /it is a link/); assert.equal(existsSync(join(away, 'made')), false);
});

test('a link that leads out of the tree gives nothing: neither a file, nor a list, nor that it is there', (t) => {
  const away = outside(t); writeFileSync(join(away, 'secret'), 'TOPSECRET\n'); mkdirSync(join(away, 'folder/inside'), { recursive: true }); symlinkSync('/hidden-place', join(away, 'link'));
  const { root, m } = world(t); const at = join(root, 'sys/class/dmi/id/sys_vendor'); rmSync(at); symlinkSync(join(away, 'secret'), at); symlinkSync(away, join(root, 'out')); symlinkSync('../kernel/hostname', join(root, 'proc/sys/vm/inside'));
  assert.doesNotMatch(JSON.stringify(scan(m)), /TOPSECRET/); assert.deepEqual([m.raw('out/secret'), m.shown('out/secret'), m.text('out/secret'), m.list('out'), m.there('out/secret'), m.there('out'), m.folder('out/folder'), m.takes('out/secret'), m.points('out/link')], [null, null, null, [], false, false, false, false, null]);
  assert.equal(m.text('proc/sys/vm/inside'), 'demo-laptop', 'one that stays inside is followed'); assert.deepEqual(m.still().list('out'), []);
});

test('the yes is noted before anything is kept: when it cannot be, no line is written', (t) => {
  const { ctx, root, there, file } = world(t); const r = apply(ctx, set('network.mtu.enp0s31f6', 9000, { keep: true })); renameSync(join(root, JOURNAL), join(root, 'kept')); symlinkSync(join(root, 'kept'), join(root, JOURNAL));
  assert.match(why(apply(ctx, { verb: 'keep', action: r.action })), /cannot be noted/); assert.equal(there('etc/tmpfiles.d/90-sonde.conf'), false);
  rmSync(join(root, JOURNAL)); renameSync(join(root, 'kept'), join(root, JOURNAL)); apply(ctx, { verb: 'keep', action: r.action }); assert.match(file(JOURNAL), /"answer":"[^"]+","stays":true\}\n.*"kept":/, 'and first of all');
});
