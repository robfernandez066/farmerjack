# FarmerJack for Android

The whole public game inside an Android app (Capacitor 9). It starts and plays without a connection and asks no server for anything.
The website build is not touched by anything in this folder.

## Build

Needs Node 24, Java 21, Python 3 and the Android SDK (`ANDROID_HOME`, platform 37 and build tools 36 or later).

| Command | Makes | For |
|---|---|---|
| `app/build_app.sh test` | `app/out/FarmerJack-Test.apk` | installing on a phone by hand |
| `app/build_app.sh store` | `app/out/FarmerJack-store.aab` | Google Play |
| `app/build_app.sh debug` | `app/out/FarmerJack-Debug.apk` | a developer who wants to look inside with chrome://inspect |

Each one runs `build.py --verify` and `build.py --export` first, so the app holds the public build: no Dev menus, no test store, no ads.
The version players see is `version` in `package.json`. The number Android compares is made from the time of the build, so a later build always installs over an earlier one.

The test app is built like the store app (not debuggable, no cleartext, no remote address). It only has another id, `com.farmerjack.game.test`, and another
name, so it installs beside any other FarmerJack and keeps its own farm.

## Signing keys

Never in the repository. The script reads them from the environment:

- test app: `FJ_TEST_KEYSTORE`, `FJ_TEST_KEYSTORE_PASS`, `FJ_TEST_KEY_ALIAS`. Without them it uses this computer's debug key. An app signed with another key does
  not install over the first one, so use the same key every time.
- store: `FJ_STORE_KEYSTORE`, `FJ_STORE_KEYSTORE_PASS`, `FJ_STORE_KEY_ALIAS`, and `FJ_STORE_KEY_PASS` if it differs. Without them the .aab is not signed and Google Play refuses it.

The id `com.farmerjack.game` can't change any more after the first upload to Google Play.

## What the app does besides showing the game

- **Back** closes the open window, then goes from the pond, woods or mine to the farm, and on the farm puts the app in the background. The rules are in `src/js/11c_back.js`.
- **Background**: the page is hidden, so the game saves and goes silent by itself (`12_boot.js`, `02_sound.js`).
- **Page stopped by Android** to free memory: the game opens again from the saved farm (`MainActivity.java`).
- **Farms** are kept in the app's own storage. A farm from the website comes over with Settings > Move my farm. Android's own backup copies the farm, and only the farm,
  to the player's Google account when the player has backup on (`res/xml/backup.xml`).
- **Updates** come as a new version of the app, never from the website.
