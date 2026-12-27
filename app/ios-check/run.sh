#!/bin/bash
# Plays out/Everacre-sim.app (build_ios.sh sim) in iPhone simulators. Needs xcodegen. Pictures: app/out/shots
set -euo pipefail
cd "$(dirname "$0")"
id=com.everacre.game; app=../out/Everacre-sim.app; shots="$PWD/../out/shots"; tmp=$(mktemp -d)
left="$tmp/left" # when the test left the app: xcodebuild itself can take minutes to end after that
rm -rf "$shots"; mkdir -p "$shots"
xcodegen --quiet
xcodebuild build-for-testing -quiet -project PlayTest.xcodeproj -scheme PlayTest -derivedDataPath "$tmp/build" -destination 'generic/platform=iOS Simulator'
tests=$(ls "$tmp"/build/Build/Products/*.xctestrun)
phone() { xcrun simctl list devices available | grep -F "    $1 (" | tail -1 | grep -oE "[0-9A-F-]{36}" || true; }
visit() { # name, test
  echo "== $1"; rm -f "$left"
  TEST_RUNNER_LEFT="$left" TEST_RUNNER_SHOTS="$shots" TEST_RUNNER_VISIT="$1" xcodebuild test-without-building -quiet -xctestrun "$tests" -destination "id=$udid" -only-testing "PlayTest/PlayTest/$2"
}
files() { xcrun simctl get_app_container "$udid" $id data; }
kept() { echo "$(files)/Library/Application Support/farm.json"; }
# made fresh each time: after a few minutes "Welcome back" would open over the field
put() { node farm.js make "$@" > "$tmp/farm.json"; mkdir -p "$(dirname "$(kept)")"; cp "$tmp/farm.json" "$(kept)"; }

udid=$(phone "iPhone 17e")
xcrun simctl bootstatus "$udid" -b > /dev/null; xcrun simctl install "$udid" "$app"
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

# a real test ad from Google, closed, and its reward
xcrun simctl uninstall "$udid" $id; xcrun simctl install "$udid" "$app"; put tired
visit 4-ad testAd || failed=1
xcrun simctl spawn "$udid" log show --last 6m --style compact --predicate 'eventMessage CONTAINS "FjAds:" OR eventMessage CONTAINS "<Google>"' | cut -c1-400 | tail -20 || true
[ -z "${failed:-}" ]
node farm.js check "$tmp/farm.json" "$(kept)" "$left" ad
xcrun simctl shutdown "$udid"

# the largest iPhone, for the look
udid=$(phone "iPhone 18 Pro Max")
xcrun simctl bootstatus "$udid" -b > /dev/null; xcrun simctl install "$udid" "$app"; put
visit 5-large testVisit
node farm.js check "$tmp/farm.json" "$(kept)" "$left"
echo "PASS"
