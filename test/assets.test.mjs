// A task asks for media with a list: Peer checks it, the person approves it, and the model of the part makes it.
import { ACCEPT, agents, examiner, file, home, host, origin, put, RIGHT, seen, sh, VISIBLE } from './scene.mjs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const { MACHINE_FILE } = await import('../src/config.mjs');
const { turn } = await import('../src/loop.mjs');
const { runTask } = await import('../src/pipeline.mjs');
const { clarify } = await import('../src/clarify.mjs');
const { accept, openRequest } = await import('../src/requests.mjs');
const { assetProblems } = await import('../src/studio-rules.mjs');
const { blank, readPicture, writePicture } = await import('../src/visual.mjs');
const { statusText } = await import('../src/interfaces/cli/status.mjs');
const { git, readTask } = host;
const skip = ['ffmpeg', 'ffprobe'].every((p) => spawnSync(p, ['-version']).status === 0) ? false : 'ffmpeg is not installed here: brew install ffmpeg';

test('a list says a place, a kind and words, and nothing else', () => {
  const where = { paths: ['public/media/**'], extensions: { image: 'png', sound: 'wav' } };
  const one = (more) => assetProblems([{ path: 'public/media/a.png', kind: 'image', words: 'a cart', ...more }], where);
  assert.deepEqual(one({}), []); assert.deepEqual(one({ width: 512, height: 512 }), []);
  assert.match(one({ path: 'src/a.png' })[0], /not where this project keeps its media/);
  for (const path of ['public/media/../../x.png', '/public/media/a.png', 'public/media/-a.png', 'public/media/$(id).png', 'public/media//a.png', 'public/media/.a.png']) assert.match(one({ path })[0], /plain path/, path);
  assert.match(one({ path: 'public/media/a.jpg' })[0], /written as \.png/);
  assert.match(one({ kind: 'video' })[0], /not one of image, sound/); assert.match(one({ kind: '__proto__' })[0], /not one of/);
  assert.match(one({ model: 'mine' })[0], /model: unknown setting/); assert.match(one({ run: 'rm' })[0], /run: unknown setting/);
  assert.match(one({ width: 500 })[0], /multiple of 64/);
  assert.match(assetProblems([{ path: 'public/media/a.wav', kind: 'sound', words: 'x' }], where)[0], /seconds: missing/);
  assert.match(assetProblems(['a', 'A'].map((n) => ({ path: `public/media/${n}.png`, kind: 'image', words: 'x' })), where)[0], /appears twice/);
});

const CALLS = join(home, 'calls');
const calls = () => (existsSync(CALLS) ? readFileSync(CALLS, 'utf8').split('\n').filter(Boolean) : []);
const PLAN = file('.peer-task/plan.md', 'Change src/double.mjs, show public/media/cart.png and play public/media/done.wav');
const LIST = [{ path: 'public/media/cart.png', kind: 'image', words: "a red cart'; touch HACKED #", width: 256, height: 256 }, { path: 'public/media/done.wav', kind: 'sound', words: 'a soft bell', seconds: 1 }];
const REQUEST = file('.peer-task/request.md', '# Any number is doubled\n\n## Context\nx\n\n## Done when\n- [ ] double(x) is twice x');
const world = async (name, { assets = 'assets: { paths: ["public/media/**"], kinds: [image, sound] }', plan, spec, code = file('src/double.mjs', RIGHT), fix = code } = {}) => {
  const from = origin(name); writeFileSync(CALLS, '');
  put(home, 'fake/bin/gh', `#!/bin/sh\ncase "$1 $2" in "pr list") echo '[]';; "pr create") echo https://x/pull/1; while [ $# -gt 0 ]; do [ "$1" = --body-file ] && cp "$2" ${home}/fake/pr.md; shift; done;; "pr ready"|"pr merge") echo "$2" >> ${home}/fake/merged;; "api repos/me/demo/issues?state=open"*) echo '[]';; *) exit 1;; esac\n`); put(home, 'fake/merged', '');
  chmodSync(join(home, 'fake/bin/gh'), 0o755);
  if (!process.env.PATH.startsWith(home)) process.env.PATH = `${home}/fake/bin:${process.env.PATH}`;
  put(home, 'draw.sh', `echo "$1 $3" >> ${CALLS}\ncase $1 in *silent) f="anullsrc=d=1";; *bell) f="sine=frequency=600:duration=1";; *) f="testsrc=size=$4";; esac\n[ "\${1#draw}" = "$1" ] || set -- "$1" "$2" "$3" "$4" -frames:v 1\nout=$2; shift 4\nexec ffmpeg -v error -y -f lavfi -i "$f" "$@" "$out"\n`);
  const model = (n, kind, extension, option) => `  ${n}: { kind: ${kind}, file: ${extension}, license: MIT, run: "/bin/sh ${home}/draw.sh ${n} {out} {prompt}", options: ["${option}"] }\n`;
  agents({ plan: plan ?? `${PLAN}\n${file('.peer-task/assets.json', JSON.stringify(LIST))}`, clarify: REQUEST, spec, test: file('test/double.test.mjs', VISIBLE), code, fix, examiner, fair: ACCEPT, review: ACCEPT },
    { extra: `models:\n${model('draw-one', 'image', 'png', '{width}x{height}')}${model('draw-web', 'image', 'png', '{width}x{height}')}${model('bell', 'sound', 'wav', '{seconds}')}${model('silent', 'sound', 'wav', '{seconds}')}use: { image: draw-one, sound: bell }\n` });
  writeFileSync(MACHINE_FILE, readFileSync(MACHINE_FILE, 'utf8').replace('base: main }', 'base: main, merge: auto, parts: [{ part: web, use: { image: draw-web } }] }'));
  writeFileSync(join(host.P.root, 'project.yaml'), `${sh(from, 'show', 'HEAD:.peer/project.yaml')}\n${assets}\n`);
  const { number } = openRequest('demo', 'double', 'web'); accept('demo', number, (await clarify(number)).proposal.revision);
  return number;
};
const merged = () => readFileSync(join(home, 'fake/merged'), 'utf8');
const stopOf = (work) => work.then(() => assert.fail('it did not stop'), (e) => e);

test('nothing is made before the list is approved, then the model of the part makes it', { skip, timeout: 60_000 }, async () => {
  // The agent also tries to draw over what Peer made.
  const n = await world('media', { code: `${file('src/double.mjs', RIGHT)}echo mine > public/media/cart.png\n` });
  assert.equal(await turn(), 0);
  const { assets, reason } = readTask(n).stopped;
  assert.match(reason, /made with your rights/); assert.equal(assets.list.length, 2);
  assert.match(assets.list[0], /^image public\/media\/cart\.png, with draw-web: a red cart'; touch HACKED #$/);
  const text = statusText({ engine: 'on', loop: 'on', paused: false, now: null, projects: [{ name: 'demo', repo: 'x', base: 'main', enabled: true, settings: '', tasks: [{ number: n, ...readTask(n) }] }] }, { width: 60 });
  assert.match(text, new RegExp(`\\+ image public/media/cart\\.png.*HACKED #\\n[\\s\\S]*peer run ${n} -p demo --assets ${assets.hash}\\n`));
  assert.match((await stopOf(runTask(n, undefined, { assets: 'aaaaaaaaaaaa' }))).message, /if you accept/);
  // Changed by hand, the list is another one.
  const list = JSON.parse(readFileSync(assets.file, 'utf8')); list[1].words = 'a loud bell'; writeFileSync(assets.file, JSON.stringify(list));
  const again = await stopOf(runTask(n, undefined, { assets: assets.hash }));
  assert.notEqual(again.assets.hash, assets.hash); assert.deepEqual(calls(), []);

  await runTask(n, undefined, { assets: again.assets.hash });
  assert.deepEqual(calls().sort(), ['bell a loud bell', "draw-web a red cart'; touch HACKED #"]);
  const task = readTask(n);
  assert.deepEqual([task.stage, task.stopped, task.red], ['open', undefined, 'proven']);
  assert.ok(!existsSync(join(host.P.work, 'HACKED')));
  const picture = spawnSync('git', ['-C', host.P.work, 'show', 'HEAD:public/media/cart.png']).stdout;
  assert.ok(picture.includes('trainedAlgorithmicMedia') && picture.subarray(1, 4).toString() === 'PNG', 'the file Peer made, marked, not the one the agent wrote');
  assert.match(git('log', '--format=%B'), /public\/media\/cart\.png: draw-web, seed 1, sha256 [0-9a-f]{64}/);
  const body = readFileSync(join(home, 'fake/pr.md'), 'utf8');
  assert.match(body, /## Made by generators[\s\S]*`public\/media\/cart\.png`: image, `draw-web \(MIT\)`, seed 1, from the words `a red cart'; touch HACKED #`/);
  assert.match(body, /Look at, or listen to, each file above/); assert.doesNotMatch(body, /Changed although the plan/);
  assert.ok(seen('.prompt').filter((p) => p.includes('THE REVIEW')).every((p) => /never change, move or replace them:\n- public\/media\/cart\.png/.test(p)));
});

test('a list that breaks the rules goes back to the model, and a project that accepts nothing is asked for nothing', { skip, timeout: 60_000 }, async () => {
  const wrong = await world('wrong', { plan: `${PLAN}\n${file('.peer-task/assets.json', JSON.stringify([{ ...LIST[0], path: 'src/cart.png' }]))}` });
  assert.match((await stopOf(runTask(wrong))).message, /is refused:[\s\S]*src\/cart\.png/);
  assert.equal(seen('.prompt').filter((p) => p.includes('THE PLAN')).length, 3); assert.deepEqual(calls(), []);
  const none = await world('none', { assets: 'documents: { kinds: [] }' });
  await runTask(none);
  assert.equal(readTask(none).stage, 'open'); assert.deepEqual(calls(), []);
  assert.deepEqual(readTask(none).merging, { holds: [], waits: 'its CI' }, 'without media, "merge: auto" applies, once the CI has answered');
  assert.ok(seen('.prompt').every((p) => !p.includes('assets.json')));
});

test('with "assets: auto" nobody is asked, and a file that fails its checks stops the task', { skip, timeout: 60_000 }, async () => {
  const n = await world('auto', { plan: `${PLAN}\n${file('.peer-task/assets.json', JSON.stringify([LIST[1]]))}` });
  writeFileSync(MACHINE_FILE, readFileSync(MACHINE_FILE, 'utf8').replace('sound: bell }', 'sound: silent }\nassets: auto'));
  assert.match((await stopOf(runTask(n))).message, /no take of public\/media\/done\.wav passes the checks: sound:/);
  assert.equal(calls().length, 3);
  writeFileSync(MACHINE_FILE, readFileSync(MACHINE_FILE, 'utf8').replace('sound: silent }', 'sound: bell }'));
  await runTask(n);
  assert.equal(readTask(n).stage, 'open'); assert.equal(calls().length, 4);
  assert.match(readFileSync(join(home, 'fake/pr.md'), 'utf8'), /done\.wav/);
  assert.equal(merged(), '', 'nobody has listened to it: it does not merge alone');
  assert.match(readTask(n).merging.holds.join(), /nobody has looked at the media it brings: public\/media\/done\.wav/);
});

test('a file that the project keeps in Git LFS goes there, before its branch', { skip: skip || (spawnSync('git', ['lfs', 'version']).status === 0 ? false : 'git-lfs is not installed here'), timeout: 60_000 }, async () => {
  const n = await world('large', { assets: 'assets: { paths: ["public/media/**"], kinds: [image, sound], max_mb: 0 }' });
  const from = join(home, 'origin-large');
  writeFileSync(MACHINE_FILE, `${readFileSync(MACHINE_FILE, 'utf8')}assets: auto\n`);
  // Everything is kept there: no file is too large.
  put(from, '.gitattributes', 'public/media/** filter=lfs diff=lfs merge=lfs -text\n'); sh(from, 'add', '.gitattributes'); sh(from, 'commit', '-qm', 'large files');
  const settings = join(home, 'gitconfig'); const names = ['GIT_CONFIG_GLOBAL', 'GIT_CONFIG_NOSYSTEM']; const before = names.map((k) => process.env[k]);
  try {
    Object.assign(process.env, { GIT_CONFIG_GLOBAL: settings, GIT_CONFIG_NOSYSTEM: '1' }); writeFileSync(settings, '');
    assert.match((await stopOf(runTask(n))).message, /installed but not switched on: git lfs install --skip-repo/); assert.deepEqual(calls(), [], 'said before anything is made');
    sh(home, 'lfs', 'install', '--skip-repo');
    await runTask(n);
    const task = readTask(n); assert.equal(task.stage, 'open'); assert.ok(task.assets.every((a) => a.lfs && a.size > 0));
    for (const { path, sha256, size } of task.assets) {
      assert.equal(sh(from, 'show', `${task.branch}:${path}`), `version https://git-lfs.github.com/spec/v1\noid sha256:${sha256}\nsize ${size}`);
      assert.ok(existsSync(join(from, '.git/lfs/objects', sha256.slice(0, 2), sha256.slice(2, 4), sha256)), `${path} reached the server`);
      assert.equal(readFileSync(join(host.P.work, path)).length, size, 'the tree holds the file itself');
    }
    // A server that does not take it: the branch does not leave alone.
    const { badPointers, sendLarge } = await import('../src/assets.mjs');
    assert.deepEqual(badPointers([{ ...task.assets[0], size: 1 }]), [task.assets[0].path]);
    const large = task.assets.map((a) => a.path);
    git('config', 'lfs.url', 'file:///nowhere/at/all'); git('update-ref', '-d', `refs/remotes/origin/${task.branch}`); assert.throws(() => sendLarge(task.branch, large), /Git LFS did not take/);
    sendLarge(task.branch, ['a.png']);
    writeFileSync(join(host.P.work, '.lfsconfig'), '[lfs]\n\turl = https://elsewhere.invalid\n'); assert.throws(() => sendLarge(task.branch, large), /\.lfsconfig in the working tree/); rmSync(join(host.P.work, '.lfsconfig'));
    git('config', '--unset', 'lfs.url'); sendLarge(task.branch, large);
  } finally { names.forEach((k, i) => { if (before[i] === undefined) delete process.env[k]; else process.env[k] = before[i]; }); }
  put(from, '.gitattributes', 'public/media/** filter=secret\n'); sh(from, 'commit', '-qam', 'another filter'); git('fetch', '-q', 'origin'); git('checkout', '-q', '--detach', 'origin/main');
  const { storeProblem } = await import('../src/assets.mjs'); assert.match(storeProblem(['public/media/a.png']), /a filter of git that Peer does not know/); assert.equal(storeProblem(['src/a.mjs']), null);
});

test('what a task makes carries the layers of use.mark, and the pull request names them', { skip, timeout: 60_000 }, async () => {
  const n = await world('marked', { plan: `${PLAN}\n${file('.peer-task/assets.json', JSON.stringify([LIST[1]]))}` });
  const signer = `  signer: { kind: mark, layer: signature, takes: [wav], run: "cp {file} {out}; printf sealed >> {out}", find: "tail -c 6 {file}", answers: { found: "/sealed/", absent: "/^$/" } }\n  gone: { kind: mark, layer: signature, takes: [wav], run: "no-such-program {file} {out}", find: "no-such-program {file}", answers: { found: "/x/", absent: "/y/" }, install: "get it" }\n`;
  const settings = readFileSync(MACHINE_FILE, 'utf8').replace('models:\n', `models:\n${signer}`).replace('sound: bell }', 'sound: bell, mark: gone }\nassets: auto');
  writeFileSync(MACHINE_FILE, settings);
  assert.match((await stopOf(runTask(n))).message, /gone is chosen and its program is missing.*\n?Install it: get it/s); assert.deepEqual(calls(), [], 'said before anything is made');
  writeFileSync(MACHINE_FILE, settings.replace('mark: gone', 'mark: signer'));
  await runTask(n); const [made] = readTask(n).assets;
  assert.deepEqual(made.marks, ['signer']); assert.ok(git('show', `HEAD:${made.path}`).endsWith('sealed'));
  assert.match(readFileSync(join(home, 'fake/pr.md'), 'utf8'), /done\.wav`: sound, .*, marked with signer, from the words/);
});

test('a 3D object is made from a picture of the same list, and again when that picture changes', { skip, timeout: 60_000 }, async () => {
  const where = { paths: ['public/media/**'], extensions: { image: 'png', '3d': 'glb' }, pictured: ['3d'] };
  const cart = { path: 'public/media/cart.glb', kind: '3d', words: 'a red cart', image: 'public/media/cart.png' };
  assert.deepEqual(assetProblems([cart, LIST[0]], where), []);
  assert.match(assetProblems([{ ...cart, image: undefined }, LIST[0]].map((a) => JSON.parse(JSON.stringify(a))), where)[0], /\[0\]\.image: missing/);
  for (const image of ['/etc/passwd', 'public/media/cart.glb']) assert.match(assetProblems([{ ...cart, image }, LIST[0]], where)[0], /is not a picture: png, jpg or webp/);
  // A picture may start from another one, where the generator takes one, and a ring of them has no first one.
  const a = { ...LIST[0], path: 'public/media/a.png', image: 'public/media/b.png' }; const b = { ...LIST[0], path: 'public/media/b.png', image: 'public/media/a.png' }; const both = { ...where, starts: ['3d', 'image'] };
  assert.match(assetProblems([a], where)[0], /what makes image here starts from no picture/); assert.deepEqual(assetProblems([a], both), []); assert.deepEqual(assetProblems([{ ...a, image: a.path }], both), [], 'changed in its own place'); assert.match(assetProblems([a, b], both)[0], /is made from this one/);
  // The object is listed first, and still made last.
  const n = await world('solid', { assets: 'assets: { paths: ["public/media/**"], kinds: [image, 3d] }', plan: `${file('.peer-task/plan.md', 'Change src/double.mjs, show public/media/cart.glb')}\n${file('.peer-task/assets.json', JSON.stringify([cart, LIST[0]]))}` });
  const object = join(home, 'cart-object'); const json = '{"meshes":[{}]}  '.slice(0, 16); const head = Buffer.alloc(20); head.write('glTF'); [2, 36, 16].forEach((x, i) => head.writeUInt32LE(x, 4 + i * 4)); head.write('JSON', 16); writeFileSync(object, Buffer.concat([head, Buffer.from(json)]));
  writeFileSync(MACHINE_FILE, readFileSync(MACHINE_FILE, 'utf8').replace('models:\n', `models:\n  solid: { kind: 3d, file: glb, license: MIT, run: "echo solid $(shasum -a 256 {image} | cut -c1-64) >> ${CALLS}; cp ${object} {out}" }\n`).replace('sound: bell }', 'sound: bell, 3d: solid }\nassets: auto'));
  await runTask(n);
  const task = readTask(n); const [solid, picture] = task.assets; const made = calls();
  assert.equal(task.stage, 'open'); assert.match(made[0], /^draw/); assert.deepEqual(made.slice(1), [`solid ${picture.sha256}`]);
  assert.equal(git('show', `HEAD:${solid.path}`).slice(0, 4), 'glTF'); assert.match(readFileSync(join(home, 'fake/pr.md'), 'utf8'), /only read the structure[\s\S]*cart\.glb`: 3d, /);
  assert.ok(seen('.prompt').some((p) => p.includes('3d starts from one: "image", its path') && p.includes('whole object alone')));
  // An object made from another take of the picture is not kept.
  const { makeAssets, mediaFor } = await import('../src/assets.mjs'); const folder = join(host.P.root, 'made-3d'); const list = [cart, LIST[0]]; const media = mediaFor();
  await makeAssets(list, media, folder); const before = calls().length;
  await makeAssets(list, media, folder); assert.equal(calls().length, before, 'nothing twice');
  const file3 = join(folder, 'made.json'); const kept = JSON.parse(readFileSync(file3, 'utf8')); const key = Object.keys(kept).find((k) => kept[k].picture); kept[key].picture = 'another'; writeFileSync(file3, JSON.stringify(kept));
  await makeAssets(list, media, folder); assert.equal(calls().length, before + 1); assert.match(calls().at(-1), /^solid/);
});

// --- a task that delivers media and nothing else -----------------------------------------------------
const ONLY = (list) => `${file('.peer-task/plan.md', 'MEDIA ONLY\n- the cart is seen: public/media/cart.png')}\n${file('.peer-task/assets.json', JSON.stringify(list))}`;
const accepts = 'assets: { paths: ["public/media/**"], kinds: [image, video, sound] }';
const auto = (extra = (t) => t) => writeFileSync(MACHINE_FILE, `${extra(readFileSync(MACHINE_FILE, 'utf8'))}assets: auto\n`);
const refusing = (times, where) => `c=$(ls ${home}/fake/seen | wc -l); f=${home}/fake/refused; echo x >> $f; if [ $(wc -l < $f) -le ${times} ]; then echo 'VERDICT: {"accepted":false,"findings":[{"severity":"blocking","where":"${where}","text":"the cart is not red"}]}'; else ${ACCEPT}; fi`;
const reviewBy = (script) => { rmSync(join(home, 'fake/refused'), { force: true }); const f = join(home, 'fake/agent.sh'); writeFileSync(f, readFileSync(f, 'utf8').replace(/(\*"THE REVIEW"\*\) if .*?fi\n)[\s\S]*?\n;;/, (_, head) => `${head}${script}\n;;`)); };
const journal = (n) => readFileSync(join(host.P.state, String(n), 'journal.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((e) => e.type === 'step-done').map((e) => `${e.facts.step} ${e.facts.by} ${e.facts.to}`);
const prompts = (words) => seen('.prompt').filter((p) => p.includes(words));

test('an image, a video and a sound are delivered without a test or code, judged, up to the pull request', { skip, timeout: 60_000 }, async () => {
  const clip = { path: 'public/media/intro.mp4', kind: 'video', words: 'waves', width: 256, height: 256, seconds: 1 };
  const n = await world('only', { assets: accepts, plan: ONLY([...LIST, clip]) });
  auto((t) => t.replace('models:\n', `models:\n  move: { kind: video, file: mp4, license: MIT, run: "ffmpeg -v error -y -f lavfi -i testsrc=size={width}x{height}:rate=24 -frames:v {frames} -pix_fmt yuv420p {out}" }\n`).replace('sound: bell }', 'sound: bell, video: move }').replace('reviewer: { tool: fake }', 'reviewer: { tool: fake, vision: true }'));
  await runTask(n);
  const task = readTask(n); assert.deepEqual([task.stage, task.work, task.assets.map((a) => a.path)], ['open', 'media', [LIST[0].path, LIST[1].path, clip.path]]);
  assert.deepEqual(journal(n), ['ready next plan', 'plan next assets', 'assets next review', 'review next merge', 'merge next pr', 'pr next open']);
  assert.equal(prompts('THE FAILING TEST').length + prompts('THE CODE.').length + prompts('THE EXAMINER').length, 0);
  assert.deepEqual(git('diff', '--name-only', `${task.base}...HEAD`).split('\n').sort(), [LIST[0].path, LIST[1].path, clip.path].sort());
  const [read] = prompts('THE REVIEW'); assert.match(read, /no code and no test is expected/); assert.match(read, /intro\.mp4: 1\.\d s, 256x256\. Its beginning, middle and end: `\.peer-task\/media-3-1\.jpg`/); assert.match(read, /done\.wav: 1\.0 s\. Nobody here can hear it/);
  const body = readFileSync(join(home, 'fake/pr.md'), 'utf8');
  assert.match(body, /not applicable, this change holds media and no code/); assert.match(body, /review accepted them, which is a model's word/); assert.match(body, /intro\.mp4`: video, `move \(MIT\)`/);
  assert.equal(merged(), ''); assert.match(task.merging.holds.join(), /nobody has looked at the media/); assert.doesNotMatch(task.merging.holds.join(), /tests were not all proven|hidden/);
});

test('a refused picture goes back to the plan: another take for the same words, the others untouched, and it ends', { skip, timeout: 60_000 }, async () => {
  const n = await world('again', { assets: accepts, plan: ONLY(LIST) }); auto(); reviewBy(refusing(1, LIST[0].path));
  await runTask(n);
  assert.equal(readTask(n).stage, 'open'); assert.equal(calls().filter((c) => c.startsWith('draw')).length, 2); assert.equal(calls().filter((c) => c.startsWith('bell')).length, 1, 'the sound was not blamed');
  assert.deepEqual(readTask(n).assets.map((a) => a.seed), [1010, 1]); assert.ok(journal(n).includes('review back plan'));
  assert.match(prompts('THE PLAN').at(-1), /judged, and refused:[\s\S]*the cart is not red[\s\S]*Keep the words of the other files/);
  const { rounds } = readTask(n); assert.equal(rounds.review, 2);
  // Refused for ever, it stops after the tries of its judge and says what is wrong.
  const m = await world('never', { assets: accepts, plan: ONLY(LIST) }); auto(); reviewBy(refusing(99, 'nothing'));
  assert.match((await stopOf(runTask(m))).message, /review still refuses after 3 refusals:[\s\S]*not red/); assert.equal(calls().length, 6);
});

test('new words wait for the person again, and a plan may find that code is needed after all', { skip, timeout: 60_000 }, async () => {
  const other = LIST.map((a, i) => (i === 0 ? { ...a, words: 'a bright red cart' } : a));
  const n = await world('words', { assets: accepts, plan: `if [ -s ${CALLS} ]; then ${ONLY(other)}\nelse ${ONLY(LIST)}\nfi` }); reviewBy(refusing(1, LIST[0].path));
  const first = (await stopOf(runTask(n))).assets.hash; const second = await stopOf(runTask(n, undefined, { assets: first }));
  assert.match(second.message, /a bright red cart/); assert.notEqual(second.assets.hash, first); assert.equal(calls().length, 2, 'nothing more before the answer');
  await runTask(n, undefined, { assets: second.assets.hash }); assert.equal(readTask(n).stage, 'open'); assert.equal(calls().length, 3);
  const m = await world('code', { assets: accepts, plan: `if [ -s ${CALLS} ]; then ${PLAN}\nelse ${ONLY(LIST)}\nfi` }); auto(); reviewBy(refusing(1, 'src/double.mjs'));
  await runTask(m); const task = readTask(m);
  assert.deepEqual([task.stage, task.work, task.red], ['open', undefined, 'proven']); assert.deepEqual(git('diff', '--name-only', `${task.base}...HEAD`).split('\n'), ['src/double.mjs', 'test/double.test.mjs']);
});

test('a person sends media back with words, and "MEDIA ONLY" without a list is not taken at its word', { skip, timeout: 60_000 }, async () => {
  const { sendBack, waysBack } = await import('../src/steer.mjs');
  const n = await world('person', { assets: accepts, plan: ONLY(LIST) }); auto(); await runTask(n);
  assert.deepEqual(waysBack(n), ['plan']); sendBack(n, 'plan', 'the cart must fill the picture'); await runTask(n);
  assert.equal(readTask(n).stage, 'open'); assert.match(prompts('THE PLAN').at(-1), /the cart must fill the picture/); assert.equal(calls().length, 4);
  const m = await world('bare', { assets: accepts, plan: file('.peer-task/plan.md', 'MEDIA ONLY') }); auto();
  assert.match((await stopOf(runTask(m))).message, /needs the list of the files/); assert.deepEqual(calls(), []);
});

test('the plan of a task of media is read before anything is made, and another text starts again from the plan', { skip, timeout: 60_000 }, async () => {
  const { change, taskAt } = await import('../src/change.mjs'); const { graphOf, graphProblems } = await import('../src/graph.mjs'); const { flowFor } = await import('../src/proven.mjs');
  const once = `if [ -e ${home}/fake/read ]; then ${ACCEPT}; else touch ${home}/fake/read; echo 'VERDICT: {"accepted":false,"findings":[{"severity":"blocking","where":"the cart","text":"its colour is missing"}]}'; fi`;
  const n = await world('read', { assets: accepts, plan: ONLY(LIST), spec: once }); const { hash, body, title } = taskAt(host.P.state, n);
  change(host.P.state, n, { title, body: `${body}\n\nLoops: spec 3, review 5`, hash, from: 'r9' });
  const waits = await stopOf(runTask(n)); assert.deepEqual(calls(), []); assert.equal(readTask(n).work, 'media');
  assert.deepEqual(journal(n).filter((m) => /plan|spec/.test(m)), ['ready next plan', 'plan next spec', 'spec back plan', 'plan next spec', 'spec next assets']);
  assert.match(prompts('THE READING OF THE PLAN')[0], /made after your reading:[\s\S]*a soft bell/); assert.match(prompts('Step: THE PLAN').at(-1), /its colour is missing/);
  const t = readTask(n); const flow = flowFor(t); assert.deepEqual(flow.map((s) => [s.step, s.tries]).filter(([s]) => s !== 'plan'), [['spec', 3], ['assets', undefined], ['review', 5]]); assert.deepEqual(graphProblems(graphOf(flow, { shape: t.shape, media: true })), []);
  // Made, judged and delivered; before that, the person accepts another text: nothing of the former one is kept.
  change(host.P.state, n, { title, body: `${body}\n- [ ] the cart is blue`, hash: taskAt(host.P.state, n).hash, from: 'r10' });
  await runTask(n, undefined, { assets: waits.assets.hash });
  assert.match(prompts('Step: THE PLAN').at(-1), /The issue was rewritten[\s\S]*set aside/); assert.doesNotMatch(prompts('Step: THE PLAN').at(-1), /judged, and refused/);
  assert.deepEqual([readTask(n).stage, readTask(n).work, readTask(n).asked.revision], ['open', 'media', 2]);
});

// --- files that a step asks for, once the work is under way --------------------------------------------
const BELL = { path: 'public/media/bell.wav', kind: 'sound', words: 'a bell', seconds: 1 };
const asks = (list) => file('.peer-task/assets.json', JSON.stringify(list));
// The nth time that a step is played.
const nth = (name, ways) => `mkdir -p ${home}/fake/times; echo x >> ${home}/fake/times/${name}; case $(wc -l < ${home}/fake/times/${name} | tr -d ' ') in\n${ways.map((w, i) => `${i === ways.length - 1 ? '*' : i + 1}) ${w.trimEnd()}\n;;`).join('\n')}\nesac`;
const again = () => rmSync(join(home, 'fake/times'), { recursive: true, force: true });

test('the code asks for a sound that its plan did not foresee: same approval, same place, then it goes on', { skip, timeout: 60_000 }, async () => {
  again(); const n = await world('later', { plan: file('.peer-task/plan.md', 'Change src/double.mjs and play public/media/bell.wav'), code: nth('code', [`${file('src/half.mjs', 'export const half = 1;')}${asks([BELL])}`, file('src/double.mjs', RIGHT)]) });
  const stopped = await stopOf(runTask(n)); assert.match(stopped.message, /"code" asks for 1 file\(s\), made with your rights/); assert.deepEqual(calls(), []);
  const t = readTask(n); assert.equal(t.stage, 'assets'); assert.deepEqual(t.wants, { step: 'code', times: 1, attempt: 1 }); assert.match(git('show', 'HEAD:src/half.mjs'), /half/, 'what the step had done is kept');
  const { waysBack } = await import('../src/steer.mjs'); assert.deepEqual(waysBack(n), ['plan', 'test', 'code'], 'a person who does not want it may say so');
  await runTask(n, undefined, { assets: stopped.assets.hash });
  const done = readTask(n); assert.deepEqual([done.stage, done.wants, done.red], ['open', undefined, 'proven']); assert.deepEqual(calls(), ['bell a bell']); assert.deepEqual(done.assets.map((a) => [a.path, a.by]), [[BELL.path, 'code']]);
  const codes = prompts('THE CODE.'); assert.equal(codes.length, 2); assert.match(codes[0], /image, sound, document, slides, sheet, diagram, design, or any other file that a script can write\), leave no placeholder[\s\S]*`\.peer-task\/files\.md`/); assert.match(codes[1], /# The files that you asked for\nThey are made, committed and in place: public\/media\/bell\.wav[\s\S]*2 time\(s\) at most/);
  assert.ok(journal(n).includes('code ask assets') && journal(n).includes('assets made code'), journal(n).join('\n')); assert.match(readFileSync(join(home, 'fake/pr.md'), 'utf8'), /bell\.wav`: sound/);
});
test('a file that a judge refused is asked again, with other words or for another take, and the one of the plan stays when the code begins again', { skip, timeout: 90_000 }, async () => {
  again(); const same = [LIST[1]]; const n = await world('take', { plan: `${PLAN}\n${asks(same)}`, code: nth('code', [file('src/double.mjs', RIGHT), asks(same), 'true']) }); auto(); reviewBy(refusing(1, 'public/media/done.wav'));
  await runTask(n); const t = readTask(n); assert.equal(t.stage, 'open', t.stopped?.reason); assert.equal(calls().length, 2); const [a] = t.assets;
  assert.deepEqual([t.assets.length, a.by, a.before.seed, a.before.by, a.seed !== a.before.seed], [1, 'code', 1, undefined, true], 'the same words give another take');
  const fixes = prompts('THE FIX.'); assert.equal(fixes.length, 2); assert.match(fixes[1], /the cart is not red[\s\S]*They are made, committed and in place/, 'it still knows what was refused');
});
test('what cannot be made goes back to whoever asked, who does without; and nobody asks for ever', { skip, timeout: 90_000 }, async () => {
  again(); const n = await world('without', { plan: file('.peer-task/plan.md', 'Change src/double.mjs'), code: nth('code', [asks([BELL]), file('src/double.mjs', RIGHT)]) }); auto((t) => t.replace('sound: bell }', 'sound: silent }'));
  await runTask(n); assert.equal(readTask(n).stage, 'open'); assert.match(prompts('THE CODE.')[1], /Peer could not make them:\nno take of public\/media\/bell\.wav passes the checks/); assert.ok(!git('ls-files').includes('bell.wav'));
  again(); const m = await world('forever', { plan: file('.peer-task/plan.md', 'Change src/double.mjs'), code: `${asks([{ ...BELL, words: 'bell $RANDOM' }]).replace("<<'X'", '<<X')}` }); auto();
  assert.match((await stopOf(runTask(m))).message, /asked for files 3 times already/); assert.equal(calls().length % 3, 0);
  const wrong = await world('elsewhere', { plan: file('.peer-task/plan.md', 'Change src/double.mjs'), code: nth('other', [`${asks([{ ...BELL, path: 'src/bell.wav' }])}${file('src/double.mjs', RIGHT)}`, 'true']) }); auto();
  await runTask(wrong); assert.equal(readTask(wrong).stage, 'open'); assert.match(prompts('THE FIX.')[0], /src\/bell\.wav[\s\S]*not where this project keeps its media/); assert.deepEqual(calls(), []);
});

// --- a picture that starts from another one ----------------------------------------------------------
const EDIT = (t) => t.replace(/(draw-web: \{ kind: image, file: png, license: MIT,)/, `$1 with_image: "echo change $(shasum -a 256 {image} | cut -c1-64) {width}x{height} {prompt} >> ${CALLS}; ffmpeg -v error -y -i {image} -vf scale={width}:{height},negate -frames:v 1 {out}; :",`);
const LOGO = 'public/media/logo.png'; const wide = (c) => writePicture(blank(400, 200, c)); const colour = (b) => { const p = readPicture(b); return [...p.data.subarray(0, 3)]; }; const near = (b, want) => colour(b).every((c, i) => Math.abs(c - want[i]) < 12);
const held = (path) => spawnSync('git', ['-C', host.P.work, 'show', `HEAD:${path}`], { maxBuffer: 1 << 26 }).stdout;

test('a step has a picture of the repository changed in its place: approved with its content, judged beside the former one', { skip, timeout: 90_000 }, async () => {
  again(); const change = (words) => [{ path: LOGO, kind: 'image', words, image: LOGO }];
  const n = await world('logo', { plan: file('.peer-task/plan.md', 'Change src/double.mjs and the logo'), code: nth('code', [`mkdir -p public/media; cp ${home}/red.png ${LOGO}; ${asks(change('the same logo, in blue'))}`, asks(change('the same logo, in blue')), asks(change('the same logo, darker')), file('src/double.mjs', RIGHT)]) });
  writeFileSync(join(home, 'red.png'), wide([200, 40, 40])); auto((t) => EDIT(t).replace('reviewer: { tool: fake }', 'reviewer: { tool: fake, vision: true }'));
  await runTask(n); const t = readTask(n); assert.equal(t.stage, 'open', t.stopped?.reason); const made = calls(); assert.equal(made.length, 3);
  const [first, second, third] = made.map((l) => l.split(' ')); assert.equal(first[2], '1472x704', 'the proportions of the picture it starts from'); assert.equal(second[1], first[1], 'another take starts from the same picture, not from its own result'); assert.notEqual(third[1], first[1], 'other words start from what is there');
  const [a] = t.assets; assert.deepEqual([t.assets.length, a.path, a.image, a.by, /^start-[0-9a-f]{16}\.png$/.test(a.start)], [1, LOGO, LOGO, 'code', true]);
  assert.match(prompts('THE REVIEW')[0], /logo\.png: made from the picture `\.peer-task\/start-1\.png`\. Open both/); assert.match(readFileSync(join(home, 'fake/pr.md'), 'utf8'), /logo\.png`: image, .*from the words `the same logo, darker` and the picture `public\/media\/logo\.png`/);
  assert.match(prompts('THE CODE.')[0], /`\.peer-task\/files\.md`/); assert.ok(near(held(LOGO), [200, 40, 40].map((c) => 255 - c)) || near(held(LOGO), [200, 40, 40]));
});
test('the picture that a person gives is where a new one starts, even for a model that sees nothing; another content is another approval', { skip, timeout: 90_000 }, async () => {
  const { sendFile } = await import('../src/files.mjs'); const poster = { path: 'public/media/poster.png', kind: 'image', words: 'the same scene at night', image: '.peer-task/picture-1.png' }; const small = { path: 'public/media/small.png', kind: 'image', words: 'closer', image: poster.path, width: 256, height: 256 };
  const go = async (name, colours) => {
    await world(name, { assets: accepts, plan: `${file('.peer-task/plan.md', 'MEDIA ONLY\n- the scene is seen at night: public/media/poster.png')}\n${asks([small, poster])}` }); writeFileSync(MACHINE_FILE, EDIT(readFileSync(MACHINE_FILE, 'utf8')));
    const { number } = openRequest('demo', 'the same scene at night', 'web', { given: [sendFile('demo', { name: 'scene.png', bytes: wide(colours) }).id] }); accept('demo', number, (await clarify(number)).proposal.revision); return { number, stopped: await stopOf(runTask(number)) };
  };
  const one = await go('photo', [10, 200, 10]); assert.match(one.stopped.message, /image public\/media\/poster\.png, with draw-web, from \.peer-task\/picture-1\.png: the same scene at night/); assert.deepEqual(calls(), []);
  await runTask(one.number, undefined, { assets: one.stopped.assets.hash }); const t = readTask(one.number); assert.equal(t.stage, 'open', t.stopped?.reason);
  const [near1, from1] = t.assets; const made = calls(); assert.equal(made.length, 2); assert.match(made[0], /the same scene at night$/, 'what the other one starts from is made first'); assert.equal(made[1].split(' ')[1], from1.sha256); assert.deepEqual([near1.start, near1.image], [undefined, poster.path]); assert.ok(near(held(poster.path), [245, 55, 245]));
  assert.match(readFileSync(join(home, 'fake/pr.md'), 'utf8'), /poster\.png`: image, .* and a picture that was given/);
  const two = await go('photo2', [10, 10, 200]); assert.notEqual(two.stopped.assets.hash, one.stopped.assets.hash);
});
test('a picture that is not there, is no picture, or is reached through a link starts nothing', { skip, timeout: 60_000 }, async () => {
  again(); writeFileSync(join(home, 'red.png'), wide([200, 40, 40])); const from = (...images) => asks(images.map((image, i) => ({ path: `public/media/new${i}.png`, kind: 'image', words: 'x', image })));
  const n = await world('nothing', { plan: file('.peer-task/plan.md', 'Change src/double.mjs'), code: nth('code', [`echo no > .peer-task/fake.png; ln -s ${home}/red.png .peer-task/link.png; ${from('public/none.png', '.peer-task/fake.png', '.peer-task/link.png')}${file('src/double.mjs', RIGHT)}`, 'true']) }); auto(EDIT);
  await runTask(n); assert.equal(readTask(n).stage, 'open', readTask(n).stopped?.reason); assert.deepEqual(calls(), []);
  assert.match(prompts('THE FIX.')[0], /there is no picture at "public\/none\.png"[\s\S]*fake\.png": it is no png, jpg or webp picture[\s\S]*goes through a link/);
});
