#!/bin/bash
# Makes the iPhone app with the whole public game inside. Needs a Mac with Xcode 27, Node 24 and Python 3; .github/workflows/iphone.yml runs it on GitHub's Macs. See README.md
#   app/build_ios.sh sim      out/Everacre-sim.app, for the iPhone simulator
#   app/build_ios.sh archive  out/Everacre.xcarchive, for a real iPhone, not signed yet
#   app/build_ios.sh upload   the same, then signs it and sends it to App Store Connect (TestFlight)
# Ads are Google's public test ads unless FJ_ADMOB_APP and FJ_AD_UNIT hold our own two AdMob ids. The simulator always gets test ads (app/plugins/fj-ads)
set -euo pipefail
cd "$(dirname "$0")"
kind="${1:-sim}"
case "$kind" in sim|archive|upload) ;; *) echo "build_ios.sh: sim, archive or upload" >&2; exit 1;; esac
if [ "$kind" = upload ]; then : "${FJ_APPLE_TEAM:?}" "${FJ_APPLE_KEY_ID:?}" "${FJ_APPLE_ISSUER:?}" "${FJ_APPLE_KEY_FILE:?the path of the .p8 file}"; fi
# the number Apple compares: minutes since 2026 began, as in build_app.sh
stamp=$(date -u +%Y%m%d%H%M%S)
code=$(( ($(date -u +%s) - 1767225600) / 60 ))
version=$(node -p "require('./package.json').version")
case "${FJ_ADMOB_APP:+app}${FJ_AD_UNIT:+unit}" in ""|appunit) ;; *) echo "build_ios.sh: set both FJ_ADMOB_APP and FJ_AD_UNIT, or neither" >&2; exit 1;; esac
./sync.sh ios "$stamp" "$version ($code)"
mkdir -p out
build=(xcodebuild -project ios/App/App.xcodeproj -scheme App -derivedDataPath ios/build -quiet "CURRENT_PROJECT_VERSION=$code" "MARKETING_VERSION=$version" CODE_SIGNING_ALLOWED=NO "FJ_ADMOB_APP=${FJ_ADMOB_APP:-ca-app-pub-3940256099942544~1458002511}" "FJ_AD_UNIT=${FJ_AD_UNIT:-}")
if [ "$kind" = sim ]; then
  "${build[@]}" -configuration Release -destination 'generic/platform=iOS Simulator' build
  rm -rf out/Everacre-sim.app; cp -R ios/build/Build/Products/Release-iphonesimulator/App.app out/Everacre-sim.app
else
  rm -rf out/Everacre.xcarchive
  "${build[@]}" -configuration Release -destination 'generic/platform=iOS' -archivePath out/Everacre.xcarchive archive
fi
if [ "$kind" = upload ]; then
  # Apple makes and keeps the signing certificate; nothing but the App Store Connect key is needed here
  cat > ios/build/export.plist <<P
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>method</key><string>app-store-connect</string>
<key>destination</key><string>upload</string>
<key>signingStyle</key><string>automatic</string>
<key>teamID</key><string>$FJ_APPLE_TEAM</string>
<key>manageAppVersionAndBuildNumber</key><false/>
</dict></plist>
P
  xcodebuild -exportArchive -archivePath out/Everacre.xcarchive -exportOptionsPlist ios/build/export.plist -exportPath out/upload \
    -allowProvisioningUpdates -authenticationKeyPath "$FJ_APPLE_KEY_FILE" -authenticationKeyID "$FJ_APPLE_KEY_ID" -authenticationKeyIssuerID "$FJ_APPLE_ISSUER"
fi
echo "iPhone app ($kind): version $version ($code), game build $stamp"
