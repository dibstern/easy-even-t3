#!/bin/bash
# Run once from a logged-in macOS account, without sudo.
set -euo pipefail
export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.local/bin:$HOME/.t3/bin:/Applications/Tailscale.app/Contents/MacOS:$PATH"
port=${T3_PORT:-9443}
case "$port" in ''|0*|*[!0-9]*|??????*) echo "Invalid T3_PORT" >&2; exit 2;; esac
if ((port > 65535)); then echo "Invalid T3_PORT" >&2; exit 2; fi
case "${1:-install}" in install|status|pair) ;; *) echo "Usage: bash Background.command [install|status|pair]"; exit 2;; esac
command -v t3 >/dev/null || { echo 'Install the current T3 CLI first.'; exit 1; }
ts=${TAILSCALE_BIN:-tailscale}
if ! command -v "$ts" >/dev/null && [[ -x /Applications/Tailscale.app/Contents/MacOS/Tailscale ]]; then
  ts=/Applications/Tailscale.app/Contents/MacOS/Tailscale
fi
if [[ ${1:-install} == status ]]; then
  t3 service status
  "$ts" serve status
  exit 0
fi
"$ts" status >/dev/null || { echo 'Connect Tailscale on the Mac first.'; exit 1; }
if [[ ${1:-install} == install ]]; then
  t3 service install
  t3 service status
fi
job="gui/$(id -u)/com.t3tools.t3code.service"
for i in {1..30}; do
  if launchctl print "$job" 2>/dev/null | grep -E 'state = running' >/dev/null; then break; fi
  sleep 1
done
if ! launchctl print "$job" 2>/dev/null | grep -E 'state = running' >/dev/null; then
  echo 'T3 is not running as a login service. Check t3 service status from your Mac desktop.' >&2
  exit 1
fi
# The launcher may be running a few seconds before the server accepts connections.
if [[ ${1:-install} == install ]]; then sleep 3; fi
echo "Configuring T3 over persistent Tailscale HTTPS on port $port."
echo 'Enter the private Token below in Tailtalk. No preview or QR scan is needed.'
if ! t3 pair --tailscale --tailscale-serve-port "$port" --scope orchestration:read --scope orchestration:operate; then
  echo 'Check t3 service status and tailscale serve status. Once ready, run bash Background.command pair.' >&2
  exit 1
fi
echo 'You can close Terminal. Leave this macOS user signed in and Tailscale connected.'
