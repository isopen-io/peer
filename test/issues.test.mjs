// The open issues are read several pages at a time.
import assert from 'node:assert/strict';
import { chmodSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { home, origin, put } from './scene.mjs';

const { openIssues } = await import('../src/loop.mjs');
let world = 60;
const with_ = async (script, work) => {
  origin(world += 1); put(home, 'bin/gh', `#!/bin/sh\necho x >> ${home}/calls\npage=$(printf '%s' "$2" | sed 's/.*[?&]page=//')\n${script}\n`); chmodSync(join(home, 'bin/gh'), 0o755);
  const path = process.env.PATH; process.env.PATH = `${home}/bin:${path}`;
  try { return await work(); } finally { process.env.PATH = path; }
};
// Page p holds the numbers from (p-1)*100+1; the last one repeats an issue, as when one is opened meanwhile.
const pages = (last) => `${process.execPath} -e '
const p = Number(process.argv[1]); const n = p > ${last} ? 0 : p === ${last} ? 3 : 100; const back = p === ${last} && p > 1 ? 1 : 0;
console.log(JSON.stringify(Array.from({ length: n }, (_, i) => ({ number: (p - 1) * 100 + i + 1 - back, title: "t", labels: [], ...(p === 1 && i === 0 && { pull_request: {} }) }))));' "$page"`;

test('every page is read, once each issue, without the pull requests', async () => {
  const list = await with_(pages(13), openIssues);
  assert.equal(list.length, 1200 + 2 - 1);
  assert.equal(new Set(list.map((i) => i.number)).size, list.length);
  assert.equal(list[0].number, 2);
});
test('a small project asks for one page', async () => assert.equal((await with_(pages(1), openIssues)).length, 2));
test('a page that GitHub refuses is a failure, never a shorter list', async () => {
  await assert.rejects(with_(`[ "$page" = 7 ] && { echo "HTTP 502" >&2; exit 1; }\n${pages(13)}`, openIssues), /502/);
});
