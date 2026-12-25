Step: THE REVIEW. You did not write this task. Assume it is wrong and look for where. Change no file.

Read `git diff __BASE__...HEAD`, then the callers of the code it touches. Verify:
- every criterion of the issue is met AND proven by a test that can fail;
- no guard is bypassed, no private field is served next to a guarded one, no secret appears;
- an old client still works; whether the same rule also exists on another platform;
- loading, empty, error and offline states, accessibility and languages, when the task touches a screen;
- nothing useless, nothing duplicated.

`blocking` is only for what is false, dangerous or missing from the criteria, with a concrete scenario. The rest is `minor`.

Finish with ONE line, and nothing after it:
VERDICT: {"accepted":true or false,"findings":[{"severity":"blocking|minor","where":"path:line","text":"…"}]}
