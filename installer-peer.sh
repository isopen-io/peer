#!/bin/bash
# Installs Peer and everything it needs on an Apple Silicon Mac, or on Linux and in WSL2. Safe to run again: it repairs what is missing and
# takes the latest Peer. `peer update` runs it with "update": Peer and its tools. `peer upgrade` runs it with "upgrade":
# Peer itself, and nothing else.
#
#   ./installer-peer.sh [owner/name]        with a project to work on
#   ./installer-peer.sh update              take the latest Peer, then the latest version of each tool it uses
#   ./installer-peer.sh upgrade             only take the latest Peer
#   curl -fsSL https://raw.githubusercontent.com/isopen-io/peer/main/installer-peer.sh | bash
#   curl -fsSL https://raw.githubusercontent.com/isopen-io/peer/main/installer-peer.sh | bash -s update
set -euo pipefail

PEER_HOME="${PEER_HOME:-$HOME/.peer}"
APP="${PEER_APP:-$PEER_HOME/app}"
SOURCE="${PEER_SOURCE:-https://github.com/isopen-io/peer.git}"
PROJECT="${1:-}"
export PEER_HOME PATH="$HOME/.local/bin:$HOME/.bun/bin:$HOME/.opencode/bin:$PEER_HOME/node/bin:/opt/homebrew/bin:$PATH"
OS="$(uname -s)"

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

# Each tool that Peer uses, if it is here: nothing is installed, and nothing else of this machine is upgraded. The versions
# before stay on the disk, because a task or the model server may be running them. Node is left alone, other work depends
# on it, and Chrome updates itself. One tool that fails does not stop the others.
FAILED=0
kept() { printf '  · %s\n' "$1"; }
bad() { printf '  ✗ %s\n' "$1"; FAILED=1; }
# renew <name> <command that prints its version> <command that updates it>
renew() {
  local before after said
  before="$($2 2>/dev/null || true)"; [ -n "$before" ] || return 0
  if ! said="$($3 2>&1 </dev/null)"; then bad "$1 stays at $before: $(printf '%s\n' "$said" | grep -i error | tail -1 || true)"; return 0; fi
  after="$($2 2>/dev/null || true)"
  if [ "$before" = "$after" ]; then kept "$1 $before, the latest"; else ok "$1 $before → $after"; fi
}
formula_version() { brew list --versions "$FORMULA" | awk '{print $NF}'; }
cask_version() { brew list --cask --versions "$FORMULA" | awk '{print $NF}'; }
claude_version() { claude --version | awk '{print $1}'; }
uv_version() { uv tool list | awk -v t="$FORMULA" '$1 == t {sub(/^v/, "", $2); print $2}'; }
llama_version() { llama-server --version 2>&1 | awk '/version/ {print $2; exit}'; }
# Its own installer gives one program, `llama`; Peer calls the server by its usual name.
llama_install() {
  curl -fsSL https://llama.app/install.sh | sh
  have llama-server || { have llama && printf '#!/bin/sh\nexec llama serve "$@"\n' > "$HOME/.local/bin/llama-server" && chmod 755 "$HOME/.local/bin/llama-server"; }
}
tools() {
  local pinned FORMULA
  step 'Tools'
  export HOMEBREW_NO_AUTO_UPDATE=1 HOMEBREW_NO_INSTALL_CLEANUP=1 HOMEBREW_NO_INSTALLED_DEPENDENTS_CHECK=1 HOMEBREW_NO_ENV_HINTS=1 HOMEBREW_NO_ASK=1 NONINTERACTIVE=1
  if have brew; then
    brew update --quiet >/dev/null 2>&1 </dev/null || bad 'Homebrew cannot read the latest versions'
    pinned=" $({ brew list --pinned 2>/dev/null || true; } | tr '\n' ' ') "
    for FORMULA in splash opencode nono gh git llama.cpp; do
      case "$pinned" in *" $FORMULA "*) kept "$FORMULA $(formula_version), pinned"; continue ;; esac
      # A development version is built again; the others are downloaded.
      case "$(formula_version 2>/dev/null || true)" in HEAD*) renew "$FORMULA" formula_version "brew upgrade --fetch-HEAD $FORMULA" ;; *) renew "$FORMULA" formula_version "brew upgrade $FORMULA" ;; esac
    done
    FORMULA=codex; renew codex cask_version 'brew upgrade --cask codex'
  elif [ "$OS" = Linux ]; then
    if have opencode; then renew opencode 'opencode --version' 'opencode upgrade'; fi
    if [ -x "$HOME/.local/bin/llama" ]; then renew llama.cpp llama_version llama_install; fi
    kept 'git, gh, bubblewrap and python3 come with the updates of your system'
  fi
  if have claude; then renew claude claude_version 'claude update'; fi
  if have uv; then for FORMULA in mflux mlx-audio; do renew "$FORMULA" uv_version "uv tool upgrade $FORMULA"; done; fi
}

# --- a Mac -------------------------------------------------------------------------------------------
prepare_mac() {
step 'This Mac'
[ "$(uname -sm)" = 'Darwin arm64' ] || fail 'Peer needs an Apple Silicon Mac, Linux, or Windows with WSL2.'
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
}

# --- Linux, and WSL2 ---------------------------------------------------------------------------------
root() { if [ "$(id -u)" = 0 ]; then "$@"; else sudo "$@"; fi; }
# The distribution's Node is often too old, and changing it would touch other work: this one is Peer's own.
own_node() {
  local arch file dir
  case "$(uname -m)" in x86_64) arch=x64 ;; aarch64) arch=arm64 ;; *) fail "No Node for $(uname -m): install Node 22 or later, then run this again." ;; esac
  dir="$(mktemp -d)"
  curl -fsSL https://nodejs.org/dist/latest-v22.x/SHASUMS256.txt -o "$dir/sums"
  file="$(awk -v end="-linux-$arch.tar.xz" 'index($2, end) {print $2}' "$dir/sums" | head -1)"; [ -n "$file" ] || fail 'nodejs.org lists no Node for this machine.'
  curl -fsSL "https://nodejs.org/dist/latest-v22.x/$file" -o "$dir/$file"
  (cd "$dir" && grep " $file\$" sums | sha256sum -c --quiet) || fail 'The Node that was downloaded is not the one nodejs.org describes.'
  rm -rf "$PEER_HOME/node"; mkdir -p "$PEER_HOME/node"
  tar -xJf "$dir/$file" -C "$PEER_HOME/node" --strip-components 1; rm -rf "$dir"
}
sandbox_starts() { bwrap --unshare-user --unshare-pid --ro-bind / / true >/dev/null 2>&1; }
prepare_linux() {
step 'This machine'
case "$(uname -m)" in x86_64|aarch64) ;; *) fail "Peer's sandbox knows x86_64 and aarch64, not $(uname -m)." ;; esac
[ -f "$PEER_HOME/peer.yaml" ] || [ "$(awk '/^MemTotal/ {print $2}' /proc/meminfo)" -ge 30000000 ] || fail 'The default model needs about 32 GB of memory. For a smaller one, or a server elsewhere, write "engine" in ~/.peer/peer.yaml first.'
[ "$(df -Pk "$HOME" | awk 'NR==2{print $4}')" -ge 60000000 ] || fail 'Peer needs 60 GB of free disk.'
ok "$(uname -m), memory, disk"

step 'Tools (your password may be asked, to install packages)'
if ! { have git && have gh && have bwrap && have flock && have curl && have xz && [ -x /usr/bin/python3 ]; }; then
  if have apt-get; then root apt-get update -q && root apt-get install -y -q git gh bubblewrap strace util-linux curl ca-certificates xz-utils python3
  elif have dnf; then root dnf install -y git gh bubblewrap strace util-linux curl xz python3
  elif have pacman; then root pacman -S --needed --noconfirm git github-cli bubblewrap strace util-linux curl xz python
  else fail 'Install git, gh, bubblewrap, flock, curl, xz and python3 with your package manager, then run this again.'; fi
fi
if ! sandbox_starts && [ "$(cat /proc/sys/kernel/apparmor_restrict_unprivileged_userns 2>/dev/null || true)" = 1 ] && [ ! -e /etc/apparmor.d/bwrap ]; then
  printf '  This system lets only named programs make a sandbox. Adding /etc/apparmor.d/bwrap, for bubblewrap alone.\n'
  printf 'abi <abi/4.0>,\ninclude <tunables/global>\nprofile bwrap /usr/bin/bwrap flags=(unconfined) {\n  userns,\n}\n' | root tee /etc/apparmor.d/bwrap >/dev/null
  root apparmor_parser -r /etc/apparmor.d/bwrap
fi
sandbox_starts || fail 'The sandbox does not start, and Peer never works without it: "bwrap --unshare-user --ro-bind / / true" says why.'
mkdir -p "$PEER_HOME" "$HOME/.local/bin"
have node && [ "$(node -p 'process.versions.node.split(".")[0]')" -ge 22 ] || { own_node; ln -sf "$PEER_HOME/node/bin/node" "$HOME/.local/bin/node"; }
have opencode || curl -fsSL https://opencode.ai/install | bash
have llama-server || llama_install || true
have llama-server || fail 'llama.cpp gave no "llama-server": https://github.com/ggml-org/llama.cpp says how to install it.'
ok 'model server, OpenCode, sandbox, GitHub, Node'
# The services go on when nobody is signed in.
loginctl enable-linger 2>/dev/null || root loginctl enable-linger "$(id -un)" 2>/dev/null || true
}

# Bash reads a script as it goes, and this one replaces itself: it is read to its end before anything runs.
main() {
if [ "$PROJECT" = update ] || [ "$PROJECT" = upgrade ]; then
  step 'Peer'; latest
  # The latest installer knows the latest list of tools.
  if [ "$PROJECT" = update ]; then /bin/bash "$APP/installer-peer.sh" tools || FAILED=1; fi
  # The new code decides what must start again, and when.
  "$APP/bin/peer" updated
  [ "$FAILED" = 0 ] || fail 'Peer works, but a tool above could not be updated.'
  return
fi
if [ "$PROJECT" = tools ]; then tools; return "$FAILED"; fi

if [ "$OS" = Linux ]; then prepare_linux; else prepare_mac; fi
# "curl | bash" uses the standard input: the sign-in reads the terminal itself.
gh auth status >/dev/null 2>&1 || gh auth login --hostname github.com --git-protocol https --web </dev/tty
gh auth setup-git
ok 'GitHub account'

step 'Peer'
mkdir -p "$PEER_HOME" "$HOME/.local/bin"
latest
ln -sf "$APP/bin/peer" "$HOME/.local/bin/peer"
ok "$("$APP/bin/peer" --version) in $APP"

# What Peer is here is asked first, on the terminal: "curl | bash" uses the standard input. PEER_MODE answers without one.
if [ -n "$PROJECT" ]; then step "Project $PROJECT"; "$APP/bin/peer" init "$PROJECT"; fi
step 'Services, projects and model (about 21 GB the first time)'
if (: </dev/tty) 2>/dev/null; then "$APP/bin/peer" setup ${PEER_MODE:-} </dev/tty; else "$APP/bin/peer" setup ${PEER_MODE:-}; fi

printf '\nPeer is installed.\n'
if [ "$OS" = Linux ] && [ "$(basename "${SHELL:-bash}")" != zsh ]; then shell=/bin/bash rc='~/.bashrc'; else shell=/bin/zsh rc='~/.zshrc'; fi
case ":$("$shell" -lic 'printf %s "$PATH"' 2>/dev/null </dev/null):" in *":$HOME/.local/bin:"*) ;; *) printf '\nAdd this line to %s: export PATH="$HOME/.local/bin:$PATH"\n' "$rc" ;; esac
}
main; exit
