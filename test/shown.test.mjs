// What people show and say: pictures, reasons, choices, and a conversation held beside a task.
import { agents, file, home, host, origin } from './scene.mjs';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const { opencodeConfig, resolveAgent } = await import('../src/agents.mjs');
const { clarify } = await import('../src/clarify.mjs');
const { accept, openRequest, requestOf, requestIssue } = await import('../src/requests.mjs');
const { decidedIn, formatOf, imagesIn, plainPicture, reasonFor, unannounced } = await import('../src/rules.mjs');

const PROPOSAL = file('.peer-task/request.md', '# A sentence is shown\n\n## Context\nnothing is shown\n\n## Done when\n- [ ] a sentence');
test('a picture shown in a request reaches the model, beside the task under way, and stays with the request', async () => {
  origin('shown');
  agents({ clarify: `ls .peer-task > "$TMPDIR/../given"\n${PROPOSAL}` });
  const f = join(home, 'p.png'); writeFileSync(f, plainPicture([1, 2, 3]));
  assert.throws(() => openRequest('demo', 'x', undefined, { files: [join(home, 'none.png')] }), /no picture/);
  const { number } = openRequest('demo', 'this is ugly', undefined, { files: [f] });
  host.aside();
  await clarify(number);
  const r = requestOf('demo', number);
  assert.equal(r.status, 'proposed'); assert.equal(r.pictures.length, 1);
  assert.match(host.AGENT_BOX, /ask-agent$/);
  assert.match(readFileSync(join(host.AGENT_BOX, 'given'), 'utf8'), /picture-1\.png/);
  assert.ok(existsSync(join(host.P.root, 'ask-beside')), 'its own copy of the project');
  assert.ok(!readdirSync(home).includes('now.json'), 'the status of the task under way is left alone');
  accept('demo', number, 1);
  assert.equal(requestIssue('demo', number).pictures.length, 1);
});
test('an issue made clear is not developed as a second task', () => {
  const { number } = openRequest('demo', 'make it clear', undefined, { issue: 7 });
  assert.equal(requestOf('demo', number).issue, 7);
  assert.throws(() => accept('demo', number, 1), /issue #7/);
});
test('only pictures hosted by GitHub are fetched', () => assert.deepEqual(
  imagesIn('![a](https://github.com/user-attachments/assets/ab-12) <img src="https://user-images.githubusercontent.com/1/x.png"> ![b](http://169.254.169.254/x.png) ![c](https://github.com.evil.io/user-attachments/assets/z) https://github.com/user-attachments/assets/ab-12'),
  ['https://github.com/user-attachments/assets/ab-12', 'https://user-images.githubusercontent.com/1/x.png']));
test('each corrected test keeps its own explanation', () => {
  const why = '# Corrected\nIntro.\n## 1. `web/grid.test.tsx`\nthe catalogue\n## 2. `web/sheet.test.tsx`\nthe three columns\n';
  assert.match(reasonFor('web/sheet.test.tsx', why), /^## 2[\s\S]*three columns$/);
  assert.doesNotMatch(reasonFor('web/sheet.test.tsx', why), /catalogue/);
  assert.match(reasonFor('other.test.ts', why), /speaks of other tests/);
  assert.equal(reasonFor('other.test.ts', 'It asked for the old name.'), 'It asked for the old name.');
  assert.deepEqual(unannounced(['src/a.ts', 'src/call.ts'], 'change `a.ts:12`'), ['src/call.ts']);
});
test('a choice made in your place is found in the plan', () => {
  assert.equal(decidedIn('## 1. Change\nx\n## Decided by default\n- blue, not red\n## Risks\nnone'), '- blue, not red');
  assert.equal(decidedIn('## Decided by default\nNone.'), ''); assert.equal(decidedIn('nothing'), null);
  // Whatever is unclear counts as a choice: it holds back the automatic merge.
  assert.match(decidedIn('## 3. Decided by default\n\n### Colour\nblue\n## Risks\nx'), /### Colour\nblue$/);
  assert.match(decidedIn('##### Decided by default\nblue'), /blue/); assert.match(decidedIn('**Decided by default**\nblue'), /blue/);
  assert.match(decidedIn('## Decided by default\nNone of the options fit, so I dropped the check'), /dropped/);
  assert.match(decidedIn('## Decided by default\n## Risks\nx'), /empty/);
});
test('what a model sees and where it searches follow its settings', () => {
  const see = (engine, agent = {}, models = {}) => resolveAgent('a', { agents: { a: agent }, engine: { model: 'm', port: 1, context: 1, ...engine }, models }).vision;
  assert.equal(see({ serve: 'splash serve' }), true); assert.equal(see({ serve: 'splash --language-only' }), false);
  assert.equal(see({ serve: 'x', vision: false }), false); assert.equal(see({ serve: 'x' }, { model: 'z', url: 'http://lan' }), false);
  assert.equal(see({ serve: 'x' }, { model: 'far' }, { far: { model: 'f', url: 'http://lan', vision: true } }), true);
  const template = JSON.parse(readFileSync(new URL('../templates/opencode.json', import.meta.url), 'utf8'));
  const config = (a) => opencodeConfig(template, { url: 'u', model: 'm', context: 1, mcp: {}, ...a });
  assert.deepEqual(config({ web: true, vision: true }).websearch, { provider: 'exa' }); assert.equal(config({ web: false }).websearch, false);
  assert.deepEqual(config({ vision: true }).providers.local.models.model.capabilities.input, ['text', 'image']);
  assert.equal(formatOf(plainPicture([0, 0, 0])), 'png');
});
