#!/bin/bash
set -eu
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.local/bin:/Applications/Tailscale.app/Contents/MacOS:$PATH"
command -v node >/dev/null || { echo 'Install Node 24 first.'; exit 1; }
node -e 'if(Number(process.versions.node.split(".")[0])<24)process.exit(1)' || { echo 'Install Node 24 or newer.'; exit 1; }
command -v t3 >/dev/null || { echo 'Install the T3 Code CLI first and open T3.'; exit 1; }
if [ ! -x node_modules/.bin/evenhub ]; then npm ci --no-audit --no-fund; fi
npm run build
exec node scripts/setup.mjs "$@"
