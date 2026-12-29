#!/bin/bash
# Starts the iPhone app many times and tells how each start went: how long until the welcome screen, which errors, what the page saw. Needs only simctl.
#   starts.sh [how many]
set -euo pipefail
cd "$(dirname "$0")"
id=com.everacre.game; tmp=$(mktemp -d); shots="$PWD/../out/shots"; mkdir -p "$shots"
cp -R ../out/Everacre-sim.app "$tmp/App.app"; app="$tmp/App.app"
node starts.js probe "$app/public/index.html"
xcrun simctl shutdown all; udid=$(xcrun simctl list devices available | grep -F "    iPhone 17e (" | tail -1 | grep -oE "[0-9A-F-]{36}")
xcrun simctl bootstatus "$udid" -b > /dev/null
trap 'kill $(jobs -p) 2> /dev/null || true' EXIT
stuck=0
for i in $(seq "${1:-24}"); do
  # from the 9th on the Mac is kept busy, as it is while Xcode tests
  if [ "$i" = 9 ]; then for _ in $(seq "$(sysctl -n hw.ncpu)"); do (while :; do :; done) & done; fi
  how=again
  if [ $((i % 2)) = 1 ]; then # the farm comes from the app's own copy
    how=fresh; { xcrun simctl uninstall "$udid" $id || true; }; xcrun simctl install "$udid" "$app"
    kept="$(xcrun simctl get_app_container "$udid" $id data)/Library/Application Support/farm.json"; mkdir -p "$(dirname "$kept")"; node farm.js make > "$kept"
  fi
  xcrun simctl launch "$udid" $id > /dev/null
  if node starts.js wait "$(xcrun simctl get_app_container "$udid" $id data)" "$i $how"; then :; else
    stuck=$((stuck + 1)); xcrun simctl io "$udid" screenshot "$shots/start-$i.png" > /dev/null 2>&1 || true
    xcrun simctl spawn "$udid" log show --last 2m --style compact --predicate 'process CONTAINS "WebKit" AND (eventMessage CONTAINS[c] "GPU" OR eventMessage CONTAINS[c] "WebGL" OR eventMessage CONTAINS[c] "terminat" OR eventMessage CONTAINS[c] "crash")' 2>/dev/null | cut -c1-260 | tail -25 || true
  fi
  xcrun simctl terminate "$udid" $id || true
done
echo "STUCK $stuck of ${1:-24}"
