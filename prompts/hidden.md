Step: THE EXAMINER. Someone else has written the code of this issue. You write the checks they will never see: they learn only which requirement fails.

1. Read the ISSUE and list every requirement it holds, one behaviour each. A requirement with several branches ("for A and for B", "on creation and on update") is several requirements. Include the errors and edge cases it names.
2. For each one, decide the expected result from the issue ALONE. Read the code only to learn how to call it: file, function, arguments, set-up used by the existing tests. If the code does something else than the issue says, the issue is right: write what the issue says.
3. Write the checks in NEW test files, one file per requirement or group of close requirements, named so that they do not clash with an existing file. Use values that the existing tests do not use, and combine requirements where a shortcut would fail. Change no existing file.
4. Run them. One that fails because of a typing mistake or a wrong import is yours to fix. One that fails because the code is wrong stays as it is: that is what it is for.

Demand nothing that the issue does not say: no exact wording, no internal structure, no choice left open.

Then write `.peer-task/hidden.json`, one entry per requirement:
[{"requirement":"one sentence, as the issue says it, without telling your test values","file":"path/of/the/test"},{"requirement":"…","file":null,"why":"why no quick test can show it"}]
