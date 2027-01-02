# Projects, with or without an account

A project needs no account and no server to be worked on. It starts from a name, and everything that Peer does stays the same: a task, a branch of its own, its tests written first, its proofs, its reviews, a pull request, a merge. What changes is where these things are kept.

| | at GitHub | on another git server | on this machine alone |
|---|---|---|---|
| History | GitHub | that server | `projects/<name>/origin.git` |
| Tasks | GitHub issues | kept by Peer | kept by Peer |
| Pull requests | GitHub | kept by Peer | kept by Peer |
| Checks | here, and the CI | here | here |
| Who merges | you at GitHub, or Peer with `merge: auto` | you from Peer, or Peer | you from Peer, or Peer |

GitLab, Gitea, Bitbucket and a server of your own are "another git server": Peer pushes, fetches and merges there, and does not read or write their own issues and merge requests.

![A project on this machine alone: a pull request that Peer keeps, its change, and who merges it](../images/projects.png)

## Start one from nothing

```bash
peer init "My shop"                                       # a page, its test, its checks
peer init "Price list" --kind words --about "For the people who sell"
peer init "My shop" --from ~/shop                         # from a folder that is already there
```

| `--kind` | The first files |
|---|---|
| `web` (the default) | a page that opens without a build, one function and its test |
| `node` | a JavaScript program or library, and its test |
| `python` | a Python one, and its test |
| `words` | documents, pictures, sound or film: no code |

Each holds the least that runs, without a dependency. Peer adds a README, a `.gitignore`, [`.peer/project.yaml`](../settings/project.md) with the checks it recognised, and a workflow that plays them at GitHub if the project goes there. Then it makes the first commit, in your name when git knows it.

With `--from`, the folder is read and never changed. If it has a git history, that history is taken as it is. If not, its files make a first commit, without those that look private (`.env`, keys, certificates, tokens): Peer names what it left out.

The page does the same under **Projects**, for [who runs the platform](../interfaces/console-people.md#rights).

## Its tasks and its pull requests

```bash
peer talk -p my-shop "a cart that remembers"   # ask in words, as anywhere else
peer pull -p my-shop                           # what is to read, and the tasks
peer pull 4 diff                               # the change
peer pull 4 merge                              # a merge commit on the base branch
peer pull 4 refuse                             # closed, and its task with it
peer pull 4 say "keep the old address"         # a remark, as on GitHub
```

A merge is a merge commit made without touching any work tree. It is refused when the branch moved since you read it, or when it conflicts with the base. `merge: auto` and the orders of the [specialist](specialist.md) work as they do at GitHub. There is no CI to wait for: what this machine judged is the last word, and a check that this machine cannot play leaves the task waiting.

Your editor works on it too: `git clone ~/.peer/projects/my-shop/origin.git`, then push. Peer starts its next task from what you pushed.

## Link it

```bash
peer connect                                   # what is linked, what is missing, and the command that gives it
peer connect github -p my-shop                 # a new private repository of your account
peer connect acme/shop -p my-shop              # that one, made private if it does not exist
peer connect git@git.example.com:team/shop.git -p my-shop
```

Peer uses the accounts that this machine already has: `gh` for GitHub, and the keys or the keychain of `git` for any other server. It asks for no password and keeps none; an address that holds one is refused. `peer connect` and `peer doctor` say what is missing (the GitHub tool, a signed-in account, the name git gives to your commits, the right to write) with the command to type, and a session of a project that is only here says so too.

- **Nothing leaves this machine before you link it.** `--public` has to be written: a new repository is private.
- **Nothing is written over.** A repository that already holds other work is refused, and the project stays as it was.
- **What is under way ends first.** A task at work or an open pull request would lose its branch or its number.
- **At GitHub**, the open tasks become issues, in their order, and "Depends on #3" follows the new numbers. What was finished stays in Peer's folder, under `before-github/`.

A project that is only here is as safe as this disk. Link it, or copy its folder, if you would miss it.

To work on a repository that is elsewhere already: `peer init owner/name` for GitHub, `peer init <git address>` for any other server.

> Tested with real git repositories on a disk, and a program that stands in for GitHub's. No real GitLab or Gitea server has been tried yet.
