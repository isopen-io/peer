# .peer/project.yaml

This file tells Peer how to prepare, check and try one repository. Peer reads it from the base branch, never from a task's branch, and the model cannot change it.

To try a version before committing it, put it in `~/.peer/projects/<name>/project.yaml`: that one wins.

**Patterns** are globs (`src/**/*.{ts,tsx}`) or regular expressions between slashes (`/auth|login/i`). **Commands** run from the root of the repository, or from `cwd`. Their placeholders are replaced by quoted values.

## Prepare

```yaml
prepare:
  run: npm ci --ignore-scripts
  when: ["packages/shared/**"]
```

`run` installs dependencies and builds what the checks need. It is played before a task, before its final judgement, and whenever a file in `when` has changed.

## Zones and checks

```yaml
zones:
  api:
    paths: ["services/api/**"]
    affects: [web]                   # a change here also plays web's checks
    security: true                   # a change here needs a security review before a pull request
    tests: { cwd: services/api, run: "npx jest --runTestsByPath {files}" }
    checks:
      - { name: api types, cwd: services/api, run: npx tsc --noEmit }
      - { name: related suites, cwd: services/api, files: ["services/api/**/*.ts"], run: "npx jest --findRelatedTests {files}" }
      - { name: ratchets, run: node scripts/ratchets.mjs, accept: [0, 3] }
      - { name: whole suite, cwd: services/api, run: npx jest, slow: true }
  ios:
    paths: ["apps/ios/**"]
    checks:
      - { name: iOS suite, run: ./apps/ios/run-tests.sh, host: true }
  models:
    paths: ["services/ml/**"]
    human_only: no local check yet
checks:                              # always played
  - { name: lint, run: npm run lint }
```

- `tests` runs only the test files it receives. It is how Peer proves that a task's tests fail before the code exists. While the code is being written, it also plays, before anything else, the task's tests and those that import a changed file.
- `files` keeps the changed files that match. `{files}` receives them as seen from `cwd`, and `{dot_files}` starts each one with `./`. Without a match, the check is skipped.
- `accept` lists the exit codes that mean success.
- `ends` is a text the check prints when it has played everything. Without it in the output, the check judged nothing: Peer corrects the task if the base reaches it, and otherwise stops the task and says that the base is broken.
- `slow: true` keeps a check for the end, on the merged tree. If it refuses the task there, the code step plays it too from then on. It is also played before you are asked to approve a native suite, and nothing slow is played while something quicker fails.
- `security: true` on a zone asks for a security review whenever a changed file is in its `paths`, whatever the case of its letters: see [the flow](peer-yaml.md#the-security-review). Only the zone's own `paths` count: a shared folder that feeds it through `affects` needs its own mark.
- `host: true` runs outside the sandbox, from a clean copy of the judged commit. Peer asks you first.
- A change that no check covers is refused.

Peer reads the failures of Jest, Vitest, Bun, `node --test`, TypeScript, pytest, Go, Cargo, Swift and Kotlin. A failure it cannot read always blames the task.

## Issues

```yaml
issues:
  priority_label: peer
  require_milestone: true
  required_sections: [[Context], [Done when, Acceptance criteria]]
  waiting_labels: [needs-decision]
selection:                           # with "pick: auto", what the loop leaves to a human
  skip_titles: ["/deploy|migration/i"]
  skip_labels: [security]
  native_titles: ["/\\b(iOS|Android)\\b/"]
  native_labels: [ios, android]
```

## Media

```yaml
assets:
  paths: ["public/media/**"]      # the only places a task may ask files for
  kinds: [image, sound]           # among image, video, music, sound, voice and 3d; all of them but 3d by default
  max_mb: 10                      # for each file
```

Without this section, a task never asks for media. With it, the plan may hold a list: a place, a kind, words, a size or a length. The agent names no program and no model. Peer refuses a list that leaves these paths or touches a protected file, and asks the model again.

You then approve the list (`assets: ask` in [peer.yaml](peer-yaml.md), the default): `peer status` shows each file, its model and its words, with the command that accepts exactly that list. You may correct its file by hand first. Peer frees the memory, makes each file with the model of the [part](peer-yaml.md#use), checks it like the [studio](studio.md#what-is-checked), marks it as AI-generated and commits it before the tests are written. The code may use these files and cannot change them.

- The pull request names each file, its model, licence, seed and words. It never merges by itself: nobody has looked at the files yet.
- A file refused by the checks is made again, 3 times in all, then the task stops.
- A 3D object is made from a picture of the same list, so `kinds` needs `image` too. Peer reads the structure of a `glb`, never its look, and that file does not say that a model made it.
- The extension is the one your model writes: Peer converts nothing.
- A place that `.gitattributes` keeps in Git LFS works when `git lfs install --skip-repo` was run on this computer: Peer checks that the commit holds a pointer, and sends the file before the branch. `max_mb` does not apply there. Any other git filter is refused.
- An issue that only wants a picture has no test that can fail: use `peer make`.

## Limits of the model

- `sensitive`: `[{ reason: billing, match: ["src/billing/**"] }]`. These tasks never merge by themselves.
- `protected`: files that only a human changes.
- `instructions`: a file of rules given to every agent. Keep it short.
- `max_file_lines`, `test_files`, `language`.
- `affected_tests`: how many existing tests, the nearest to the change by their imports, are played before the other checks (40; 0 turns it off). The model is also told their names. Nothing is left out: the other checks still run.

Access, cryptography, payments and migrations are always sensitive. Build files, CI, scripts, lockfiles and tool settings are always protected, whatever the case of their letters. You can add to these lists, not remove from them.

## What agents may use

```yaml
tools:
  shell: [npm test *, npx tsc --noEmit, git diff *]
  web: false
  mcp: [docs]
```

It can only ask for less than [this machine lends](peer-yaml.md#what-the-agents-of-a-project-may-use). `shell` lists the only commands an agent may run, in plain words, with ` *` at the end to allow what follows. `mcp` names servers of `peer.yaml`: one it does not lend is not given, and `peer doctor` says so. Without this section, nothing changes. Peer's own checks are not concerned.

## Hooks

```yaml
claim:
  check: node scripts/is-it-free.mjs {issue} {branch}    # 0 free, 1 taken, anything else is a failure
  started: gh issue edit {issue} --add-label in-progress
regenerate:
  - { name: Xcode project, when: ["ios/**/*.swift"], run: cd ios && xcodegen generate }
host_env: { ANDROID_HOME: "{home}/android-sdk", DEVICE: "{udid}" }
ci: { workflow: ci.yml }             # its success on the pull request lets "merge: auto" merge; on the base branch, it closes the issue
```

Peer already claims an issue by pushing its branch, and skips one that has a live branch or an open pull request. `claim.check` adds your own rule.

The two `claim` commands run outside the sandbox, from the base branch, with your GitHub access.

## Acceptance test

Peer starts the application, signs in, and hands the screen to an agent.

```yaml
acceptance:
  servers:
    staging: { url: "https://api.staging.example.com", health: "https://api.staging.example.com/health" }
    production: { url: "https://api.example.com", read_only: true }
  server: staging
  account:
    username: peer_test
    keychain: example-staging        # the password's name in the Mac's keychain
    register:                        # creates the account the first time
      url: https://api.staging.example.com/register
      body: { username: "{username}", password: "{password}" }
  targets:
    web:
      driver: browser                # Chrome, through your project's Playwright
      when: ["web/src/**"]
      start: cd web && exec npx vite --port {port} --strictPort
      env: { API_URL: "{url}" }
      viewport: [402, 874]
      sign_in:
        - { open: /login, wait: [Email], because: the sign-in page does not open }
        - { tap: Email, type: "{username}" }
        - { tap: Password, password: true, key: Enter, gone: [Password] }
      visual:                        # screens compared with the base branch
        - { name: home, steps: [{ open: /, wait: [Welcome] }] }
        - { name: cart, tolerance: 0.2, steps: [{ open: /cart, wait: [Cart] }] }
```

A step may hold `if`, `open`, `wait`, `tap`, `secure_field`, `type`, `password`, `key`, `xy`, `gone`, `pause` and `done`. They are played in that order. `if` skips the step when none of its texts is on screen, `done` ends the list, `for` is a delay in seconds, and `because` is the message when the step fails. Peer types the password, and no agent receives it. But the page that receives it runs the task's code: use an account of the test server that has no rights and whose password is used nowhere else.

**Looking.** Names and positions say nothing of a cut text or a colour. On every driver, a model that reads pictures is told to take one of each screen the task changed (`shot`), and to open it. Peer takes the picture, keeps a copy with the task, and draws a number under the one it hands over: the model has to give the number back. A model that cannot see, or gives back no number, is recorded: the screen stays "not verified" in the pull request, and the task does not merge by itself. The number shows that the picture was read, not that it was well judged; a script written to read the pixels would find it too.

**Comparing.** `visual` lists screens that Peer reaches by itself, with the same steps as above, after the sign-in. It opens the base branch on this machine and photographs them, then the task, and compares. The reference is therefore always the base branch: nothing is stored in the repository, and a task cannot bring its own. This opens the application twice (and builds it twice, for a simulator or Android), once per task and base commit.

- Start each entry with `open`, or with a `tap` that works from anywhere: they are played one after the other.
- `tolerance` is the share of pixels, in percent, that may differ (0.05). A shade at the edge of a letter does not count. A change of size always counts.
- Beyond it, the model gets both pictures side by side, the difference framed in red, and says whether the request asks for it. If not, the task goes back to its code with the percentage and the region. A model that does not open them, or cannot, decides nothing: the pull request leaves it to you.
- A screen that shows the time, or data that changes, differs each time: give it a tolerance, or leave it out.
- The pictures are in the task's folder, under `visual/`.

The `simulator` driver adds `simulators` (one per server), `build`, `before` and `start`. The `start` command must open a small text server on `{port}` that accepts `tree`, `tap`, `tapc`, `xy`, `press`, `drag`, `type`, `url` and `sleep`, one command per connection (Peer takes the pictures itself), each answer ending with `\n<<END>>\n`. In an iOS app, a UI test can do it.

The `android` driver talks to an emulator or a phone through `adb`, on the Mac, outside the sandbox. `package` and `activity` open the application, or `start` does; `build` and `before` may use `{device}`, `{package}` and `{activity}`. `devices` names one device per server; without it, the first one attached serves. It was tested with a program that imitates `adb`, not yet with a device.

```yaml
    android:
      driver: android
      when: ["android/**"]
      build: cd android && ./gradlew installDebug
      package: com.example.app
      activity: .MainActivity
```

`smoke` opens the base branch's application without the model: `peer smoke staging web`. On a `read_only` server Peer erases the simulator first, never signs in and creates nothing. Agents and tests cannot reach it by its name; a development server started for an acceptance test still could. `signed_in` lists the texts that would betray an open session.

`unsupported` lists the platforms you know this machine cannot test: `[{ platform: Android, when: ["android/**"] }]`. Their screens are reported as not verified.
