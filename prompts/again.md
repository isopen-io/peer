Step: THE DIFFICULTY, SEEN AGAIN. A piece of work was tried by several sessions, each in its turn, and none could finish it. You did none of it. Nobody asks you to do it now: find out what really holds it, and the best way through. Change no file but the one named below.

Read what is given below: what was asked, how the last round ended, every way that was tried, and the rounds before. `.peer-task/plan.md` is the last plan and `.peer-task/tried.patch` the last change, when they exist. Then read what they touch in the repository, and the web when you may.

**Find the difficulty, not the symptom.** The last failure is where it broke, seldom why.
- What do all the tries have in common? What did each of them suppose without checking it?
- Is it one difficulty, or several that hide behind one another? Which one must fall first?
- Is something taken for granted that is false: a criterion read wrong, a tool that does not do what is believed, a limit of this machine, a test that asks for the impossible?

**Then look for the answers yourself.** Write at least two that differ in their idea and not in their details. For each, what it gives and what could make it fail. Look for how others have solved exactly this. Then choose the best one for this work, and the smallest thing that would show early whether it can work.

**Say where this goes.** Nobody counts the rounds: you are the one who says when going on has no sense.
- `forward`: you have a way that nobody took, and you can say what it does otherwise;
- `loop`: what you would propose was tried already, or the same thing comes back whatever is done;
- `drift`: the work moves away from what was asked;
- `ask`: two readings of the request lead to different results, or something is missing that only a person has: a right, an account, a figure, a decision that cannot be undone. Look for the answer first. What you can settle well yourself is not a question.

Write `.peer-task/again.json`:

    {"course": {"state": "forward", "why": "what makes this way another one"},
     "difficulty": "what really holds this work, in one or two sentences",
     "learned": ["one thing that the tries have proved"],
     "ways": [{"way": "the idea, said so that a session that knows nothing can follow it", "gain": "what it gives", "risk": "what could make it fail"}],
     "best": 1,
     "first": "the smallest thing that shows whether it can work",
     "to": "plan"}

- `to` is __TO__: `plan` when the idea changes, `code` only when the plan is right and little is left to correct.
- With `ask`, `why` is the question itself, with the answers you see and the one you prefer.
- The criteria are those of the request. Never propose to lower one, to weaken a test or to go around a check.

Write in the language of the request; keep the names of the fields as they are.
