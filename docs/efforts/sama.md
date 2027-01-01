# The effort "sama"

The most determined way to work. Peer takes the whole of what you ask, cuts it into small pieces, does them in order, then compares the product with your goal, and goes on until it is reached. It never turns around one idea: an idea that failed is left for another one, and every loop is counted.

```bash
peer talk "people must be able to take their data away and close their account" --effort sama
peer config set effort sama                    # for all that this machine does
```

On the page, choose it under **Effort**. In your words, "sama mode" or "effort sama" does the same.

## What happens

1. **Cut.** A session that only reads the repository asks what it must, then writes your goal with its criteria (40 at most), and the pieces that reach it (12 at most, 7 criteria each). Each piece says its kind, which criteria it serves and which pieces it needs.
2. **Sorted, by a program.** Two pieces that say the same thing are joined, and nothing that one of them asks for is lost. They are ordered: what others need first, then by kind (base, fix, feature, test, document, tidy). The session has to write again a piece that is too large, pieces that wait for each other, a criterion that no piece serves, and work already under way, asked for or open as an issue.
3. **Accepted once.** You read the goal and all its pieces, in the order they are done. `go` accepts all of it; an answer has it cut again.
4. **Done one after the other.** Each piece is then a request of its own: its tests, its proofs, its pull request, its specialist. It starts once the pieces it needs are merged. A request that you ask for in one piece goes before those that wait.
5. **Compared with your goal.** When every piece is merged, refused or given up, the reviewer reads the product and says, for each criterion, where it is met or what is missing. A program checks that the files it names exist.
6. **Completed.** What is missing becomes new pieces, 6 at most each time, for the criteria you accepted and no others. After 3 looks, Peer stops and tells you what is reached and what is not. `peer retry r1` gives it 3 more.

A request that one piece can hold is not cut: it is proposed as usual.

```bash
peer talk r1                                   # the pieces, what each waits for, what is still missing
peer drop r1                                   # gives up the pieces that nobody has begun
```

## Several ways, never the same one

For each task, an issue included:

| | The other efforts | `sama` |
|---|---|---|
| Ways to write the code, for one plan | 2 | 3 |
| Plans | 1 | 3 |
| Returns to the plan when its reader refuses it | 2 | 3 |
| The same failure twice, or a try that changes nothing | goes on until the tries are spent | goes to the next way at once |
| What the next way is told | what the last one ran into | every way that was tried, and why each failed |
| [The specialist](../work/specialist.md#effort) | up to 4 returns | 6 returns, one session for each trade, until two readings in a row find nothing |

Your own limits speak over these: "at most 2 reviews" in a request, a line `Loops:`, or [`loops`](../settings/peer-yaml.md#loops).

## What it does not change

- **Your orders and safeguards.** Protected files, sensitive changes, native approval, the CI and [the conditions of a merge](../settings/peer-yaml.md#the-automatic-merge) apply to each piece. A line `Merge:` or `Loops:` that you accepted with the goal goes with every piece.
- **Your no.** A piece whose pull request you close does not come back. Those that need it do not start, and the last look names what is missing because of it.
- **Who merges.** With `merge: draft`, the pieces that need another one wait until you have merged it. With `merge: auto`, the whole goes on by itself.

## Limits

- It takes much longer: one goal can become 24 tasks, each with more tries. The bounds above are ceilings, not forecasts.
- An issue with `Effort: sama` has the several ways and the specialist, but is not cut. `peer talk <issue>` makes it clear, `peer design` cuts an idea into issues.
- Films and music have no effort.
- The loop opens the pieces and looks at the goal: it must run (`peer start`).
- Whether a criterion is reached is a model's opinion, on top of the proofs of each piece. How often it is wrong is not measured.
