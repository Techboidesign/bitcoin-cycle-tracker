#!/bin/bash
# Double-click to start. Close this window to stop.
cd "$(dirname "$0")"
command -v node >/dev/null || export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
[ -s "$HOME/.nvm/nvm.sh" ] && ! command -v node >/dev/null && . "$HOME/.nvm/nvm.sh"
command -v node >/dev/null || { echo "Node.js is needed: https://nodejs.org"; read -r; exit 1; }
(sleep 1; open "http://localhost:4321") &
node server.mjs
