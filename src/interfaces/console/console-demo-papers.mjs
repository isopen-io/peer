// The documents of the invented fleet: a text, a presentation and a workbook, kept in memory by the very rules of the real ones.

import { inMemory } from '../../kept.mjs';
import { papersWith } from '../../papers.mjs';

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

const MINUTE = 60_000; const DAY = 1440 * MINUTE;
export const demoPapers = (clock) => {
  let late = 0; const papers = papersWith(inMemory(), { office: () => null, clock: () => clock() - late }); const ana = { person: 'ana', hub: null }; const owner = { owner: true, hub: null };
  const made = (project, kind, text, by, ago, ai = false) => { late = ago; const p = papers.openPaper(project, kind, { text, by, ai, why: ai ? 'written by the model' : 'made' }); late = 0; return p; };
  const first = made('shop', 'document', OFFER.replace('twelve baskets', 'twenty baskets'), ana, 2 * DAY, true); late = 40 * MINUTE; papers.savePaper('shop', first.id, { text: OFFER, revision: 1, by: ana });
  made('shop', 'slides', TALK, ana, 3 * 60 * MINUTE); made('shop', 'sheet', COSTS, owner, 26 * 60 * MINUTE); late = 0; return papers;
};
