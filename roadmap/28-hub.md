# 28 — The hub: a whole project, not one task after the other

## Goal

Peer carried an issue to a pull request. Somebody still had to know that the project had no delivery, no guide, no test on
screen, and which of these came first. Peer now reads the project against the practices of the trade, and proposes what comes
next, whatever its form: code, a document, a design, a film.

## Written on 30 December 2026

1. **Practices** (`practices/`, `src/practices.mjs`): six phases, what each one delivers, six short texts for the sessions.
2. **Where it stands** (`src/standing.mjs`, `peer project`): evidence in the tracked files of the base branch, by kind of
   product. No model.
3. **What comes next** (`src/lead.mjs`, `prompts/lead.md`, `peer lead`): a session that only reads; one to five steps, checked;
   a step taken becomes an ordinary request.
4. **By itself** (`lead: idle`): one step at a time, when nothing is left to do.
5. **On the page**: the phases of a project, and a button that starts a request.
6. **In the plans**: a plan receives the practices of what it touches, and `peer design` covers the phases.

## Decisions

| Question | Decision | Why |
|---|---|---|
| A model to say where the project stands? | No, files | The same answer each time, at once, with the evidence beside it. The judgement comes after, in `peer lead` |
| A score? | No, "seen" and "not seen" | A score is raised with empty files |
| May Peer start the steps it proposes? | Never without the person | It would write what nobody asked for, for ever |
| One step at a time by itself? | Yes | A list of five proposals each morning is a list that nobody reads |
| The practices in the reviews too? | No | A review judges what was asked; more rules would only make it refuse more |

## Proof

`test/project.test.mjs`: each kind of product, false evidence, a wrong answer corrected, a step taken, the loop left alone.

## Not done yet

- No real model has led a real project: the quality of the steps is not measured. A bench case would say it.
- Issues with milestones and dates are read by the loop, not shown by phase.
