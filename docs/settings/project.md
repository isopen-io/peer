# .peer/project.yaml

This file tells Peer how to prepare, check and try one repository. Peer reads it from the base branch, never from a task's branch, and the model cannot change it.

To try a version before committing it, put it in `~/.peer/projects/<name>/project.yaml`: that one wins.

`peer kinds` reads the names of the files of a repository and prints a first version. It knows web applications, Node servers and commands, Python, Rust, Go, C and C++ (CMake, Meson, Make), Linux kernel modules, .NET, Visual C++, Swift packages, Xcode, Android, the JVM and Flutter, several at once. `peer init` writes it for you. It names only what it saw: read it, and complete it.

**Patterns** are globs (`src/**/*.{ts,tsx}`) or regular expressions between slashes (`/auth|login/i`). **Commands** run from the root of the repository, or from `cwd`. Their placeholders are replaced by quoted values.

## Prepare

```yaml
prepare:
  run: npm ci --ignore-scripts
  when: ["packages/shared/**"]
```

`run` installs dependencies and builds what the checks need. It is played before a task, before its final judgement, and whenever a file in `when` has changed.

## Languages

`runtimes: [go@1.24, java@21]` names what this project is built with, each with its version. Peer fetches them once with [mise](https://mise.jdx.dev) (`brew install mise`), into its own folder, and the agents and the checks of the sandbox find them first. Checks that run outside the sandbox use those of your system. Without this line, everything is that of your system.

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

### Where a check is judged

Peer can develop a product for a system it does not run on. Three settings say who judges a check, or a screen of the [acceptance test](#acceptance-test):

```yaml
    checks:
      - { name: core, run: "make test", needs: [make] }
      - { name: windows app, run: "msbuild app.sln", on: [windows], ci: windows }
```

- `on`: the systems that can play it, among `linux`, `macos` and `windows`. Absent, all of them.
- `needs`: the programs it takes.
- `ci`: the name of the CI job that judges it when `on` or `needs` does not hold on this machine.

The first that applies decides:

1. **here**, when `on` and `needs` hold. Nothing changes: a file without these settings works as before.
2. **the CI job** of `ci`. It must belong to the workflow of [`ci.workflow`](#hooks).
3. **another machine** of your fleet, a writer with one of the systems of `on`. Never for `host: true`.
4. **nowhere**: the task stops before anything is published, and says what is missing. `peer doctor` says it beforehand.

What was not judged here is never shown as passed. The pull request lists it under "Not played on this machine", with its judge. Peer then looks at that job, on that very commit, each time the loop passes:

- missing from the run, skipped, cancelled or still running: it is not a pass. The draft says so in `peer status`, and `merge: auto` does not merge;
- red: the task goes back to its code with the end of the job's log, three times at most. If the last run of the base branch is red in that job too, the task is not blamed, and waits for you;
- green: it counts.

`tests` takes `on` and `needs`, not `ci`: a test is proven to fail on this machine, before the code. Where it cannot be played, the pull request says "not replayed", there is no hidden check, and the task does not merge by itself.

### The same checks in the CI

`peer ci` plays the checks of this file on a runner, without a model, a sandbox or GitHub:

```sh
peer ci --job windows     # those named for this job; those without a name or a system go with Linux
peer ci --jobs            # the jobs this file needs, as JSON; with --base origin/main, those a change needs
```

It fails when a check refuses, when one named for this job cannot be played there, and when it played nothing: a job that judged nothing is not green. `peer init` writes a workflow, `peer-ci.yml`, beside the starter: commit it as `.github/workflows/peer-ci.yml`, with `ci: { workflow: peer-ci.yml }`. It installs pnpm, Yarn, Bun, uv, Flutter, Meson and MSBuild where the repository holds their files; add a step for anything else a check needs. It reads no secret, and starts only the jobs a change needs. It names its jobs like your checks do: `linux`, `windows` and `macos` run on GitHub's machines of that system, any other name on Linux. A simulator, a device or a licence needs a job of your own: give it a name, and name it in `ci`.

A command runs in `/bin/sh`, and in `cmd.exe` on Windows. In a check for several systems, use what both understand.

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

Without this section, a task never asks for media. With it, the plan may hold a list: a place, a kind, words, a size or a length, and [the picture to start from](../work/pictures.md#giving-back-a-picture). Each step that makes something may [ask for more](../work/steps.md#what-a-step-may-ask-for) later, with the same approval. The agent names no program and no model. Peer refuses a list that leaves these paths or touches a protected file, and asks the model again.

You then approve the list (`assets: ask` in [peer.yaml](peer-yaml.md), the default): `peer status` shows each file, its model and its words, with the command that accepts exactly that list. You may correct its file by hand first. Peer frees the memory, makes each file with the model of the [part](peer-yaml.md#use), checks it like the [studio](../work/studio.md#what-is-checked), marks it as AI-generated, with the layers of [`use.mark`](../work/studio.md#the-mark) if you chose some, and commits it before the tests are written. The code may use these files and cannot change them.

- The pull request names each file, its model, licence, seed and words. It never merges by itself: nobody has looked at the files yet.
- A file refused by the checks is made again, 3 times in all, then the task stops.
- A 3D object is made from a picture of the same list, so `kinds` needs `image` too. Peer reads the structure of a `glb`, never its look, and that file does not say that a model made it.
- The extension is the one your model writes: Peer converts nothing.
- A place that `.gitattributes` keeps in Git LFS works when `git lfs install --skip-repo` was run on this computer: Peer checks that the commit holds a pointer, and sends the file before the branch. `max_mb` does not apply there. Any other git filter is refused.

### Documents

A task may also ask for a Word document, a presentation, a workbook, a CSV file, a diagram, a design, or [any other file](../work/pictures.md#any-file-not-a-list-of-files) that a script can write. Nothing is generated by a model of images, so there is no list to approve. Any project accepts them, at these places:

```yaml
documents:
  paths: ["docs/**", "design/**"]                    # the default
  kinds: [document, slides, sheet, diagram, design, file]  # all of them by default; [] refuses them
  max_mb: 10
```

The agent writes a Python script for an Office file, and says in its first lines which libraries it needs ([toolbox](peer-yaml.md#toolbox)). Peer runs it in the sandbox while the agent can still correct it, reads the file (no macro, no link to another file, no formula that shows an error when LibreOffice is there to count), and commits it with the script beside it: `offer.docx` and `offer.docx.py`. When the libraries cannot be had, the agent writes a plain text instead, and Peer makes the file from it: `offer.docx.md`. A diagram (`.mmd`, `.puml`) or a design (`.html`, `.svg`) is its own text, checked too: it loads nothing and starts nothing.

The reviews read what the document was made from. A model that sees also gets its first pages as pictures, when LibreOffice is on this computer; [another one looks](../work/pictures.md#seeing) for a model that does not. The pull request never merges by itself: you open the document first.

### When media is all that is asked

"Write the offer", "draw the logo", "record the welcome message", "make a three-second loop of waves": there is no test that can fail and no code to write. The plan then says `MEDIA ONLY`, and the task follows [its own part of the graph](../engine/graph.md#media-alone): plan, files, reviews, merge, pull request.

- The reviews judge the files against each criterion of the issue. A model that sees opens each picture, and the beginning, middle and end of each video. **No model here hears a sound**: the review gets its length, and you listen to it.
- A file that is refused goes back to the plan, with the reason. New words wait for your approval again, with `assets: ask`. The same words give another take. What was not refused is kept.
- The branch may hold nothing else: a change of code, text or settings stops the task before the pull request. An issue that needs both is an ordinary task.
- On the merged tree, your repository-wide `checks` run as usual. Peer also compares each file with the one it made.

## Phases

[`peer project`](../work/hub.md) looks in the base branch for what each phase of a project delivers. Correct what it sees:

```yaml
practices:
  elsewhere: { runbook: "https://wiki.example.org/runbook" }   # it exists, somewhere else
  unneeded: [licence, support]                                  # this project does without
```

## Limits of the model

- `sensitive`: `[{ reason: billing, match: ["src/billing/**"] }]`. These tasks never merge by themselves.
- `protected`: files that only a human changes.
- `instructions`: a file of rules given to every agent. Keep it short.
- `max_file_lines`, `test_files`, `language`.
- `affected_tests`: how many existing tests, the nearest to the change by their imports, are played before the other checks (40; 0 turns it off). The model is also told their names. Nothing is left out: the other checks still run.

Access, cryptography, payments and migrations are always sensitive. So are the project files that a new source has to be named in (CMake, Meson, Automake, Kbuild, Xcode, .NET and Visual C++ projects, Maven, Flutter): a task may change them, and never merges by itself then. Build files, CI, scripts, lockfiles and the settings of what tests, reads or formats the code (Cargo, Clippy, Ruff, Dart analysis, `.editorconfig`, Xcode schemes…) are always protected, whatever the case of their letters. You can add to these lists, not remove from them.

## What agents may use

```yaml
tools:
  shell: [npm test *, npx tsc --noEmit, git diff *]
  web: false
  mcp: [docs]
  cloud: false
```

It can only ask for less than [this machine lends](peer-yaml.md#what-the-agents-of-a-project-may-use). `shell` lists the only commands an agent may run, in plain words, with ` *` at the end to allow what follows. `mcp` names servers of `peer.yaml`: one it does not lend is not given, and `peer doctor` says so. `cloud: false` keeps this repository away from any [model that is elsewhere](clouds.md), whatever the machine allows. Without this section, nothing changes. Peer's own checks are not concerned.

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
    keychain: example-staging        # the password's name in the keychain (on Linux: the keyring, or ~/.peer/secrets)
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

**Looking.** Names and positions say nothing of a cut text or a colour. On every driver, a model that reads pictures is told to take one of each screen the task changed (`shot`), and to open it. Peer takes the picture, keeps a copy with the task, and draws a number under the one it hands over: the model has to give the number back. For a model that cannot see, [`use.vision`](../work/pictures.md#seeing) answers, and the number comes with its answer. A model that nobody helps, or gives back no number, is recorded: the screen stays "not verified" in the pull request, and the task does not merge by itself. The number shows that the picture was read, not that it was well judged; a script written to read the pixels would find it too.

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

### Programs without a page

Three drivers open what is not a web page. They run in the sandbox, with the task's code, and use the same steps as above.

```yaml
acceptance:
  targets:
    cli:
      driver: terminal
      when: ["src/**"]
    menu:
      driver: terminal
      screen: true                   # a program that draws the whole screen, in tmux
      start: ./build/menu
      when: ["src/menu/**"]
    api:
      driver: http
      start: ./build/server --port {port}
      base: /v1
      when: ["server/**"]
    window:
      driver: desktop
      start: ./build/app
      viewport: [1280, 800]
      when: ["app/**"]
```

- `terminal`: the model plays command lines from the root of the repository, and reads the exit code and what was written. It can type, and send keys. With `screen: true` it sees the 120 columns and 40 lines a person would see; this needs `tmux`.
- `http`: `start` must listen on `{port}`. The model asks for paths, sends JSON and headers, and reads the status, the type and the body. Cookies are kept. A redirection is shown, never followed, and no other host can be asked. `base` goes before each path.
- `desktop`: on Linux, a window program on a screen of its own (`Xvfb`, `xdotool` and `xwd`, from your system's packages). Peer can read the names of the windows, not what they hold: the model has to look at the picture. One that cannot see leaves the screen "not verified".

For a terminal and a service, a verdict counts only if the model asked the program something that got an answer. A program that ends before it can be tried is a defect of the task: it goes back to the code with the end of its log.

`servers`, `server` and `account` can be left out when nothing uses them. `peer smoke` then takes only the name of a target.

A target takes `on`, `needs` and `ci` like a check. One that is not opened here is "not verified" in the pull request, whatever its job says, because a job looks at nothing: the task does not merge by itself. No other machine is asked to look.

`smoke` opens the base branch's application without the model: `peer smoke staging web`. On a `read_only` server Peer erases the simulator first, never signs in and creates nothing. Agents and tests cannot reach it by its name, so on Linux it needs one: an address or `localhost` is refused; a development server started for an acceptance test still could. `signed_in` lists the texts that would betray an open session.

`unsupported` lists the platforms you know this machine cannot test: `[{ platform: Android, when: ["android/**"] }]`. Their screens are reported as not verified.
