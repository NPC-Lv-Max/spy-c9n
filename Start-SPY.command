#!/bin/sh
set -eu
cd "$(dirname "$0")"
PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
export PATH
if ! node -e "process.exit(parseInt(process.versions.node,10)<20 ? 1 : 0)" 2>/dev/null; then
  echo 'Install Node.js 20 or newer from https://nodejs.org/ and start again.'
  exit 1
fi
if ! node -e "require('socket.io');require('qrcode')" 2>/dev/null; then
  npm ci --omit=dev --no-fund --no-audit
fi
echo 'Use the LAN address on your computer and phones on the same Wi-Fi. Leave this window open.'
exec node server.cjs
