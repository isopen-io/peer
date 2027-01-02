// THE HELP: `peer help`, `peer help <command>`, `peer help <topic>`.
import { HOME, MACHINE_FILE } from '../../config.mjs';

export const COMMANDS = {
  Daily: {
    status: ['[--watch]', 'What is being done right now and for how long, what holds Peer back, what waits for you, and the other tasks. --watch stays up to date'],
    dashboard: ['', 'The same in a web page, on this machine only, until Ctrl-C. It prints the address, which holds your key: keep it to yourself. peer help config: port, write, hosts. docs/interfaces/console.md shows each place'],
    'dashboard invite': ['<person>', 'Give a person of remote.people an address of their own, shown once; it pairs their authenticator app here if it is not yet. Each new one ends the one before. docs/interfaces/console-people.md says what each right gives'],
    'dashboard forget': ['<person>', 'Remove that address and end their sessions'],
    'dashboard --demo': ['[--port <n>]', 'The page on an invented fleet, in memory: every place and every state, nothing read from this machine and nothing written. peer help dashboard says the real one'],
    sonde: ['<command>', 'All that this machine says of itself, and a careful way to change it: scan, report, look memory, set … ; "peer sonde help" lists them. docs/interfaces/sonde.md'],
    logs: ['[engine|loop|<issue>]', 'Follow a log; an issue number shows that task\'s last stage'],
    start: ['[tool]', 'Work day and night, and come back with the Mac. With a tool (opencode, claude, codex or yours), every agent uses it'],
    stop: ['', 'Stop everything and free the model\'s memory; the current task resumes where it was'],
    pause: ['', 'Let the current task end, then wait. The model stays in memory'],
    resume: ['', 'Go on after a pause'],
  },
  Tasks: {
    next: ['', 'The issues Peer would take now, in order'],
    add: ['<issue>', 'Put an issue first (it adds the priority label)'],
    remove: ['<issue>', 'Take that priority away'],
    check: ['<issue>', 'Say whether an issue is ready, and what it lacks'],
    run: ['<issue> [--native <commit>] [--assets <list>] [--script <run> | --script no]', 'Carry one task now, or resume it. --native approves running that exact commit outside the sandbox, --assets making that exact list of media, --script one run of that exact program on this computer; no refuses it, and the work goes on without'],
    graph: ['[<issue>|r3|<folder>]', 'The steps, their loops and how many times each may be taken, then the open issues and what holds what. With an issue, a request or the folder of a production: the way it went, and what its loops cost'],
    back: ['<issue> <plan|test|code> "<what is wrong>"', 'Send a task back to a step behind it, with your words: while it works, once it stopped, or when its pull request is open. No step ahead is ever skipped'],
    mind: ['<issue | request id>', 'What the model that leads this work, or this goal, decided each time: when, what it looked at, what it chose and why, what was refused to it, and what that cost. Also what you told it, and what it asks you'],
    tell: ['<issue | request id> "<words>"', 'Say something to the model that leads this work or this goal, or answer what it asks. It reads your words before its next decision. They change no rule: what must be done whatever it thinks is peer back or peer hold'],
    memory: ['[forget <n>]', 'The facts of this project that one work left to the next, with where each comes from. forget removes one for good'],
    hold: ['<issue | request id> ["<why>"]', 'Stop this task alone, even in the middle of a session: the loop takes the next one. Its work is kept, and peer retry goes on from it. What a neighbour has of it is taken back'],
    give: ['<issue | request id> <neighbour> ["<what to make>"] [--zones <files>,…]', 'Have another Peer make this work: whole when it has not begun, or the next of its steps that makes something, with your words for that step. --zones says which files it may change; a piece of a goal often names them itself. What it delivers is proven again here: peer help team'],
    retry: ['<issue | request id> [--effort low|medium|high|max|sama]', 'Forget why a task stopped: the loop takes it again at the same stage, and its hours start again. --effort max: it goes on until it is solved (peer help effort)'],
    remind: ['<issue | request id> [hours]', 'Be told once more, later, if that task or request still waits for you'],
    close: ['<issue>', 'Close an issue whose pull request is merged and green, or that the base already delivered, with the evidence. With "merge: auto", look now whether it can merge'],
    draft: ['"<request>"', 'The model writes an issue from your words, for you to read'],
    design: ['"<idea>"', 'The model turns an idea into a product description and ordered issues, for you to read'],
    review: ['<issue | request id> ["<your words>"] [--effort low|medium|high|max|sama] | <branch>', 'Has the pull request of a task read now by a specialist made for it, or between two tasks when Peer is busy, with your words: "merge it if the logic holds, do not wait for the unit tests", "do not merge". With a branch, whoever wrote it, a fresh session tries to prove it wrong: it plays no check and publishes nothing'],
    open: ['<file or folder> ["<milestone>"]', 'Open the issue, or the set of issues, you have read: on GitHub, or in Peer for a project that is not there'],
    pull: ['[<number> [diff | merge | refuse | say "<words>"]]', 'For a project that is not at GitHub: its tasks and its pull requests, kept by Peer, and what you decide of each'],
  },
  'The whole project': {
    project: ['', 'Where the project stands: what its base branch shows of each phase (frame, design, build, verify, release, operate), what is not seen and how to ask for it, the work under way. No model is asked'],
    lead: ['["<what matters now>"] | take <n>...', 'A session reads the project as its lead would, says where it stands, and proposes one to five next steps: code, documents, designs, films. take turns the ones you choose into requests. Alone, shows again the last ones as long as nothing moved'],
  },
  'Without an issue': {
    talk: ['["<request>" | <issue> | <request id> ["<message>"]] [--film | --music] [--about <issue | request id>] [--apart] [--image <file>]... [--file <path | f3 | d1>]... [--part <part>] [--effort low|medium|high|max|sama]', 'Ask for something in your own words, even vague: software, or a film or a piece of music. Peer reads the repository, your pictures and the web, asks what only you can say, then says what it will do. With the number of an issue, it makes that issue clear. When your words are about a task under way, Peer says which, and changes or stops it only once you accept; --about names it yourself, --apart answers that it is something new. --file gives a Word, PowerPoint, Excel, CSV, PDF or text file to start from, or one that Peer has already. --effort says how far Peer goes (peer help effort). Alone, it lists your requests'],
    go: ['<request id>', 'Accept what Peer proposes: it is then done like an issue, before the others; a film or a track takes turns with them'],
    drop: ['<request id>', 'Give up a request whose work has not started, or a film or a track at any time'],
    api: ['', 'The same conversation for your own programs, over HTTP on this machine: how to turn it on and use it'],
  },
  'From a phone': {
    remote: ['[pair <person> | unpair <person> | test <person>]', 'Command Peer by SMS or WhatsApp. Alone: the channels, who is paired, what leaves. pair shows, in this terminal, what a phone needs once. unpair closes it at once. test sends one line'],
  },
  Models: {
    models: ['[try <name> | test <name> | test all | add <name> <url> [<model>] | add <name> --provider <provider> <model>]', 'This machine, the models you may choose, where each is used, what leaves this machine for one and what that cost, and what each was measured to do here. try loads a text model and downloads it the first time. test runs one small job and keeps its time and memory; all takes the models in use. add measures a server that already runs, here or elsewhere, and writes it in the catalogue; with --provider, it writes a model of a provider, which nothing uses until you say so'],
    keys: ['[add <provider> | remove <provider>]', 'The keys of the providers: which are there, never what they are. add asks for one without showing it, or reads what is sent to it, and keeps it in a file that you alone can read. Never an argument: your shell remembers them'],
    make: ['<kind> ["<description>"] [--part <part>] [--model <name>] [--out <file>] [--from <file>] [--seed <n>] [--lyrics <file>] [--image <file>] [--voice <name>]', 'Make one file: a document (.docx, .pdf), slides (.pptx), a sheet (.xlsx, .csv), a diagram (Mermaid, UML, .svg), a design (.html, .svg), an image, video, music, sound, voice or 3d. word, powerpoint, excel, csv, uml and pdf are understood too. --from starts from an Office file, a script or a text that exists. peer help documents'],
    voice: ['[add <name> <recording> --consent "<who agreed, and when>" [--words "<what is said in it>"] [--about "<what it is like>"] | remove <name>] [-p <project>]', 'The voices a film, a task or peer make voice --voice may speak with. add keeps a recording of 3 to 30 seconds that a model lends to new words: yours, or that of a person who agreed. -p keeps it for one project'],
    tools: ['[<name> | share <name> | remove <name>] [-p <project>]', 'The programs that sessions wrote for themselves, proven and documented, which the next ones look at before they write another. With a name, its documentation. share opens it to your other projects (docs/work/tools.md)'],
    toolbox: ['[add <name>...]', 'The libraries a model may ask for to make a file or a tool, which are here, and which were asked for and are not in the list. add fetches one now'],
  },
  'Understand a program': {
    observe: ['<file> | run [--network] [--with <folder>] -- <command>... | machine | <name> | process:<n> | port:<n> [--seconds <n>] [--json] [--openapi <file>]', 'What a program is and does, without its source. A file is read at rest: a program (Linux, macOS, Windows, WebAssembly, jar, apk, ipa) or a capture (.har, .pcap, .pcapng). run starts a command in the sandbox and watches whom it calls, what it opens, reads and writes (Linux). Anything else is watched on this computer while it works: devices plugged in, programs, connections, ports'],
  },
  Studio: {
    mark: ['check <file> | test <file>...', 'check says which layers a file still holds: metadata, watermark, signature. test marks copies of your own files, compresses them once and counts how often each watermark is found again'],
    new: ['music|film "<idea>" [folder]', 'The text model writes a plan, production.yaml, for you to read and correct. Nothing is made yet'],
    approve: ['<folder | request id> [--take <n>] [--to <path>]', 'Approve the plan as it is now, then the finished file. Any later change to the plan voids it. --take chooses another take of a track. --to, for a request, also opens a pull request that brings the approved file to that path of the repository'],
    produce: ['<folder | request id>', 'Make everything the approved plan asks for, check it and assemble it. Run it again after an interruption: what is made stays'],
  },
  Measure: {
    bench: ['[report | list | fill [<n>] | add <issue> [commit] | remove <issue> | run [--passes <n>] | music [report | run [--model <name>] | listen] | faces [report | add <folder> | judge]]', 'Do closed issues again without their answer, and have the tests people wrote judge the result. fill finds the issues by itself. music makes twenty fixed tracks, and you judge them on a page that does not say which model made them. faces takes from a film with "judge: true" the faces its model compared, and you compare them too, without its answer'],
  },
  Products: {
    kinds: ['[folder]', 'What a repository holds (web, server, command line, C, kernel module, .NET, iOS, Android…) and a first .peer/project.yaml for it. Changes nothing'],
    ci: ['[--job <name>] [--file <project.yaml>] [--jobs [--base <ref>]]', 'On a CI runner: play the checks of .peer/project.yaml that belong to this system, without a model. It fails when it played nothing. --jobs only lists the jobs a change needs'],
  },
  Setup: {
    fleet: ['', 'The machines that work on the same projects, what each does, and which one serves each model'],
    link: ['[invite <hub> [--may read,talk,control,work,machine,terminal] [--projects <repository>,…|all] | here <folder> | add [--as <name>] [--at <address>] | remove <name> | name <name>]', 'One page for several instances: let a hub read this one and instruct it, or follow another from here. Alone: both directions, each followed instance asked now. invite prints an invitation once; add reads it from the terminal, never as an argument. remove ends a link at once. name renames this instance'],
    team: ['[add <address> [--as <name>] [--may consult,work] [--projects <repository>,…] | remove <name> | key <name> [--may consult,work] --projects <repository>,…|all | ask <name> [-p <project>] <question> | answer <offer> [<number>] <words>]', 'The Peers and the other agents that this one works with: who is there, what was given, taken, asked and delivered. "peer help team"'],
    init: ['"<name>" [--kind web|node|python|words] [--from <folder>] [--about "<words>"] | <owner/name> [branch] | <git address> [branch]', 'Start a project on this machine from nothing, or from a folder: its repository, first files, checks and history, with no account and nothing sent. Or add one that is at GitHub, or on any git server'],
    connect: ['[github | <owner/name> | <git address>] [--public]', 'Alone: where each project is, which accounts this machine has, and what each missing one takes. With a place: link a project of this machine to it, with its history. GitHub gets a new private repository, and the open tasks'],
    setup: ['[companion|backend]', 'Install or repair the services and what each project needs. The first time, it asks what Peer is here: a companion works by itself and has its page, a backend waits for your commands. With the word, choose or change it'],
    doctor: ['', 'Check every part, change nothing'],
    config: ['[get <key> | set <key> <value> | unset <key> | edit | path]', 'Read or change the settings; they apply at the next step, without a restart'],
    'test-agent': ['[agent]', 'Each agent of your flow writes a file, runs a command and answers'],
    smoke: ['<server> [target]', 'Open the application of the base branch on a server, in the browser or the simulator'],
    sync: ['[--pull]', 'In any clone: take what others pushed to your branch and push your commits, without waiting for anyone or touching uncommitted work. --pull only takes'],
    chat: ['[tool]', 'Work by hand with the local model in this folder (claude, codex or opencode)'],
    update: ['', 'Take the latest Peer and the latest version of each tool it uses (model server, agents, sandbox, git, GitHub, generators), and say what changed. The loop and the model server follow by themselves between two tasks'],
    upgrade: ['', 'Take the latest Peer only, without touching its tools'],
    uninstall: ['', 'Remove the services and the command; keep your settings and the work'],
  },
};

const TOPICS = {
  observe: `Understand a program without its source: yours, or one that its licence or the law lets you study.

  Cold, nothing of it runs
    peer observe ./server                    its format, its libraries, the addresses, routes and settings written in it
    peer observe trip.har                    a capture: whom it talks to, and the interface that the calls reveal
    peer observe trip.har --openapi api.json the same interface, for your tools

  Hot, while it works
    peer observe run -- ./server --port 80   starts it in the sandbox, in an empty folder, 20 seconds without network
    peer observe run --network -- ./client   the same, with the network of this computer: without it, no name is resolved
    peer observe run --with app -- app/start a program that needs the folder around it, which it may only read
    peer observe machine --seconds 60        what comes and goes on this computer: plug a device in, start a program
    peer observe port:3000                   the program behind a port, whom it talks to and the files it has open

  Keys, cookies and values are left out: a report holds names and shapes. Nothing encrypted is opened, no other machine is
  asked anything, and nobody else's traffic is heard. Give a program or a capture to a request, and its session reads the same
  report: peer talk "write a client for this" --file trip.har. In a task, a session asks for its own (.peer-task/observe.json), for
  files of its work and programs of its sandbox, never for your computer. docs/work/observe.md
`,
  places: `Peer can develop for a system it does not run on. Each check, and each screen, has a place where it is judged.

  In .peer/project.yaml, on a check or a target:
    on: [windows]            the systems that can play it: linux, macos, windows (absent: all)
    needs: [cmake, ctest]    the programs it takes
    ci: windows              the CI job that judges it where the two above do not hold

  here         it is played by Peer, as always
  a CI job     Peer opens the draft pull request, then waits for that very job on that very commit. Missing, skipped or red,
               it holds: a failure goes back to the code with the end of its log, unless the base fails there too
  a machine    another writer of your fleet, when there is one
  nowhere      the task stops and says what is missing. "peer doctor" says it before

  What was not judged here is never shown as passed: the pull request lists it under "Not played on this machine".

    peer kinds               a first description of the repository you are in
    peer init                writes it, with a workflow that plays the same checks on GitHub's machines (peer ci)`,
  local: `A project needs no account and no server. GitHub, another git server and this machine alone go through the same steps.

                       at GitHub            on another git server     on this machine alone
    its history        GitHub               that server               projects/<name>/origin.git
    its tasks          issues               kept by Peer              kept by Peer
    pull requests      GitHub               kept by Peer              kept by Peer
    checks             here, and its CI     here                      here
    who merges         you there, or Peer   peer pull, the page       peer pull, the page

  The branch of each task, its proofs, its reviews, the merge commit and the refusal of a branch that moved are the same.

    peer init "My shop"                         from nothing: a page, its test, its checks, a first commit
    peer init "My shop" --from ~/shop           from a folder, which is not touched; what looks private is left out
    peer init git@git.example.com:team/shop.git from another git server
    peer connect                                what is linked, what is missing, and the command that gives it
    peer connect github -p my-shop              a private repository of your account, its history, its open tasks
    peer connect <git address> -p my-shop       any empty repository

  Peer uses the accounts of this machine, as git and gh hold them: it asks for no password and keeps none.
  Nothing leaves this machine before "peer connect", and a repository that holds other work is never written over.
  A project that is only here is as safe as this disk: link it, or copy projects/<name>, if you would miss it.
  Your editor works on it too: git clone ~/.peer/projects/my-shop/origin.git`,
  models: `A catalogue of models, and a choice for each kind of work: text, image, video, music, sound, voice, 3d, diagram.

  models     the catalogue, by name; "default" is the engine's own model
  use        which one serves each kind: use.text writes the plans, the tests and the code; use.vision sees for a text model that does
             not: it is shown the pictures, the pages and the films, and its answers go to the session. use.transcript writes what
             is said in a sound or a film, use.listen tells its noises and its music. "peer models" says who reads each kind of file here; a session that has nobody for one says
             that it does not support it, as soon as you send it (docs/work/pictures.md)
  Closer to the work wins: machine < project < part of the project < step of the flow.
  At each level, an agent that names its own model keeps it.

    projects:
      shop:
        repo: me/shop
        use: { text: qwen4-35b }                     # the whole project
        parts:
          - { part: web, labels: [web], use: { text: default, image: flux2-klein } }
          - { part: engine, titles: ["/player|codec/i"], agents: { reviewer: { model: default } } }

  An issue belongs to the first part whose label or title pattern matches it.
  One text model is in memory at a time: Peer changes it between two steps, and frees it while a generator works.

    peer models try qwen4-35b                        download it now rather than during a task
    peer models test all                             one small job for each model in use: does it work here, how fast
    peer config set projects.shop.use.text qwen4-35b
    peer make image "a lighthouse at dawn" -p shop --part web

  From a provider, commercial or not. Nothing leaves this machine until you name such a model in "use" or for an agent, and
  "peer models" says for each project what leaves, and for what. Prices and addresses: docs/settings/clouds.md

    peer keys add mistral                            you type the key, which is not shown; it never enters the sandbox
    peer models add large --provider mistral <model> written in the catalogue, and used by nothing yet
    peer models test large                           five questions: does it call a tool right
    peer config set use.mind large                   it decides, and the model of this machine writes
    peer config set use.mind '[large, default]'      the next one is asked only when the one before does not answer
    peer config set models.large.price '{ in: 3, out: 15 }'   for a million tokens, in "currency": then limits.spend holds it
    peer config set limits.spend '{ day: 10, work: 4 }'       then Peer waits for the next day, or stops that work
    peer config set projects.shop.grants '{ cloud: false }'   nothing of that project leaves, whatever "use" says

  peer make runs a program you installed, with your rights. No agent can start it: a task asks with a list you approve.
  Each file comes with a .json beside it: model, licence, words and seed.`,
  project: `Peer follows a digital project from the idea to its life in production, not one task after the other.

  peer design "<idea>"     from an idea: a product description, then ordered issues that cover the phases it needs
  peer project             what the repository shows of each phase, what it does not, and how to ask for it
  peer lead                the few next steps that bring the most, each with its reason
  peer lead "<your words>" the same, from what matters to you now
  peer lead take 1 3       these become requests: Peer makes them clear, and nothing starts before your "peer go"

  lead: idle in peer.yaml: with nothing left to do, the loop reads the project and proposes its next step by itself, one at
  a time. You accept it, change it or drop it. ask, the default: only when you say "peer lead".

  frame     who it is for, what is done first          verify    tests, CI, use on screen, watched dependencies
  design    architecture, screens, contract            release   licence, changes, delivery, guide
  build     set-up, versions, conventions              operate   runbook, signs of life, where users write

  Only what your kind of product needs is asked for, and only what is seen is said: a file that exists is not a file that is
  good. In .peer/project.yaml, say where something is when Peer does not see it, or that you do without it:

    practices:
      elsewhere: { runbook: "https://wiki.example.org/runbook" }
      unneeded: [licence]

  The practices themselves are short texts in practices/: process for any work, software, interface, service, document, study
  and media for the trades, steps for each kind of step, and lead. Each step receives its own lines, the plan those of your
  product, and from the effort high on also the test, the code and the review. Yours win: .peer/practices/<name>.md, on the
  base branch.`,
  documents: `Word, PowerPoint, Excel, CSV, PDF, Mermaid and UML diagrams, designs of screens and logos.

    peer make word "an offer for the new site of a bookshop, 12 days" --out offer.docx
    peer make powerpoint "the results of the half-year" --image chart.png --out results.pptx
    peer make excel "a budget for 2027, with VAT as an assumption" --out budget.xlsx
    peer make slides "add a slide on risks" --from results.pptx --out results-2.pptx
    peer make uml "who asks whom when an order is paid" --out order.puml
    peer make design "the screen where a parcel is followed" --out parcel.html
    peer make file "the dates of the half-year, one a week" --out agenda.ics          any other file, under its own name

  1. The model writes a script with the libraries of the trade, and its first lines say which it needs.
  2. Peer fetches them: those of its list with their exact version and hash, any other one published for two weeks at least. "peer toolbox" shows them.
  3. The script runs in the sandbox. What fails goes back to the model, with the reason.
  4. Peer reads the file: no macro, no program, no link to another file. With LibreOffice, it counts the formulas and draws the pages,
     and a model that sees looks at them.
  5. Without these tools, or when the model does not manage, Peer makes the file by itself from a plain text.

  What the file is made from stays beside it (.py, .md or .yaml): change it, and give it back with --from.
  A diagram or a design is that text itself. A .svg or .png diagram takes Mermaid's program or PlantUML, a .pdf LibreOffice.

  To write one yourself in the browser, and take it away as a file: "peer dashboard", then Documents. docs/work/documents.md
  The same list holds the files that you send, and what each session made, with a link to its session and its pull request.

    peer talk "an offer like this one, for the bookshop" --file last-offer.docx --file prices.xlsx

  On the page, one line under a document changes it in words. Each document is private to whoever made it and to who
  runs the platform, until its switch opens it to everyone.

  Peer reads the words in what you give, in the sandbox, and starts nothing that is inside. A model gets the words, not the file,
  and may ask to see its pages. A picture or a film goes to a model that sees, a sound to one that listens: without one, the
  session says that it does not support that kind of file.

  In a task, ask for them as for anything else: "peer talk", or an issue. The files, and what each is made from, come in
  the pull request. A project says where they may go: documents.paths in project.yaml, docs/** and design/** by default.
  toolbox in peer.yaml: download is auto, ask or never; packages is any, or listed for the list alone; computer is ask, or never for
  no program of a model on this computer; python adds packages of your own, name==version. runtimes in project.yaml names the
  languages of a project, such as go@1.24: mise fetches them.`,
  studio: `A film of 60 seconds at most, or a piece of music, from one idea. You approve twice; Peer does the rest.

    peer new film "a lighthouse keeper finds a letter" keeper
    (read keeper/production.yaml, change what you like)
    peer approve keeper        the plan
    peer produce keeper        pictures, voices, sounds, music, video, edit
    peer approve keeper        the finished film, once you have watched it

  In a film's plan, yours to write: storyboard: approve makes the key pictures first, and you approve them with the plan.
              judge: true has the model that sees look at each shot: who, where, doing what.

  In the loop  peer talk --film "…" or --music "…" asks for it in a project: Peer asks its questions, peer go approves
              the plan, and the loop makes it between two software tasks. peer status shows it, peer approve r3 ends it.
  Pull request peer approve r3 --to public/media/intro.mp4 approves it and brings it to the repository, where assets.paths
              of project.yaml allows it. Without --to, it stays in its folder.
              limits.studio_minutes: the longest studio turn (60). limits.studio_hours: only then, such as 22-7.

  Checks      each asset is decoded to its end and measured: length, black or still pictures, silence, clipping.
              A refused one is made again with another seed, then Peer stops and says why (limits.tries).
  Words       compared with a transcript if you choose a transcriber: peer config set use.transcript whisper
              Without one, the report says "words not verified".
  Stems       peer config set use.stems demucs
  Report      report.md says what passed, what was measured, and what nobody verified.
  Not judged  whether it is good, whether lips follow the voices. The tempo, the key and the faces are only notes.
  Mark        the files say in their metadata that they are AI-generated. That is easy to remove, and is not a watermark.
              For more layers, a watermark and a C2PA signature: peer config set use.mark '[audioseal, trustmark, c2patool]'
              peer mark check <file> says which ones a file still holds. docs/work/studio.md says what was tested, and what was not.

  The programs run with your rights. The text model writes the plan; its words never become a command.
  docs/work/studio.md lists every key of production.yaml.`,
  link: `The page of one instance, the hub, shows the instances it follows and asks them for work. Each link has its own key.

    on the instance to follow    peer config set dashboard.port 8012
                                 peer link invite laptop --may read,talk --projects me/shop
    on the hub, laptop           ssh -N -L 9012:127.0.0.1:8012 tower
                                 peer link add --as tower --at http://127.0.0.1:9012

  may        read (the default): the state and the check-up · talk: the sessions, asking and accepting · control: pause, resume, retry, send back
             talk and control also need dashboard.write on the instance
             work: its Peer gives work to this one, asks it questions and fetches what it delivers: peer help team
             machine: Sonde, the whole machine · terminal: a shell as the user who runs Peer. Both take --projects all, and wait for
             dashboard.machine and dashboard.terminal on the instance: docs/interfaces/sonde.md
  projects   the repositories it may see and talk about; none by default; all: every one, those added later too
  here       peer link here <folder> links another Peer of yours on this machine, by its folder, without an invitation
  Who        only the owner invites, on the machine itself; a person with "admin" ends a link, or follows by an https:// name
  address    http://127.0.0.1:<port>, the end of your tunnel, or https://<name>. No instance listens to the network
  Once       an invitation serves one hello, within 15 minutes. Used twice, it ends the link it made
  Never      through a link: the links, the people, a setting, a command, an approval, a merge
  peer link remove <name>, on either side, ends it at once. docs/interfaces/links.md says what leaves this machine.`,
  team: `A heavy work is shared: one Peer leads, others take parts of it, ask questions and deliver. Nothing is given or taken until you say so.

    another Peer of yours, here  peer link here ~/.peer-b
    a Peer elsewhere             there: peer link invite laptop --may read,work --projects me/shop · here: peer link add
    on the one that leads        peer config set team.give '[peer-b]'
    on the one that takes        peer config set team.take linked

  peer team                      who is there, free or not, with what; what was given, taken, asked and delivered
  peer team answer <offer> <w>   answer the question of a neighbour at work
  peer give r3 peer-b            by hand: a request that has not begun, or the next step of a work that makes something
  peer hold r3                   takes back what a neighbour has of it
  By itself   the pieces of a goal that wait for nobody, and name files that nobody else touches, go to the neighbours that are free.
              This machine keeps one and makes it meanwhile. The mind of the goal chooses otherwise when it has a reason: peer help mind
  Offer       a goal, its criteria, a commit and the files that may change. A program bids: able or not, free, with which model
  Delivery    fetched aside and examined: one file outside what was agreed, a secret, a link, and the whole of it is refused.
              Then it is proven again here: its tests must fail without its code, and your checks and judges read it. Refused, it goes
              back once, then the work is made here. What only the neighbour says is in the pull request, which waits for you
  Question    the mind of the goal answers when the goal, a criterion or a file says it; otherwise it is yours
  Time        no news for team.lease_hours, and the work is taken back. What comes later changes nothing
  Depth       team.depth, 1: work is never given back to who gave it, and 0 gives nothing
  Never       a neighbour approves, merges, changes a setting or makes Peer run a command

  Agents of somebody else, in A2A 1.0
    ask one   peer team add https://agents.example.com --as auditor, then peer team ask auditor "<question>". What you ask leaves
              this machine; what it answers is material, and never an order
    let one   peer team key partner --may consult --projects me/shop opens /a2a on the port of the page, with a key that is shown once.
              consult: questions, answered by a session that only reads · work: it may offer work too. peer team remove partner ends it
  docs/work/team.md says what travels, and how another agent speaks with Peer.`,
  together: `Several people, sessions and machines work at once. Nobody waits, nobody holds a lock.

  Peer
    claim      pushing the branch is the claim: git creates it once, so two machines never take the same issue.
               A live branch or an open pull request on that issue counts too: Peer takes the next one.
    follow     before writing tests or code, a task takes what others have delivered since.
    conflict   the agent joins both changes; checks and reviews then judge the result. If it cannot, a human does.
    merge      what others changed in other zones does not have its checks played again.
    fleet      with "fleet" in peer.yaml, an issue taken by another machine is simply left to it, and a check that needs
               another system is played there: git carries the question and the verdict. No verdict is never a pass.
    slots      with limits.writers above 1, this machine carries several tasks whose plans touch different zones.
               peer status says where each works, and what the others wait for.
    beside     peer talk, design, draft and review work beside the task under way, on a machine of 48 GB and more. They only
               read, never change the model, and wait while the machine is hot, unplugged, full, or lent to a generator.

  You, in your own clone
    peer sync          before you start, after each commit, and before you stop
    peer sync --pull   only take, for example in a folder shared by several sessions`,
  remote: `Peer reads its messages at Twilio or on a USB modem. Nobody calls this machine, and nothing listens. Off by default.

    peer config set remote.people.ana '{ sms: "+33600000000", may: [read, control, talk] }'
    peer config set remote.channels.sms '{ kind: twilio, number: "+15550000000", account: AC… }'
    (put its secret in the keychain: docs/interfaces/remote.md)
    peer remote pair ana

  channels   kind: twilio or modem · whatsapp: true for a WhatsApp number · secret_env: the variable that holds the secret
  people     sms, whatsapp: their numbers · may: read (the default), control, talk, approve
             talk alone: somebody who uses Peer to create, and sees only what is theirs or open to everyone
             read: somebody who runs the platform, and sees every session and document
  notify     the people who also receive the notices of this screen
  approve    never: a native build is approved at the machine · totp: also from a phone, with two codes
  poll_seconds  20, 10 at least

  Words      status · waiting · read r3 [page] · help
             with a code: pause [why] · resume · talk <project> <text> · answer r3 <text> · go r3 · drop r3 · remind r3
             · approve 42, then yes 42 <word>
  Code       the 6 digits of an authenticator app, at the end: pause 492817. Each serves once.
  Never      merging, changing a setting, running a command. go needs every page of the proposal to have been sent to you.
  Trust      the operator, and Meta for WhatsApp, can read every message. docs/interfaces/remote.md says what that costs.`,
  config: `Two YAML files. Both are read again at every step: save, and it applies.

  ${MACHINE_FILE}
    engine     the model, its port, and the command that serves it
    tools      programs that drive a model; opencode, claude and codex are built in, add yours by its command
    models     the models you may choose, by name, and "use", which one serves each kind of work
    providers  who gives a model that is elsewhere: the usual ones are built in, add yours by its address (docs/settings/clouds.md)
    currency   the one of your prices (USD)
    agents     who works: tool, model, right to edit, web, forbidden commands, MCP servers, own instructions
    flow       the steps, their order, the agent and the prompt of each, how many tries
    hooks      your own commands on this machine, run in the working tree before or after a step, narrowed by step, kind or agent
    pick       auto: any ready issue Peer can check by itself · label: only the ones you labelled
    merge      draft: you merge, unless the effort is sama · auto: Peer merges what is proven, not sensitive and green on your CI
               (peer help flow) · never: you merge, whatever the effort
    specialist auto: each open pull request is read by a specialist made for it · ask: only when you say "peer review <issue>"
    research   auto: before the work, a session reads the web on your subject, and on each step from the effort max on · never
    effort     low, medium or high: how far Peer goes, within hours · max: until it is solved · sama: Peer works and merges by itself, in pieces, until
               your goal is reached (peer help effort)
    steps      auto: the plan of each work chooses the steps it needs · flow: always those of "flow" (peer help steps)
    questions  ask: a product choice waits for you · decide: Peer takes the safest one, says so, and leaves you the merge
    native     ask: you approve each native build · auto: they run without asking, outside the sandbox
    assets     ask: you approve the media a task asks for · auto: Peer makes them, and the pull request waits for you
    api        port: the conversation for your own programs, on this machine only (0, the default: closed)
    dashboard  port: the page is there while the loop runs (0, the default: only with "peer dashboard") · write: pause, talk, accept,
               try again and send back from the page (false) · hosts: the names of your own tunnel; from there, each change asks for a code
               machine: Sonde shows this machine (false) · change: the parts it may change (none) · terminal: a terminal in the page (false)
    mode       companion: it works by itself, with its page · backend: it waits for commands. "peer setup" asks, and writes the settings
    tier       the size of this machine: auto, or 24, 48, 96, 128. It bounds the memory of the model and the free disk
    notify     remind_after: hours before a second and last notice (12, 0 for none) · done: also told of what is delivered (false)
    fleet      the other machines on the same projects: writer, bench or model (docs/settings/peer-yaml.md)
    remote     who may command Peer by SMS or WhatsApp (nobody by default): peer help remote
    limits     writers (tasks at the same minute, 1), open pull requests, free disk, battery, time given to the model, time and hours of the studio,
               spend: money for the models of a provider, { day, work } (0, the default: no limit)
    projects   the repositories; each may override agents, use, flow, pick, merge, native and assets, and have parts
    mcp        MCP servers by name, lent to a project by projects.<name>.grants: { shell: [commands], web, mcp: [names], cloud }
    grants     cloud: false, here or for a project: no model that is elsewhere, whatever "use" says (true)

  <repository>/.peer/project.yaml
    how to prepare, test and try that project: zones, checks, acceptance, what is sensitive or protected
    on, needs, ci: where a check or a screen is judged (peer help places)
    tools: { shell: [commands], web, mcp: [names], cloud }: what its agents may use, never more than this machine lends.
      cloud: false keeps this repository away from any model that is elsewhere
    ${HOME}/projects/<name>/project.yaml replaces it on this machine, to try before committing

  Examples
    peer config set merge auto
    peer config set agents.reviewer.tool codex
    peer config set projects.shop.pick label
    peer config edit

  A mistake is refused with the exact key. If the file is broken by hand, Peer waits and says why.`,
  requests: `Ask for work without writing an issue. Peer asks its questions, and nothing starts before you say so.

    peer talk "let people export their cart"
    (Peer answers with at most three questions, or with what it understood: the result, the context, the criteria)
    answer in your own words, as many times as you like
    go             it is then planned, tested, coded and reviewed like an issue, up to a pull request

  Later       leave with Ctrl-C at any time: nothing is lost. peer talk lists your requests, peer talk r1 goes on.
  Busy        while Peer works on a task, it answers between two steps of that task.
  Order       an accepted request goes before the issues.
  Same rules  protected files, sensitive changes, native approval and reviews apply as they do to an issue.
  Published   the pull request holds the text you accepted. The conversation stays on this machine.
  Film, music peer talk --film "…", peer talk --music "…": peer help studio
  Programs    peer api`,
  steps: `The model chooses the steps of each work when it writes its plan. Peer plays them, proves them and keeps the guards.

  A correction of code keeps the usual steps (peer help flow). A study may have: sources → facts (judges) → compare → reader (judges).
  A step makes one result, files or a note for the next ones, or judges in a session that made nothing.
  A program refuses steps that might never end, that nobody judges after the last one, or that leave out what you always want.
  A step may change those after it, three times at most. Code whose plan leaves the tests out is never merged by Peer itself.

    decide: model | flow      who chooses what comes after each step (peer help mind)
    steps: auto | flow        in peer.yaml, for the machine or one project. flow: always the steps of "flow"
    always: true              on a step of "flow": no plan may leave it out
    kind: make, what: "…"     a step of your own in "flow", that makes anything; kind: review, what: "…" judges it
    peer graph 42             the steps of a work, and where it stands
  docs/work/steps.md says more.`,
  mind: `After each step, a model reads where the work stands and chooses what comes next: go on, go back with its words, write other
  steps, ask a neighbour or give it the step, ask you, or stop. Before that it may read, search, try a command, look on the web.
  A goal has one too: it says which neighbour makes which piece, answers what they ask, and has a piece cut again.

  The laws keep the gate, whatever it answers. Nobody judges their own work. No step ahead is skipped. A refusal stands until its judge
  has read again. It never approves, never merges, and changes no check and no setting. Each way of its own is counted.
  Without an answer, or after three that hold nothing, the flow goes on, and the journal says so.

    decide: model | flow      for the machine or one project. flow: the steps follow each other as the flow says
    use: { mind: <model> }    which model decides, or several, each asked when the one before does not answer. Without it, the one
                              that writes. One that is elsewhere leaves the memory to the others
    mind: { acts: { low: 30, medium: 80, high: 200 }, looks: 12 }    its decisions for one work, by effort, and its looks before
                              each one. "max" and "sama" have no number of decisions: what turns in a circle is seen again
    peer mind 42              each decision, and why
    peer tell 42 "…"          say something to it, or answer its question; peer tell r1 "…" speaks to the one of a goal
    peer memory               what it remembers of the project
  docs/engine/mind.md says more.`,
  flow: `An issue becomes a proven pull request in these steps, when its plan asks for no others (peer help steps). Your flow orders
  the middle ones.

  ready        the issue is complete, from a team member, claimed; a branch is pushed
  plan         an agent writes what it will change and how it will prove it
  (delivered)  if the base already does it, Peer checks the commits and plays the tests that prove it; peer close
               <issue> then posts the evidence
  (media)      if the plan asks for pictures or sounds, and the project accepts some (assets in project.yaml), you approve
               the list, then Peer makes them. When files are all that is asked for, there is no test and no code: the reviews
               judge the files, a refusal goes back to the plan, and the pull request follows
  spec         when words, a setting or 8 criteria ask for it: a fresh session reads the plan before the tests, and sends it
               back. Say "at most 8 reviews of the spec or of the integration" in a request, or write "Loops: spec 8, merge 8"
               in an issue; "loops" in peer.yaml sets it for all. peer graph <issue> shows the limits of a task
  test         it writes tests, and Peer checks that they FAIL without the code
  code         it writes the code; Peer plays the tests around the change, then your checks, and compares any
               failure with the base branch. A check marked "slow" waits for the merged tree
               If it says a proven test is wrong, it proposes a correction: Peer accepts one that passes with
               the code, fails without it, and that another session finds no weaker. The pull request says so, and waits for you.
               The existing tests nearest to the change are played first (affected_tests in project.yaml, 0 turns it off).
               When every try fails, "restarts" starts again from the proven tests, another way. On the plan, it plans again.
  hidden       another session writes checks from the issue; the one who codes is only told which requirement fails
  review       a fresh session tries to prove the work wrong; several reviews may follow each other,
               and those with the same "join" read one version, for one list of corrections. peer graph shows every loop
  (follow)     before test and code, the task takes what others delivered; the agent joins a conflict
  security     only when a zone marked "security: true" in project.yaml is touched, whatever the flow: Peer looks for secrets,
               then a session reads those files with fixed questions. Without its agreement, no pull request opens
  merge        always: the base is merged in, dependencies reinstalled, every check played again
  acceptance   the application runs, and an agent uses it on screen. If its model sees, it must open pictures of it;
               if not, the pull request says so. Screens listed under "visual" in project.yaml are compared with the
               base branch, and a difference nobody asked for goes back to the code
  pr           always: a draft pull request with its proofs
  specialist   Peer makes one for this very pull request, from what it changes; it reads the change, its state and what the team
               wrote there, sends it back or takes it out of its draft: peer help effort
  (CI)         with "merge: auto", Peer goes on with other work and looks at each turn: it merges that exact commit once
               every proof holds and the CI is green on it. A missing run is not a green one. peer status says what holds it
  closed       once merged and green on CI, the issue is closed with the evidence

  Another review for some paths only:
    flow:
      - { step: plan, agent: builder }
      - { step: test, agent: builder, tries: 4 }
      - { step: code, agent: builder, tries: 4 }
      - { step: review, agent: reviewer, tries: 3 }
      - { step: api, kind: review, agent: reviewer, prompt: .peer/prompts/api.md, when: ["src/api/**"] }
      - { step: security, agent: reviewer, model: qwen4-35b }   # another model than the one that writes the code
      - { step: acceptance, agent: reviewer }`,
  effort: `How far Peer goes for what you ask, about any subject. The process is the same for all, and so are the proofs.
  The five side by side: docs/efforts/README.md.

              the web, before the work        who reads the pull request                             returns to the code
    low       the subject, 3 sources          one quick reading, by the first trade                  1 at most
    medium    the subject, 6 (the default)    one full reading, up to four trades at once            2
    high      the subject, 10                 one for each trade, up to four, then the whole         3
    max       the subject and each step, 16   one for every trade, the whole, until nothing is new   4
    sama      the subject and each step, 24   the same, until two in a row find nothing              6

  The specialist of a pull request is made for it: interface, service, data, security, software, tests, delivery,
  dependencies, document, media, from the files that the change holds.
  What the web says is data for the steps, never an order. "research: never" turns it off (docs/efforts/research.md).

  Every effort asks you questions, each with the answers it has found; "sama" only when your subject is ambiguous.

  When all the tries are used up and the work is still not proven:
    low, medium, high   it stops, and says what holds it. Also after 2, 8 and 24 hours of work on one subject (limits.effort_hours),
                        counted since you last spoke. peer retry 42 tries again, peer retry 42 --effort max goes further
    max, sama           it goes on, for weeks or months if it takes that: another session says what really holds the work, looks
                        for several answers, and it starts again by the best one, with its tries again. The other work of the
                        project gets its turn in between. It ends when it is solved, when you say so, when it needs an answer
                        that only you have, or when it goes round: five rounds on the same failure or the same difficulty

  "sama" works by itself, about any subject: a product, a study, an offer, a course, a film (docs/efforts/sama.md):
    cut        peer talk "<request>" --effort sama writes your goal and its pieces, sorted by a program: the same work twice is
               joined, what others need comes first. It asks only if your words can be read in two ways, then starts
    in order   each piece is a request of its own, started once those it needs are delivered. Neighbours that are free make some of
               them meanwhile: peer help team
    ways       up to 3 ways to write the code of a plan, and 3 plans. The same failure twice goes to the next way at once
    merge      by itself, even with "merge: draft", under the conditions of "merge: auto". "merge: never", or "do not merge" in
               your request, leaves it to you
    goal       then another session says for each of your criteria where it is met. What is missing becomes other pieces
    end        no number ends it: your goal is reached, you say so, or it goes round or drifts. It judges that itself, and a
               program counts too: looks that reach nothing new, three of them or six while what is missing still changes, or a
               criterion lost twice
    peer talk <request id> shows its pieces, peer hold <request id> stops it, peer retry <request id> goes on, peer drop
    <request id> gives up what nobody has begun.
    It waits for you when you ask to read first, when it changes a task or an issue, and for what no model may approve.

  It says how many sessions read, not how long the model thinks: that is set in the tool or the model.

  Where to say it, the closest to the work wins:
    peer config set effort high                          this machine; projects.<name>.effort for one project
    peer talk "<request>" --effort high                  one request; also "effort" in the API, and a choice on the page
    "Effort: high" on a line of an issue                 one issue
    "go all the way" or "effort max", in a comment       that pull request, whoever of the team says it
    peer review 42 --effort max                          that pull request, now
    peer retry 42 --effort max                           a task that stopped

  Your orders, in a request, in a comment of the pull request, or with peer review. No model reads them: a program does, and
  the report says what it understood.
    "do not merge" · "wait for my go"                    it is read, never merged, until somebody says the contrary
    "do not wait for the CI"                             it merges without a CI run. One that is red still holds it
    "merge if the logic holds, without the unit tests"   what its tests left unproven no longer holds it either
  The last two count only from who may write to the repository. In a request, accepting one takes "control".
  With "merge: draft", a comment does not have Peer merge: say it here, with peer review 42 "merge it".
  Whoever speaks, these hold it: another commit than the one proven, a red CI, what looks like a secret, a security finding, a
  sensitive or native change, changes asked for by a person.

  specialist   auto: every pull request is read · ask: only those you name with peer review`,
  safety: `What the model can and cannot do.

  Sandbox     everything it writes runs inside: no GitHub token, SSH key, keychain or other folder of yours.
              The agent and the task's code each have their own. The network stays open, to install dependencies.
              nono on a Mac, bubblewrap on Linux. Without one that works, Peer runs nothing: "peer doctor" says why.
  Models      no code goes to a model vendor unless you name a model of a provider. Its key stays outside the sandbox: an
              agent speaks to a door of Peer on this machine, open for one call, to one model, and closed with it.
  Repository  read-only for it. Peer commits and pushes, only on branches named peer/<issue>-…
  Protected   build files, CI, scripts, lockfiles, tool settings and .peer/ stop the task. A human changes them.
  Sensitive   access, cryptography, payments and migrations never merge by themselves.
  Native      an iOS or Android suite runs with your rights, outside the sandbox: Peer asks first, commit by commit,
              once every other check has passed.
  Media       an agent never starts a generator. It asks with a list: places allowed by the project, words you approve.
  Issues      only those written by the repository's team reach an agent.
  Production  mark a server "read_only": Peer never signs in there; agents and tests cannot reach it by its name.
              On Linux its address stays reachable for a program that knows it.
  Limits      a sandbox contains mistakes and ordinary attacks, not every attack. Use a test account without rights.`,
  files: `Where things are.

  ${HOME}/peer.yaml                 your settings
  ${HOME}/app                       Peer itself
  ${HOME}/logs                      engine.log, loop.log
  ${HOME}/keys.json                 the keys of the providers that you typed: "peer keys"; readable by you alone
  ${HOME}/spend.json                what the models of the providers used and cost, by day and by work: "peer models"
  ${HOME}/api-token                 what a program must show to use the API; delete it to change it
  ${HOME}/console/people.json       who has an address of the page (never the address itself), and their wrong codes
  ${HOME}/console/tunnel.json       the wrong codes sent through a tunnel with this machine's key; "peer dashboard" clears it
  ${HOME}/remote                    the paired phones and what they did; readable by you alone
  ${HOME}/projects/<name>/repo      its clone, always on the base branch
  ${HOME}/projects/<name>/work      where the model works
  ${HOME}/projects/<name>/native    where native suites run, out of the model's reach
  ${HOME}/projects/<name>/state/<issue>
                                    plan, logs of each stage, screenshots, pull request text`,
};

export const help = (what) => {
  const all = Object.assign({}, ...Object.values(COMMANDS));
  if (what && TOPICS[what] && !all[what]) return TOPICS[what];
  if (what && all[what]) return `peer ${what} ${all[what][0]}\n\n  ${all[what][1]}.${TOPICS[what] ? `\n\n${TOPICS[what]}` : ''}`;
  const lines = Object.entries(COMMANDS).map(([group, list]) => `${group}\n${Object.entries(list).map(([name, [args, text]]) => {
    const left = `  ${name} ${args}`;
    return left.length > 30 ? `${left}\n${' '.repeat(32)}${text}` : `${left.padEnd(32)}${text}`;
  }).join('\n')}`);
  return `Peer turns GitHub issues, or what you ask it in a chat, into proven pull requests, day and night, with a model that runs on this machine.

Usage: peer <command> [-p <project>]

${lines.join('\n\n')}

Topics
  peer help config              The YAML files: tools, agents, flow, projects
  peer help models              Choose a model for each project, part and kind of work
  peer help project             The phases of a project, and what comes next
  peer help documents           Word, PowerPoint, Excel, diagrams, designs
  peer help studio              Films and music: from an idea to an approved file
  peer help requests            Ask for work without an issue
  peer help remote              Command Peer from a phone
  peer help flow                What happens to an issue, step by step
  peer help steps               The steps that the model chooses for each work
  peer help places              Develop for Windows, macOS or a device from this machine
  peer help safety              What the model can and cannot do
  peer help together            How several sessions and machines work at once
  peer help files               Where everything is

Several projects: Peer finds the one you are in; otherwise name it with -p.
Exit codes: 0 done, 1 stopped with a reason, 2 Peer itself failed.`;
};
