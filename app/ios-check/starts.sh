#!/bin/bash
# Starts the iPhone app many times through Xcode's test, as run.sh does, in turns with main's game, and tells how each start went. TEMPORARY
#   starts.sh [how many]
set -euo pipefail
cd "$(dirname "$0")"
id=com.everacre.game; tmp=$(mktemp -d); shots="$PWD/../out/shots"; mkdir -p "$shots"
# the same app twice: with this game and with main's (the Swift side is the same)
git fetch -q --depth 1 origin main; git worktree add -q --detach "$tmp/main" FETCH_HEAD; (cd "$tmp/main"; python3 build.py --export "$tmp/www" --stamp 20260101000000)
for v in this main; do mkdir "$tmp/$v-app"; cp -R ../out/Everacre-sim.app "$tmp/$v-app/App.app"; done
cp "$tmp/www/index.html" "$tmp/main-app/App.app/public/index.html"
for v in this main; do echo "$v: $(grep -c 'whatever the store does' "$tmp/$v-app/App.app/public/index.html" || true) (1 = PR 180)"; node starts.js probe "$tmp/$v-app/App.app/public/index.html"; done
xcodegen --quiet
xcrun simctl shutdown all; udid=$(xcrun simctl list devices available | grep -F "    iPhone 17e (" | tail -1 | grep -oE "[0-9A-F-]{36}")
xcrun simctl bootstatus "$udid" -b > /dev/null
xcodebuild build-for-testing -quiet -project PlayTest.xcodeproj -scheme PlayTest -derivedDataPath "$tmp/build" -destination 'generic/platform=iOS Simulator' > "$tmp/build.log" 2>&1 || { tail -30 "$tmp/build.log"; exit 1; }
tests=$(ls "$tmp"/build/Build/Products/PlayTest*.xctestrun)
stuckthis=0; stuckmain=0; end=$((SECONDS + 3000))
for i in $(seq "${1:-16}"); do
  if [ $SECONDS -gt $end ]; then echo "no time for more than $((i - 1))"; break; fi
  v=this; if [ $((i % 2)) = 0 ]; then v=main; fi
  { xcrun simctl uninstall "$udid" $id || true; }; xcrun simctl install "$udid" "$tmp/$v-app/App.app"
  data=$(xcrun simctl get_app_container "$udid" $id data); mkdir -p "$data/Library/Application Support"; node farm.js make > "$data/Library/Application Support/farm.json"
  good=1; TEST_RUNNER_SHOTS="$tmp" TEST_RUNNER_VISIT="$i-$v" perl -e 'alarm shift; exec @ARGV' 420 xcodebuild test-without-building -quiet -xctestrun "$tests" -destination "id=$udid" -only-testing "PlayTest/PlayTest/testVisit" > "$tmp/x.log" 2>&1 || good=0
  data=$(xcrun simctl get_app_container "$udid" $id data || echo /none); echo "$(date -u +%T) test $([ $good = 1 ] && echo ok || echo RED)"; node starts.js tell "$data" "$i $v" || true
  if [ $good = 0 ]; then
    eval "stuck$v=\$((stuck$v + 1))"; cp "$tmp/$i-$v"-*.png "$shots" 2> /dev/null || true; grep -vE 'IDE[A-Z]' "$tmp/x.log" | tail -8 | cut -c1-300
    perl -e 'alarm shift; exec @ARGV' 60 xcrun simctl spawn "$udid" log show --last 4m --style compact --predicate 'process CONTAINS "WebKit" AND (eventMessage CONTAINS[c] "WebGL" OR eventMessage CONTAINS[c] "terminat" OR eventMessage CONTAINS[c] "crash" OR eventMessage CONTAINS[c] "unresponsive")' 2>/dev/null | cut -c1-260 | tail -25 || true
  fi
done
echo "RED: this $stuckthis, main $stuckmain"
