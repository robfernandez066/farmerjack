# Everacre for Android and iPhone

The whole public game inside an app (Capacitor 9). It starts and plays without a connection. The only server it ever asks is Google's, for the ads (below).
The website build is not touched by anything in this folder.

## Build for Android

Needs Node 24, Java 21, Python 3 and the Android SDK (`ANDROID_HOME`, platform 37 and build tools 36 or later).

| Command | Makes | For |
|---|---|---|
| `app/build_app.sh test` | `app/out/FarmerJack-Test.apk` | installing on a phone by hand |
| `app/build_app.sh store` | `app/out/FarmerJack-store.aab` | Google Play |
| `app/build_app.sh check` | `app/out/Everacre-check.apk` | `android-check/play.js` only: the test app, opened up for a script |
| `app/build_app.sh debug` | `app/out/FarmerJack-Debug.apk` | a developer who wants to look inside with chrome://inspect |

Each one runs `build.py --verify` and `build.py --export` first, so the app holds the public build: no Dev menus, no test store, no stand-in ads.
The version players see is `version` in `package.json`. The number Android compares is made from the time of the build, so a later build always installs over an earlier one. Settings shows both, such as `Version 0.9.0 (527188)`: the number in brackets is the one in Play Console and TestFlight.

The test app is built like the store app (not debuggable, no cleartext, no remote address). It only has another
name, Everacre Test, and another id, `com.farmerjack.game.test`, so it installs beside the store app and keeps its own farm. That id is from before the game was called
Everacre and stays: a test app with a new id would not install over the old one.

## Signing keys

Never in the repository. The script reads them from the environment:

- test app: `FJ_TEST_KEYSTORE`, `FJ_TEST_KEYSTORE_PASS`, `FJ_TEST_KEY_ALIAS`. Without them it uses this computer's debug key. An app signed with another key does
  not install over the first one, so use the same key every time.
- store: `FJ_STORE_KEYSTORE`, `FJ_STORE_KEYSTORE_PASS`, `FJ_STORE_KEY_ALIAS`, and `FJ_STORE_KEY_PASS` if it differs. Without them the .aab is not signed and Google Play refuses it.
- on GitHub (`.github/workflows/android-store.yml`, started by hand): the upload key and the signed .aab are in the draft release `android-store`, which only people with write
  access see. The key is locked with the repository secret `FJ_UPLOAD_PASSWORD`; Rob has a copy of both. Google Play holds the key that signs what players get, and can replace a lost upload key.

The id on Google Play is `com.everacres`, because the app in our Play Console was made with it (`applicationId` in `android/app/build.gradle`). The code and the iPhone app keep `com.everacre.game`, and so do the ids of the paid products. The name under the icon is Everacre, the Google Play name Everacre: Cozy Farming. The id can't change any more after the first upload to Google Play.

## What the Android app does besides showing the game

- **Back** closes the open window, then goes from the pond, woods or mine to the farm, and on the farm puts the app in the background. The rules are in `src/js/11c_back.js`.
- **Background**: the page is hidden, so the game saves and goes silent by itself (`12_boot.js`, `02_sound.js`).
- **Page stopped by Android** to free memory: the game opens again from the saved farm (`MainActivity.java`).
- **Farms** are kept in the app's own storage. A farm from the website comes over with Settings > Move my farm. Android's own backup copies the farm, and only the farm,
  to the player's Google account when the player has backup on (`res/xml/backup.xml`).
- **Purchases** go through `@capgo/native-purchases` to Google Play, with the same eight product ids as on iPhone. The nail pouch is a consumable, the rest are not. Google's own rules
  (a purchase still to be paid, a refund, buying the pouch again) are at the top of `src/js/03c_store.js` and tested against a pretend Google in `sim/test/app-store.test.js`.
  An app that did not come from Google Play, such as the test app, gets no prices, so nothing can be bought in it.
- **Updates** come as a new version of the app, never from the website.

## Check on Android

`.github/workflows/android.yml` builds the app and plays it in an Android emulator on GitHub's machines whenever the app's files change: a new farm in airplane mode, a level 24 farm,
Back, away and back with the sound and the save, closed and opened again, Google's test ad and its reward. On a computer with a phone or emulator connected:
`app/build_app.sh check && node app/android-check/play.js` (needs adb and Playwright). It replaces the test app on that phone and its farm. On GitHub it runs through `run.sh`, which starts the emulator, and once more if the emulator itself dies (`ROUND 2` in the log).

## iPhone

iPhone only, upright, iOS 16.4 or later. It needs a Mac with Xcode 27, and `.github/workflows/iphone.yml` runs everything on GitHub's Macs, so nobody here has to own one.

| Command | Makes | For |
|---|---|---|
| `app/build_ios.sh sim` | `app/out/Everacre-sim.app` | the iPhone simulator |
| `app/ios-check/run.sh play`, `ad` or `shop` | `app/out/shots/*.png` | plays that app: a new farm, a level 24 farm, away and back, closed and opened again; or Google's test ad and its reward; or buying and a refund with Apple's test store |
| `app/build_ios.sh archive` | `app/out/Everacre.xcarchive` | checks that it builds for a real iPhone; not signed |
| `app/build_ios.sh upload` | a new version in TestFlight | needs the Apple developer account; run it as Actions > "iphone app" > Run workflow > upload |

- **Clear of the clock**: the page stands between the clock and the home bar (`ios/App/App/App.swift`).
- **Vibration** and **a second copy of the farm** are in `ios/App/App/GameViewController.swift`. iOS may clear a page's storage when the iPhone is full; the farm is also kept as a
  file in the app and comes back from there when that storage is empty.
- **Farms** can be moved with Settings > Move my farm. The iPhone's own iCloud backup includes the app's files.
- **Pictures** from Vivi's picture mode go through the iPhone's share sheet. "Save Image" there needs the photo text in `Info.plist`.
- **Purchases** go through `@capgo/native-purchases`, which talks only to Apple; the game's side is `src/js/03c_store.js`. Apple's test store for the simulator is
  `ios-check/store/Everacre.storekit`. Android uses the same plugin (below).
- **Uploading** reads the App Store Connect key from the repository's secrets (names at the top of `iphone.yml`). Apple keeps the signing certificate. Keys never go into the repository.
- The id is `com.everacre.game`, the name under the icon Everacre, the App Store name Everacre: Cozy Farming. The id can't change any more after the first upload to App Store Connect.

## Ads

`plugins/fj-ads` is our own small part around Google's AdMob: rewarded ads and nothing else, so no banner or ad that opens by itself can ever appear. The game's side is `src/js/03d_ads.js`. The iPhone's half is in Swift, Android's in Java, with the same four calls.

- **When**: Google is asked for nothing before a player taps "Watch ad" for the first time. A farm with Ad-skip never asks.
- **Privacy**: every ad is asked for without personalization, with restricted data processing and a "general audiences" limit. The app does not ask for Apple's tracking permission
  and doesn't use the advertising id. Where the law wants a privacy question (Europe, the UK, Switzerland), Google's form opens after that first tap, and Settings keeps an "Ad privacy" button.
- **Test ads** are in every build, and always in the simulator and the Android test app. On iPhone, real ads need the repository variables `ADMOB_APP_ID` and `ADMOB_AD_UNIT` and the "real_ads" box when starting the upload.
  On Android they need `FJ_ANDROID_ADMOB_APP` and `FJ_ANDROID_AD_UNIT` for `build_app.sh store`: Android has two ids of its own in AdMob.
  These ids are not secret. Tapping your own real ads can get the AdMob account closed, so testers get builds with test ads.
- **Android** uses Google's current kit (GMA Next-Gen) and leaves the advertising id permission out (`plugins/fj-ads/android/src/main/AndroidManifest.xml`).
- `GADApplicationIdentifier` in `Info.plist` must never be empty: the app stops at the start without it.
