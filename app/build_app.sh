#!/bin/bash
# Makes the Android app with the whole public game inside. See README.md
#   app/build_app.sh test     out/FarmerJack-Test.apk, to install on a phone
#   app/build_app.sh store    out/FarmerJack-store.aab, for Google Play
#   app/build_app.sh debug    out/FarmerJack-Debug.apk, to look inside with chrome://inspect
#   app/build_app.sh check    out/Everacre-check.apk, for android-check/play.js only: the test app, opened up so that a script can look inside
# Ads are Google's public test ads. Only the store build can have real ones: FJ_ANDROID_ADMOB_APP and FJ_ANDROID_AD_UNIT hold our own two AdMob ids
# Needs Node 24, Java 21 and the Android SDK (ANDROID_HOME).
set -euo pipefail
cd "$(dirname "$0")"
kind="${1:-test}"
case "$kind" in
  test) task=assembleTrial made=apk/trial/app-trial.apk name=FarmerJack-Test.apk;;
  store) task=bundleRelease made=bundle/release/app-release.aab name=FarmerJack-store.aab;;
  debug) task=assembleDebug made=apk/debug/app-debug.apk name=FarmerJack-Debug.apk;;
  check) task=assembleTrial made=apk/trial/app-trial.apk name=Everacre-check.apk;;
  *) echo "build_app.sh: test, store, debug or check" >&2; exit 1;;
esac
ads=()
case "${FJ_ANDROID_ADMOB_APP:+app}${FJ_ANDROID_AD_UNIT:+unit}" in
  "") ;;
  appunit) if [ "$kind" = store ]; then ads=("-PfjAdmobApp=$FJ_ANDROID_ADMOB_APP" "-PfjAdUnit=$FJ_ANDROID_AD_UNIT"); fi;;
  *) echo "build_app.sh: set both FJ_ANDROID_ADMOB_APP and FJ_ANDROID_AD_UNIT, or neither" >&2; exit 1;;
esac
# the number Android compares: minutes since 2026 began, so a later build always counts as newer
stamp=$(date -u +%Y%m%d%H%M%S)
code=$(( ($(date -u +%s) - 1767225600) / 60 ))
version=$(node -p "require('./package.json').version")

./sync.sh android "$stamp" "$version ($code)"
if [ "$kind" = check ]; then node android-check/open.js; fi
mkdir -p out
(cd android && ./gradlew --console=plain -q "$task" -PfjCode="$code" -PfjName="$version" ${ads[@]+"${ads[@]}"})
cp "android/app/build/outputs/$made" "out/$name"
if [ "$kind" = store ] && [ -z "${FJ_STORE_KEYSTORE:-}" ]; then echo "NOT SIGNED: set FJ_STORE_KEYSTORE to sign it"; fi
echo "app/out/$name  version $version ($code), game build $stamp"
