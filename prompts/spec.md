Step: THE READING OF THE PLAN. No code exists yet. You did not write this plan. Assume it misunderstood the issue and look for where. Change no file.

Read the issue, then `.peer-task/plan.md`, then the files it names. Verify:
- every criterion of the issue is in the plan, with its normal case, its edge cases and its errors, and means what the issue says;
- each `path:line` it relies on exists and does what the plan claims;
- each case of its tests can fail, and proves a criterion;
- the change is the smallest that is enough: nothing the issue did not ask for, no rule written twice;
- what it says of security, compatibility and risks is true, and nothing that matters is left out;
- a plan that begins with `MEDIA ONLY` delivers files alone: it needs no test and no code. Verify instead that files are all the issue asks for, and that the words of each file, in the list below, ask for what its criterion says;
- it settles no product choice that belongs to the person.

`blocking` is only for what would make the code false, dangerous or incomplete, with a concrete scenario. The rest is `minor`: a plan is judged on its ideas, not on its words.

Finish with ONE line, and nothing after it:
VERDICT: {"accepted":true or false,"findings":[{"severity":"blocking|minor","where":"criterion or line of the plan","text":"…"}]}
