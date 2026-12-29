#!/bin/bash
# Plays out/Everacre-sim.app (build_ios.sh sim) in iPhone simulators. Needs xcodegen. Pictures: app/out/shots
#   run.sh play   new farm, level 24 farm, opened again, largest iPhone
#   run.sh ad     a real test ad from Google, closed, and its reward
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
visit() { # name, test, seconds; a visit that hangs is stopped after 8 minutes or those seconds, so the log and the pictures still come
  echo "== $1"; rm -f "$left"
  TEST_RUNNER_LEFT="$left" TEST_RUNNER_SHOTS="$shots" TEST_RUNNER_VISIT="$1" perl -e 'alarm shift; exec @ARGV' "${3:-480}" xcodebuild test-without-building -quiet -xctestrun "$tests" -destination "id=$udid" -only-testing "PlayTest/PlayTest/$2"
}
files() { xcrun simctl get_app_container "$udid" $id data; }
kept() { echo "$(files)/Library/Application Support/farm.json"; }
# made fresh each time: after a few minutes "Welcome back" would open over the field
put() { node farm.js make "$@" > "$tmp/farm.json"; mkdir -p "$(dirname "$(kept)")"; cp "$tmp/farm.json" "$(kept)"; }

# one simulator at a time: two make a small Mac too slow
xcrun simctl shutdown all; udid=$(phone "iPhone 17e")
xcrun simctl bootstatus "$udid" -b > /dev/null
if [ "$what" != shop ]; then build PlayTest; fi
if [ "$what" = play ]; then
cp -R "$app" "$tmp/App.app"; app="$tmp/App.app"; node start.js probe "$app/public/index.html"
trap '[ $? = 0 ] || { echo "== How the last start went"; node start.js tell "$(files)"; } || true' EXIT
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

elif [ "$what" = ad ]; then
{ xcrun simctl uninstall "$udid" $id || true; }; xcrun simctl install "$udid" "$app"; put tired
visit 5-ad testAd 780
node farm.js check "$tmp/farm.json" "$(kept)" "$left" ad

else
# buying: the test runs inside the app
build ShopTest -configuration Release CODE_SIGNING_ALLOWED=NO FJ_ADMOB_APP=ca-app-pub-3940256099942544~1458002511 # Google's test ads
{ xcrun simctl uninstall "$udid" $id || true; }; xcrun simctl install "$udid" "$app"; put shop
# what Apple's store said, for a reader of the log. Listened to from the start: searching the simulator's old log can take very long
perl -e 'alarm 1200; exec @ARGV' xcrun simctl spawn "$udid" log stream --style compact --predicate '(process == "App" OR process CONTAINS "storekit") AND (subsystem CONTAINS[c] "storekit" OR eventMessage CONTAINS "NativePurchases")' > "$tmp/store.log" 2>&1 < /dev/null &
listener=$!
# also as notes on the job: they can be read while it runs, and stay when GitHub loses the log
note() { echo "== $1"; cat "$2"; printf '::notice title=%s::' "$1"; tail -c 3000 "$2" | iconv -c -f UTF-8 -t UTF-8 | tr -d '\r' | sed 's/%/%25/g' | awk '{ printf "%s%%0A", $0 }'; echo; } # iconv: a letter cut in half would stop the rest
finish() {
  kill $listener 2> /dev/null || true; touch "$tmp/said" "$tmp/xcode.log"
  grep -vE 'warning|IDE[A-Z]' "$tmp/xcode.log" | cut -c1-400 | tail -60 > "$tmp/xcode.txt" || true
  grep -E ' E |product|urchase' "$tmp/store.log" | cut -c1-300 | tail -120 > "$tmp/store.txt" || true
  note "The test said" "$tmp/said" || true; note "Xcode said" "$tmp/xcode.txt" || true; note "The store said" "$tmp/store.txt" || true
}
trap finish EXIT
echo "== 6-shop"
for test in testPrepare:300 testBuyAndRefund:1200 testFailAndWait:480; do # seconds; with the build, less than the step's own limit
  TEST_RUNNER_OUT="$tmp" TEST_RUNNER_SHOTS="$shots" perl -e 'alarm shift; exec @ARGV' ${test#*:} xcodebuild test-without-building -quiet -parallel-testing-enabled NO -xctestrun "$tests" -destination "id=$udid" -only-testing "ShopTest/ShopTest/${test%:*}" >> "$tmp/xcode.log" 2>&1
done
grep -q ' PASS$' "$tmp/said"; grep -q ' PASS 2$' "$tmp/said"
fi
echo "PASS $what"
