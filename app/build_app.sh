#!/bin/bash
# Makes the Android app with the whole public game inside. See README.md
#   app/build_app.sh test     out/FarmerJack-Test.apk, to install on a phone
#   app/build_app.sh store    out/FarmerJack-store.aab, for Google Play
#   app/build_app.sh debug    out/FarmerJack-Debug.apk, to look inside with chrome://inspect
# Needs Node 24, Java 21 and the Android SDK (ANDROID_HOME).
set -euo pipefail
cd "$(dirname "$0")"
kind="${1:-test}"
case "$kind" in
  test) task=assembleTrial made=apk/trial/app-trial.apk name=FarmerJack-Test.apk;;
  store) task=bundleRelease made=bundle/release/app-release.aab name=FarmerJack-store.aab;;
  debug) task=assembleDebug made=apk/debug/app-debug.apk name=FarmerJack-Debug.apk;;
  *) echo "build_app.sh: test, store or debug" >&2; exit 1;;
esac
# the number Android compares: minutes since 2026 began, so a later build always counts as newer
stamp=$(date -u +%Y%m%d%H%M%S)
code=$(( ($(date -u +%s) - 1767225600) / 60 ))
version=$(node -p "require('./package.json').version")

rm -rf www
python3 ../build.py --verify
python3 ../build.py --export www --stamp "$stamp"
cat licenses-app.txt >> www/licenses.txt
[ -d node_modules ] || npm ci --no-audit --no-fund
npx cap sync android
mkdir -p out
(cd android && ./gradlew --console=plain -q "$task" -PfjCode="$code" -PfjName="$version")
cp "android/app/build/outputs/$made" "out/$name"
if [ "$kind" = store ] && [ -z "${FJ_STORE_KEYSTORE:-}" ]; then echo "NOT SIGNED: set FJ_STORE_KEYSTORE to sign it"; fi
echo "app/out/$name  version $version ($code), game build $stamp"
