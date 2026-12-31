// The documents of the invented fleet: a text, a presentation and a workbook, the files that people sent, and what a session
// made, kept in memory by the very rules of the real ones.

import { stop } from '../../config.mjs';
import { makeDocument } from '../../documents.mjs';
import { asksWith } from '../../asks.mjs';
import { filesWith } from '../../files.mjs';
import { givingWith } from '../../given.mjs';
import { inMemory } from '../../kept.mjs';
import { papersWith } from '../../papers.mjs';
import { blank, writePicture } from '../../visual.mjs';

const OFFER = `---
title: Offer for the new shop
subtitle: What we would build, when, and for how much
author: Ana
accent: "#1F5C57"
---

# What you asked for

Your customers fill a basket on their phone and lose it on the way home. You want them to **find it again** on any device, *without an account*.

We propose three steps, each one useful by itself:

1. The basket is kept for 30 days on the device
2. A link sends it to another one
    - by mail
    - by a code to scan
3. A reminder, only for who asked for it

## What it costs

| Step | Days | Price |
|---|--:|--:|
| Keep the basket | 6 | 3,900 EUR |
| Send it | 9 | 5,850 EUR |
| Remind | 4 | 2,600 EUR |

> The first step pays for itself with twelve baskets a month.

## What we need from you

- Access to the shop's test server
- One person who answers within a day: see [the working rules](https://example.org/rules)
`;
const TALK = `---
title: The basket that waits
author: Ana
accent: "#1F5C57"
---

# The basket that waits

What we learned in six weeks

---

# Four baskets in ten are lost

- People start on the phone, and finish at home
- Nobody makes an account to buy socks
- What is lost is **38 EUR** on average

Notes: Give the figure, then stop. The next slide answers it.

---

# Before and after

- A basket lives in one browser
- Closing the page loses it

||

- A basket lives 30 days
- A link carries it anywhere

---

# What comes next

| Week | What |
|---|---|
| 1 | Measure for real |
| 2 | Send a basket by a code |

Notes: Ask who wants to try it.
`;
const COSTS = `title: What the shop costs
sheets:
  - name: Costs
    columns:
      - { header: What, type: text }
      - { header: From, type: date }
      - { header: Months, type: integer }
      - { header: A month, type: money, currency: EUR }
      - { header: Total, type: money, currency: EUR, formula: "=C{row}*D{row}" }
      - { header: Share, type: percent, formula: "=E{row}/SUM(E$2:E$6)" }
    rows:
      - [Hosting, 2027-01-01, 12, 48]
      - [Payment, 2027-01-01, 12, 25]
      - [Pictures, 2027-02-01, 3, 180]
      - [Support, 2027-03-01, 10, 320]
      - [Translations, 2027-04-01, 2, 450]
    total: [Total, null, null, null, "=SUM(E2:E{last})", "=SUM(F2:F{last})"]
  - name: Sales
    columns:
      - { header: Month, type: text }
      - { header: Orders, type: integer }
      - { header: Basket, type: money, currency: EUR }
      - { header: Sales, type: money, currency: EUR, formula: "=B{row}*C{row}" }
      - { header: Good, type: text, formula: '=IF(D{row}>=5000,"yes","not yet")' }
    rows:
      - [January, 96, 38.5]
      - [February, 121, 39.2]
      - [March, 158, 41]
    total: [Sum, "=SUM(B2:B{last})", "=AVERAGE(C2:C{last})", "=SUM(D2:D{last})", null]
`;

const STOCK = `# What we say about stock

A person who reads this is about to pay. Say what is left, and nothing that worries them.

| What is left | What we write |
|---|---|
| 5 or more | nothing |
| 1 to 4 | "Only 3 left" |
| none | "Sold out, back on Tuesday" |

Never "hurry", and never a red text.
`;
const PRICES = 'item,price,tax\nTeapot,24.50,20\nCup,8.90,20\nTin of tea,12.00,5.5\nInfuser,6.40,20\n';
const AVOID = '# Words we never use\n\n- simply, just, easily\n- please note that\n- leverage\n';
const LIST = `---
title: Prices, spring
---

# Prices, spring

| Item | Price |
|---|--:|
| Teapot | 24.50 EUR |
| Cup | 8.90 EUR |
| Tin of tea | 12.00 EUR |
`;
const PATH = 'sequenceDiagram\n  Person->>Shop: puts a cup in the cart\n  Shop->>Stock: how many are left?\n  Stock-->>Shop: 3\n  Shop-->>Person: Only 3 left\n';
// A cart that is drawn with rectangles: an empty screen, its message and its button.
const screen = () => {
  const p = blank(480, 320, [250, 249, 246]); const box = (x, y, w, h, colour) => { for (let j = y; j < y + h; j += 1) for (let i = x; i < x + w; i += 1) p.data.set(colour, (j * p.width + i) * 4); };
  box(0, 0, 480, 40, [31, 92, 87]); box(20, 14, 90, 12, [250, 249, 246]); box(400, 10, 60, 20, [235, 160, 70]); box(150, 90, 180, 90, [226, 222, 212]); box(165, 105, 150, 60, [250, 249, 246]); box(130, 200, 220, 12, [90, 90, 90]); box(170, 220, 140, 8, [170, 168, 160]); box(170, 250, 140, 34, [31, 92, 87]); return writePicture(p);
};

const MINUTE = 60_000; const DAY = 1440 * MINUTE;
// What a session of the shop made, a week ago.
const MADE = { shop: [['r4', 1, 'docs/prices.docx', 'document', 'the prices, for the people who sell', 'docs/prices.docx.md', () => makeDocument('document', 'docx', LIST)], ['r4', 3, 'docs/stock.mmd', 'diagram', 'who asks whom how many are left', null, () => Buffer.from(PATH)]] };
const WORDS = { 'r4.1': 'Prices, spring\n\n| Item | Price |\n| Teapot | 24.50 EUR |\n| Cup | 8.90 EUR |\n| Tin of tea | 12.00 EUR |\n', 'r4.3': PATH };
const madeHere = (clock) => {
  const start = clock(); const of = (project) => MADE[project] ?? []; const size = new Map(of('shop').map((m) => [m[2], m[6]().length]));
  const find = (project, id) => of(project).find(([n, i]) => `${n}.${i}` === id) ?? stop(`no file "${id}" in ${project}`);
  const open = new Set(); return {
    shareMade: (project, id, on) => { find(project, id); if (on) open.add(id); else open.delete(id); },
    madeOf: (project) => of(project).map(([number, i, path, kind, words, source]) => ({ id: `${number}.${i}`, number, session: number, path, name: path.split('/').at(-1), kind, words, source, at: start - 5 * DAY, url: 'https://github.com/acme/shop/pull/207', shared: open.has(`${number}.${i}`), size: size.get(path) })),
    madeBytes: (project, id) => find(project, id)[6](), madeWords: (project, id) => { find(project, id); return { text: WORDS[id] }; },
  };
};
// → { papers, files, made, giving }, as the real ones answer.
export const demoLibrary = (clock) => {
  let late = 0; const then = () => clock() - late; const papers = papersWith(inMemory(), { office: () => null, clock: then }); const ana = { person: 'ana', hub: null }; const leo = { person: 'leo', hub: null }; const owner = { owner: true, hub: null };
  const wrote = (project, kind, text, by, ago, ai = false) => { late = ago; const p = papers.openPaper(project, kind, { text, by, ai, why: ai ? 'written by the model' : 'made' }); late = 0; return p; };
  const first = wrote('shop', 'document', OFFER.replace('twelve baskets', 'twenty baskets'), ana, 2 * DAY, true); late = 40 * MINUTE; papers.savePaper('shop', first.id, { text: OFFER, revision: 1, by: ana });
  wrote('shop', 'slides', TALK, ana, 3 * 60 * MINUTE); wrote('shop', 'sheet', COSTS, owner, 26 * 60 * MINUTE); late = 0;
  // The libraries that read an Office file stay out of a demo: Peer's own reading is enough here.
  const files = filesWith(inMemory(), { clock: then, outline: async () => ({ problem: 'nothing is started in a demo' }) }); const sent = (project, name, bytes, by, ago) => { late = ago; files.sendFile(project, { name, bytes: Buffer.from(bytes), by }); late = 0; };
  sent('shop', 'What we say about stock.docx', makeDocument('document', 'docx', STOCK), leo, 28 * MINUTE); sent('shop', 'empty-cart.png', screen(), ana, 130 * MINUTE); sent('shop', 'prices-spring.csv', PRICES, ana, 5 * DAY + 60 * MINUTE); sent('handbook', 'words-to-avoid.md', AVOID, owner, 8 * 60 * MINUTE);
  papers.sharePaper('shop', first.id, true, { by: ana }); const made = madeHere(clock);
  // No model is asked in a demo: after a few seconds, a line stands for what it would write.
  const asks = asksWith(inMemory(), { clock }); const line = (words) => `In this demo no model is asked. Here would stand what it writes for: "${words.replace(/\s+/g, ' ')}"`;
  const changed = { document: (t, w) => `${t.trimEnd()}\n\n${line(w)}\n`, slides: (t, w) => `${t.trimEnd()}\n\n---\n\n# What was asked\n\n- ${line(w)}\n`, sheet: (t) => t.replace(/^title: .*$/m, 'title: What the shop costs, as asked') };
  const answered = (a) => {
    if (a.state !== 'waits' || clock() - a.at < 4000) return a; const { project, of, words, by } = a;
    if (!/^d\d/.test(of)) return asks.answerAsk(project, a.id, { made: papers.openPaper(project, 'document', { text: `# ${line(words)}\n`, by, ai: true, why: 'written by the model' }).id, note: 'Its words became a document of the page, without its first look: nothing is started in a demo' });
    const p = papers.paper(project, of); const text = changed[p.kind](a.first ? `# ${p.title}` : p.text, words);
    if (a.copy) return asks.answerAsk(project, a.id, { made: papers.openPaper(project, p.kind, { text, by, ai: true, why: 'written by the model' }).id });
    if (a.first && p.kind !== 'sheet') { papers.savePaper(project, of, { text, revision: p.revision, by, ai: true, why: 'written by the model' }); return asks.answerAsk(project, a.id, { made: of }); }
    return asks.answerAsk(project, a.id, { text });
  };
  const alive = { ...asks, askOf: (project, id) => answered(asks.askOf(project, id)), asksOf: (project) => asks.asksOf(project).map(answered) };
  return { papers, files, made, asks: alive, loop: async () => 'running', giving: givingWith({ paper: papers.paper, file: files.file }) };
};
