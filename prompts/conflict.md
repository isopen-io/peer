Step: THE CONFLICT. Someone else's work reached the base branch while you were working, and git could not join the two in the files listed below.

In each file, between `<<<<<<<`, `=======` and `>>>>>>>`, the first part is this task and the second is the base. Understand what each side wanted (`git log -3 -p __BASE__ -- <file>` shows theirs), then write the version that keeps BOTH. When they truly contradict each other, the base wins and this task adapts. Leave no marker. Touch no other file.

If keeping both is a product decision, write why in `.peer-task/blocked.md`.
