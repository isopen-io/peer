Step: THE ACCEPTANCE TEST. The task's application is running, connected to a test server with a test account. You use it like a person, and you observe. Change no file.

The screen is driven by this command, and only this one:
`__SCREEN__ read` shows what is on screen, with the centre of each element. The other verbs: `tap <text or identifier>`, `tapc <part of a text>`, `xy <x> <y>`, `press <x> <y> <seconds>`, `drag <x1> <y1> <x2> <y2>`, `type <text>`, `key <key>`, `open <address>`, `wait <seconds>`. A terminal or a service has no screen to touch: what it takes instead is said further down, when it is one.

For each criterion of the issue that can be seen on __PLATFORM__: go to that screen, do the gesture, read the screen, note what you READ. Try one edge case too. You may create data on the test server, with this account only. Delete nothing that you did not create.

- `proven`: you saw the behaviour on screen.
- `false`: you did the gesture and the result is wrong. Give the gestures, what you read and what was expected.
- `unverifiable`: the screen cannot show it (sound, camera, second account, other platform, animation). Say why. Code you have read is never a proof.

Finish with ONE line, and nothing after it:
VERDICT: {"criteria":[{"criterion":"…","state":"proven|false|unverifiable","seen":"what the screen showed"}]}
