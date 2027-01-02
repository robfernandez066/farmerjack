#!/bin/bash
# Puts the whole public game into the Android or the iPhone project. Called by build_app.sh and build_ios.sh: sync.sh android|ios <game build number> <app version, as Settings shows it>
set -euo pipefail
cd "$(dirname "$0")"
rm -rf www
python3 ../build.py --verify
python3 ../build.py --export www --stamp "$2" --app "$3"
cat licenses-app.txt >> www/licenses.txt
[ -d "node_modules/@capacitor/$1" ] || npm ci --no-audit --no-fund
npx cap sync "$1"
