#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
sandbox=$(mktemp -d)
trap 'rm -rf "$sandbox"' EXIT
export HOME=$sandbox PATH="$sandbox:$PATH"
unset T3CODE_HOME T3_PORT TAILSCALE_BIN
mkdir -p "$HOME/Library/LaunchAgents"
plist="$HOME/Library/LaunchAgents/com.t3tools.t3code.service.plist"
cat >"$sandbox/mock" <<'MOCK'
#!/bin/bash
cmd=${0##*/}
echo "$cmd $*" >>"$HOME/calls"
case "$cmd $1" in
  'id -u') echo 501;;
  'id -un') echo tester;;
  'plutil -extract')
    if [[ $2 == Label ]]; then echo com.t3tools.t3code.service; else echo "$HOME/.t3"; fi;;
  'launchctl print')
    if [[ $2 == gui/501 ]]; then [[ $SCENARIO != absent ]]; exit $?; fi
    [[ -f $HOME/started ]] || exit 113
    echo 'state = running';;
  'launchctl bootstrap')
    if [[ $SCENARIO == denied ]]; then echo 'Bootstrap failed: 125' >&2; exit 125; fi
    touch "$HOME/started";;
  't3 service')
    if [[ $2 == install ]]; then touch "$HOME/started"; fi;;
  't3 pair') echo 'Token: MOCK';;
esac
MOCK
chmod +x "$sandbox/mock"
for cmd in id launchctl plutil t3 tailscale open sleep; do ln -s "$sandbox/mock" "$sandbox/$cmd"; done
run_case() {
  export SCENARIO=$1
  shift
  : > "$HOME/calls"
  rm -f "$HOME/started"
  bash Background.command "$@" >"$HOME/result" 2>&1
}
if run_case absent; then exit 1; fi
grep -q 'Desktop domain unavailable' "$HOME/result"
if grep -Eq '^t3 (pair|service install)' "$HOME/calls"; then exit 1; fi
run_case fresh
grep -q '^t3 service install' "$HOME/calls"
touch "$plist"
run_case retry
grep -q '^launchctl bootstrap gui/501 ' "$HOME/calls"
if grep -q '^t3 service install' "$HOME/calls"; then exit 1; fi
grep -q '^t3 pair --tailscale --tailscale-serve-port 9443 ' "$HOME/calls"
if run_case denied; then exit 1; fi
grep -q 'Bootstrap failed: 125' "$HOME/result"
if grep -q '^t3 pair' "$HOME/calls"; then exit 1; fi
run_case absent pair
grep -q 'Automatic startup is unverified' "$HOME/result"
grep -q '^t3 pair' "$HOME/calls"
run_case handoff desktop
grep -q '^open -a Terminal .*Background.command' "$HOME/calls"
run_case absent status
grep -q '^tailscale serve status' "$HOME/calls"
if grep -q '^t3 pair' "$HOME/calls"; then exit 1; fi
echo 'Passed 7 simulated Mac startup and recovery scenarios'
