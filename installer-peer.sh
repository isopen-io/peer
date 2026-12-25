#!/bin/bash
# Installs Peer and everything it needs on an Apple Silicon Mac. Safe to run again: it repairs what is missing.
#
#   ./installer-peer.sh [owner/name]        with a project to work on
#   curl -fsSL https://raw.githubusercontent.com/isopen-io/peer/main/installer-peer.sh | bash
set -euo pipefail

PEER_HOME="${PEER_HOME:-$HOME/.peer}"
APP="$PEER_HOME/app"
SOURCE="${PEER_SOURCE:-https://github.com/isopen-io/peer.git}"
PROJECT="${1:-}"
export PEER_HOME PATH="$HOME/.local/bin:$HOME/.bun/bin:/opt/homebrew/bin:$PATH"

step() { printf '\n▸ %s\n' "$1"; }
ok() { printf '  ✓ %s\n' "$1"; }
fail() { printf '\n%s\n' "$1" >&2; exit 1; }
have() { command -v "$1" >/dev/null 2>&1; }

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
if [ -d "$APP/.git" ]; then git -C "$APP" pull -q --ff-only; else git clone -q "$SOURCE" "$APP"; fi
(cd "$APP" && npm ci --silent --ignore-scripts)
ln -sf "$APP/bin/peer" "$HOME/.local/bin/peer"
ok "$("$APP/bin/peer" --version) in $APP"

if [ -n "$PROJECT" ]; then step "Project $PROJECT"; "$APP/bin/peer" init "$PROJECT"; fi
step 'Services, projects and model (about 21 GB the first time)'
"$APP/bin/peer" setup

printf '\nPeer is installed.\n'
[ -n "$PROJECT" ] || printf '  peer init owner/name    add a project\n'
printf '  peer doctor             check everything\n  peer start              work day and night\n  peer help               the rest\n'
case ":$(/bin/zsh -lic 'printf %s "$PATH"' 2>/dev/null):" in *":$HOME/.local/bin:"*) ;; *) printf '\nAdd this line to ~/.zshrc: export PATH="$HOME/.local/bin:$PATH"\n' ;; esac
