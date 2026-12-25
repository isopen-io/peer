#!/bin/bash
# Installs Peer and everything it needs on an Apple Silicon Mac. Safe to run again: it repairs what is missing and
# takes the latest Peer. `peer update` and `peer upgrade` run it with "update": Peer itself, and nothing else.
#
#   ./installer-peer.sh [owner/name]        with a project to work on
#   ./installer-peer.sh update              only take the latest Peer
#   curl -fsSL https://raw.githubusercontent.com/isopen-io/peer/main/installer-peer.sh | bash
#   curl -fsSL https://raw.githubusercontent.com/isopen-io/peer/main/installer-peer.sh | bash -s update
set -euo pipefail

PEER_HOME="${PEER_HOME:-$HOME/.peer}"
APP="${PEER_APP:-$PEER_HOME/app}"
SOURCE="${PEER_SOURCE:-https://github.com/isopen-io/peer.git}"
PROJECT="${1:-}"
export PEER_HOME PATH="$HOME/.local/bin:$HOME/.bun/bin:/opt/homebrew/bin:$PATH"

step() { printf '\n▸ %s\n' "$1"; }
ok() { printf '  ✓ %s\n' "$1"; }
fail() { printf '\n%s\n' "$1" >&2; exit 1; }
have() { command -v "$1" >/dev/null 2>&1; }

# The latest `main`, whatever branch the folder was left on. Work of your own in it is never touched: the update stops
# and says so. A version that cannot install its libraries or start gives its place back to the one before.
latest() {
  local before now
  if [ ! -d "$APP/.git" ]; then git clone -q "$SOURCE" "$APP"; (cd "$APP" && npm ci --silent --ignore-scripts); return; fi
  g() { git -C "$APP" "$@"; }
  g fetch -q origin +refs/heads/main:refs/remotes/origin/main || fail 'GitHub does not answer: nothing has changed.'
  before="$(g rev-parse HEAD)"; now="$(g rev-parse origin/main)"
  g merge-base --is-ancestor HEAD origin/main || fail "$APP holds commits of its own: push them with \"peer sync\" from that folder, then update again."
  if [ "$(g symbolic-ref -q --short HEAD || true)" != main ]; then
    if g show-ref -q --verify refs/heads/main; then
      g merge-base --is-ancestor main origin/main || fail "$APP holds commits of its own on main: push them with \"peer sync\" from that folder, then update again."
      g switch -q main || fail "$APP holds uncommitted work: commit it or put it away, then update again."
    else g switch -q -c main --track origin/main || fail "$APP holds uncommitted work: commit it or put it away, then update again."; fi
  fi
  g merge -q --ff-only origin/main || fail "$APP holds uncommitted work in files that the update changes: commit it or put it away, then update again."
  if [ -d "$APP/node_modules/yaml" ] && g diff --quiet "$before" "$now" -- package-lock.json; then :
  elif ! (cd "$APP" && npm ci --silent --ignore-scripts); then back "$before" 'its libraries cannot be installed'; fi
  "$APP/bin/peer" help >/dev/null || back "$before" 'it does not start'
  if [ "$before" = "$now" ]; then ok "already the latest: $(g log -1 --format='%h, %cs' HEAD)"; return; fi
  ok "$(g rev-parse --short "$before") → $(g log -1 --format='%h, %cs' HEAD), $(g rev-list --count "$before..$now") change(s)"
  g log --no-merges --format='    %s' -n 12 "$before..$now"
}
back() {
  git -C "$APP" reset -q --keep "$1"
  (cd "$APP" && npm ci --silent --ignore-scripts) || true
  fail "The latest Peer is not usable here, $2. The version before is back: $(git -C "$APP" rev-parse --short HEAD)."
}

# Bash reads a script as it goes, and this one replaces itself: it is read to its end before anything runs.
main() {
if [ "$PROJECT" = update ] || [ "$PROJECT" = upgrade ]; then
  step 'Peer'; latest
  # The new code decides what must start again, and when.
  "$APP/bin/peer" updated
  return
fi

step 'This Mac'
[ "$(uname -sm)" = 'Darwin arm64' ] || fail 'Peer needs an Apple Silicon Mac.'
have brew || fail 'Install Homebrew first: https://brew.sh'
[ -f "$PEER_HOME/peer.yaml" ] || [ "$(sysctl -n hw.memsize)" -ge 47000000000 ] || fail 'The default model needs 48 GB of memory. For a smaller one, write "engine" in ~/.peer/peer.yaml first.'
[ "$(df -g "$HOME" | awk 'NR==2{print $4}')" -ge 60 ] || fail 'Peer needs 60 GB of free disk.'
ok 'Apple Silicon, memory, disk'

step 'Tools'
for formula in git gh nono opencode; do have "$formula" || brew install "$formula"; done
have splash || brew install incoai/tap/splash
have codex || brew install --cask codex
have claude || curl -fsSL https://claude.ai/install.sh | bash
have node && [ "$(node -p 'process.versions.node.split(".")[0]')" -ge 22 ] || brew install node
[ -d '/Applications/Google Chrome.app' ] || brew install --cask google-chrome
ok 'model server, three agent tools, sandbox, GitHub, browser'
# "curl | bash" uses the standard input: the sign-in reads the terminal itself.
gh auth status >/dev/null 2>&1 || gh auth login --hostname github.com --git-protocol https --web </dev/tty
gh auth setup-git
ok 'GitHub account'

step 'Peer'
mkdir -p "$PEER_HOME" "$HOME/.local/bin"
latest
ln -sf "$APP/bin/peer" "$HOME/.local/bin/peer"
ok "$("$APP/bin/peer" --version) in $APP"

if [ -n "$PROJECT" ]; then step "Project $PROJECT"; "$APP/bin/peer" init "$PROJECT"; fi
step 'Services, projects and model (about 21 GB the first time)'
"$APP/bin/peer" setup

printf '\nPeer is installed.\n'
[ -n "$PROJECT" ] || printf '  peer init owner/name    add a project\n'
printf '  peer doctor             check everything\n  peer start              work day and night\n  peer help               the rest\n'
case ":$(/bin/zsh -lic 'printf %s "$PATH"' 2>/dev/null):" in *":$HOME/.local/bin:"*) ;; *) printf '\nAdd this line to ~/.zshrc: export PATH="$HOME/.local/bin:$PATH"\n' ;; esac
}
main; exit
