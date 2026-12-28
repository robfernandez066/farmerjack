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
build() { # scheme, more settings
  xcodebuild build-for-testing -quiet -project PlayTest.xcodeproj -scheme "$1" -derivedDataPath "$tmp/build" -destination 'generic/platform=iOS Simulator' "${@:2}" &&
  tests=$(ls "$tmp"/build/Build/Products/"$1"*.xctestrun)
}
phone() { xcrun simctl list devices available | grep -F "    $1 (" | tail -1 | grep -oE "[0-9A-F-]{36}" || true; }
visit() { # name, test; a visit that hangs is stopped after 8 minutes, so the log and the pictures still come
  echo "== $1"; rm -f "$left"
  TEST_RUNNER_LEFT="$left" TEST_RUNNER_SHOTS="$shots" TEST_RUNNER_VISIT="$1" perl -e 'alarm 480; exec @ARGV' xcodebuild test-without-building -quiet -xctestrun "$tests" -destination "id=$udid" -only-testing "PlayTest/PlayTest/$2"
}
files() { xcrun simctl get_app_container "$udid" $id data; }
kept() { echo "$(files)/Library/Application Support/farm.json"; }
# made fresh each time: after a few minutes "Welcome back" would open over the field
put() { node farm.js make "$@" > "$tmp/farm.json"; mkdir -p "$(dirname "$(kept)")"; cp "$tmp/farm.json" "$(kept)"; }

xcrun simctl shutdown all # a second simulator makes the Mac too slow
udid=$(phone "iPhone 17e")
xcrun simctl bootstatus "$udid" -b > /dev/null
if [ "$what" = play ]; then
build PlayTest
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
# buying: the test runs inside the app
if ! build ShopTest -configuration Release CODE_SIGNING_ALLOWED=NO; then
  echo "== Xcode did not build the test into the app; put it there by hand"
  build ShopAlone -configuration Release
  host="$tmp/App.app"; cp -R "$app" "$host"; mkdir -p "$host/PlugIns"
  cp -R "$tmp"/build/Build/Products/Release-iphonesimulator/ShopAlone.xctest "$host/PlugIns/"
  python3 - "$tests" "$host" $id <<'END'
import plistlib, sys
file, host, id = sys.argv[1:]
run = plistlib.load(open(file, 'rb'))
# Xcode writes one of two layouts: test plans, or simply one entry per tester
found = [t for c in run.get('TestConfigurations', []) for t in c['TestTargets']] or [t for t in run.values() if isinstance(t, dict) and 'TestBundlePath' in t]
assert len(found) == 1, run
test = found[0]
test.update(TestHostPath=host, TestHostBundleIdentifier=id, TestBundlePath='__TESTHOST__/PlugIns/ShopAlone.xctest', IsAppHostedTestBundle=True, DependentProductPaths=[host])
test.setdefault('TestingEnvironmentVariables', {}).update(
    DYLD_INSERT_LIBRARIES='__PLATFORMS__/iPhoneSimulator.platform/Developer/usr/lib/libXCTestBundleInject.dylib', XCInjectBundleInto='unused')
plistlib.dump(run, open(file, 'wb'))
END
fi
plutil -p "$tests"
{ xcrun simctl uninstall "$udid" $id || true; }; xcrun simctl install "$udid" "$app"; put shop
# what Apple's store said, for a reader of the log. Listened to from the start: searching the simulator's old log can take very long
perl -e 'alarm 1200; exec @ARGV' xcrun simctl spawn "$udid" log stream --style compact --predicate '(process == "App" OR process CONTAINS "storekit") AND (subsystem CONTAINS[c] "storekit" OR eventMessage CONTAINS "NativePurchases")' > "$tmp/store.log" 2>&1 < /dev/null &
listener=$!
# the test asks for pictures by name
while sleep 0.3; do
  if [ -s "$tmp/want" ]; then xcrun simctl io "$udid" screenshot "$shots/$(cat "$tmp/want").png" || true; rm -f "$tmp/want"; fi
done > /dev/null 2>&1 < /dev/null &
camera=$!
trap 'kill $listener $camera 2> /dev/null || true; echo "== the store said"; cut -c1-300 "$tmp/store.log" | tail -80; echo "== the test said"; cat "$tmp/said" || true' EXIT
echo "== 5-shop"
TEST_RUNNER_OUT="$tmp" perl -e 'alarm 900; exec @ARGV' xcodebuild test-without-building -quiet -parallel-testing-enabled NO -xctestrun "$tests" -destination "id=$udid"
grep -q ' PASS$' "$tmp/said"
fi
echo "PASS $what"
