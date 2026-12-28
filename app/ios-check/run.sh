#!/bin/bash
# Plays out/Everacre-sim.app (build_ios.sh sim) in iPhone simulators. Needs xcodegen. Pictures: app/out/shots
#   run.sh play   new farm, level 24 farm, opened again, largest iPhone
#   run.sh shop   buying and a refund with Apple's test store
set -euo pipefail
cd "$(dirname "$0")"
id=com.everacre.game; app=../out/Everacre-sim.app; shots="$PWD/../out/shots"; tmp=$(mktemp -d)
left="$tmp/left" # when the test left the app: xcodebuild itself can take minutes to end after that
what=$1; mkdir -p "$shots"
xcodegen --quiet
xcodebuild build-for-testing -quiet -project PlayTest.xcodeproj -scheme PlayTest -derivedDataPath "$tmp/build" -destination 'generic/platform=iOS Simulator'
tests=$(ls "$tmp"/build/Build/Products/*.xctestrun)
phone() { xcrun simctl list devices available | grep -F "    $1 (" | tail -1 | grep -oE "[0-9A-F-]{36}" || true; }
# what the page keeps under a name, read from WebKit's own file
stored() { node store.js "$(files)/Library" "$1"; }
visit() { # name, test; a visit that hangs is stopped after 8 minutes, so the log and the pictures still come
  echo "== $1"; rm -f "$left"
  TEST_RUNNER_LEFT="$left" TEST_RUNNER_SHOTS="$shots" TEST_RUNNER_VISIT="$1" perl -e 'alarm 480; exec @ARGV' xcodebuild test-without-building -quiet -xctestrun "$tests" -destination "id=$udid" -only-testing "PlayTest/PlayTest/$2"
}
files() { xcrun simctl get_app_container "$udid" $id data; }
kept() { echo "$(files)/Library/Application Support/farm.json"; }
# made fresh each time: after a few minutes "Welcome back" would open over the field
put() { node farm.js make "$@" > "$tmp/farm.json"; mkdir -p "$(dirname "$(kept)")"; cp "$tmp/farm.json" "$(kept)"; }

udid=$(phone "iPhone 17e")
xcrun simctl bootstatus "$udid" -b > /dev/null
if [ "$what" = play ]; then
{ xcrun simctl uninstall "$udid" $id || true; }; xcrun simctl install "$udid" "$app"
visit 1-new testVisit
node farm.js check new "$(kept)" "$left"

# iOS cleared the page's storage: the farm has to come back from the app's own copy
xcrun simctl uninstall "$udid" $id; xcrun simctl install "$udid" "$app"; put
visit 2-play testPlay
node farm.js check "$tmp/farm.json" "$(kept)" "$left" harvested
cp "$(kept)" "$tmp/played.json"

# the usual case: the farm comes from the page's storage
rm "$(kept)"
visit 3-again testVisit
node farm.js check "$tmp/played.json" "$(kept)" "$left"

xcrun simctl shutdown "$udid"

# the largest iPhone, for the look
udid=$(phone "iPhone 18 Pro Max")
xcrun simctl bootstatus "$udid" -b > /dev/null; xcrun simctl install "$udid" "$app"; put
visit 4-large testVisit
node farm.js check "$tmp/farm.json" "$(kept)" "$left"

else
# buying: only here Apple's test store has to know which app is being tested
python3 - "$tests" "$PWD/$app" <<'END'
import plistlib, sys
file, app = sys.argv[1:]
run = plistlib.load(open(file, 'rb'))
# Xcode writes one of two layouts: test plans, or simply one entry per tester
found = [t for c in run.get('TestConfigurations', []) for t in c['TestTargets']] or [t for k, t in run.items() if isinstance(t, dict) and 'TestBundlePath' in t]
assert len(found) == 1, run
found[0]['UITargetAppPath'] = app
plistlib.dump(run, open(file, 'wb'))
END
{ xcrun simctl uninstall "$udid" $id || true; }; xcrun simctl install "$udid" "$app"; put shop
# what Apple's store said, for a reader of the log. Listened to from the start: searching the simulator's old log can take very long
perl -e 'alarm 1200; exec @ARGV' xcrun simctl spawn "$udid" log stream --style compact --predicate '(process == "App" OR process CONTAINS "storekit") AND (subsystem CONTAINS[c] "storekit" OR eventMessage CONTAINS "NativePurchases")' > "$tmp/store.log" 2>&1 < /dev/null &
listener=$!
trap 'kill $listener 2> /dev/null || true; echo "== the store said"; cut -c1-400 "$tmp/store.log" | tail -120' EXIT
visit 5-shop testBuy
node farm.js check "$tmp/farm.json" "$(kept)" "$left" pouch
paid=$(stored farmerjack.public.paid); echo "paid $paid"; [ "$paid" = '{"autoFish":1}' ]
visit 6-refund testRefund
paid=$(stored farmerjack.public.paid); echo "paid $paid"; [ "$paid" = '{}' ]
fi
echo "PASS $what"
