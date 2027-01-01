#!/bin/bash
# Install or recover T3's own per-user LaunchAgent. Compatible with macOS Bash 3.2.
set -euo pipefail
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin:$HOME/.local/bin:$HOME/.t3/bin:/Applications/Tailscale.app/Contents/MacOS"
mode=${1:-install}
port=${T3_PORT:-9443}
case "$port" in ''|0*|*[!0-9]*|??????*) echo "Invalid T3_PORT" >&2; exit 2;; esac
if ((port > 65535)); then echo "Invalid T3_PORT" >&2; exit 2; fi
case "$mode" in
  install|status|pair) ;;
  desktop)
    if [[ $port != 9443 || -n ${T3CODE_HOME:-} || -n ${TAILSCALE_BIN:-} ]]; then
      echo 'Custom settings detected. Run bash Background.command directly in Terminal on the Mac with those settings.' >&2
      exit 2
    fi
    echo 'Continue in Terminal on the Mac desktop. The pairing token will appear there.'
    exec open -a Terminal "$(cd "$(dirname "$0")" && pwd)/Background.command"
    ;;
  *) echo "Usage: bash Background.command [install|desktop|status|pair]" >&2; exit 2;;
esac
uid=$(id -u)
if [[ $uid == 0 ]]; then echo 'Run as your regular macOS user, without sudo.' >&2; exit 1; fi
domain="gui/$uid"
label=com.t3tools.t3code.service
job="$domain/$label"
plist="$HOME/Library/LaunchAgents/$label.plist"
command -v t3 >/dev/null || { echo 'Install the current T3 CLI first.'; exit 1; }
ts=${TAILSCALE_BIN:-tailscale}
if ! command -v "$ts" >/dev/null && [[ -x /Applications/Tailscale.app/Contents/MacOS/Tailscale ]]; then
  ts=/Applications/Tailscale.app/Contents/MacOS/Tailscale
fi
has_desktop() { launchctl print "$domain" >/dev/null 2>&1; }
loaded() { launchctl print "$job" >/dev/null 2>&1; }
running() { launchctl print "$job" 2>/dev/null | grep -E '^[[:space:]]*state = running[[:space:]]*$' >/dev/null; }
diagnose() {
  echo "launchd domain: $domain   manager: $(launchctl managername 2>/dev/null || echo unknown)"
  if has_desktop; then echo 'Desktop domain visible.'; else echo 'Desktop domain unavailable.'; fi
  if [[ -f $plist ]]; then plutil -lint "$plist" || true; else echo 'T3 LaunchAgent file absent.'; fi
  # Never print a full launchctl dump. It can contain environment secrets.
  launchctl print "$job" 2>&1 | grep -E 'state =|last exit code =|pid =|Could not find' || true
  t3 service status || true
}
desktop_help() {
  echo "Sign in to the Mac desktop as $(id -un). A locked session is fine. SSH alone does not sign in to the desktop." >&2
  echo 'From a normal Terminal window outside tmux, run bash Background.command in this checkout.' >&2
  echo 'Or run bash Background.command desktop to open it on the Mac display.' >&2
}
if [[ $mode == status ]]; then
  diagnose
  "$ts" serve status
  exit 0
fi
"$ts" status >/dev/null || { echo 'Connect Tailscale on the Mac first.'; exit 1; }
if [[ $mode == install ]]; then
  if ! has_desktop; then
    diagnose
    desktop_help
    exit 1
  fi
  if running; then
    echo 'The T3 login service is already running. Leaving it in place.'
  else
    # A failed bootstrap can leave the complete plist behind. Retry only this
    # user's T3 agent, never boot out a loaded job or install a second server.
    if [[ -f $plist && -O $plist && ! -L $plist ]] && ! loaded &&
       plutil -lint "$plist" >/dev/null &&
       [[ $(plutil -extract Label raw -o - "$plist") == "$label" ]] &&
       [[ $(plutil -extract EnvironmentVariables.T3CODE_HOME raw -o - "$plist") == "${T3CODE_HOME:-$HOME/.t3}" ]]; then
      echo 'Found an unloaded T3 LaunchAgent. Starting it without reinstalling.'
      launchctl enable "$job" || true
      if ! launchctl bootstrap "$domain" "$plist" && ! loaded; then
        diagnose
        desktop_help
        exit 1
      fi
    elif loaded; then
      launchctl kickstart "$job" || { diagnose; desktop_help; exit 1; }
    elif ! t3 service install; then
      diagnose
      desktop_help
      exit 1
    fi
    for i in {1..30}; do
      if running; then break; fi
      sleep 1
    done
    # The launcher starts before its server accepts connections.
    sleep 3
  fi
  if ! running; then
    diagnose
    echo 'T3 failed to stay running. Check the log path above and whether the desktop app owns the same T3 home.' >&2
    exit 1
  fi
  t3 service status
elif ! running; then
  echo 'Pairing with the active T3 server only. Automatic startup is unverified.'
fi
echo "Configuring T3 over persistent Tailscale HTTPS on port $port."
echo 'Enter the private Token below in Tailtalk. No preview or QR scan is needed.'
if ! t3 pair --tailscale --tailscale-serve-port "$port" --scope orchestration:read --scope orchestration:operate; then
  echo 'Check bash Background.command status. Once T3 is ready run bash Background.command pair.' >&2
  exit 1
fi
if running; then
  echo 'You can close Terminal. Leave this macOS user signed in and Tailscale connected.'
fi
