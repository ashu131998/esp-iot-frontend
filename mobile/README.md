# FloorBeat for Android 4.0 (React Native + Expo)

The FloorBeat app, rebuilt in React Native with Expo (the owner, 2026-12-21: "i want apk to be built in react native,
and expo, so update can go OTA … here i want maximum performance in app"). It replaces the Kotlin app in `../android`
(3.0.1) as an update of it: the same package (`in.floorbeat.alerts`), the same signing key, a higher version code. So it
installs over 3.0.1, the alerts ring on through the update, and the home-screen icon stays (`in.floorbeat.alerts.LauncherActivity`).

## What the app draws itself, and what stays the website's

Every screen opened in a normal working day is the app's own (native); set-up screens an admin opens a few times a
month, and our staff's views, stay the website's pages in the app's web view.

| App | Native (4.0.0) | Web view |
| --- | --- | --- |
| Start | language, sign-in (WhatsApp code or email + password, factory choice), notifications + battery set-up, home tiles, plant cards, Overall | password reset, Devices |
| Alerts | inbox, an alert (answer, stop reason, picture, live view), Stop summary, Settings (ringing hours…) | the factory's alert settings (admins: `/w/inbox/settings`) |
| Dashboard, Stock, Team | — (next: over-the-air updates move them to native, one app at a time) | all their pages |

`src/lib/links.ts` (`isNativePage`) is the list; a page moves to native by adding its screen under `src/app/(app)` and
its address there. Links between the two go both ways: the web view hands a tap on a native page back to the app
(`src/lib/web-bridge.ts`), and the app opens any other page in the web view (`src/app/(app)/[...web].tsx`).

## How it is put together

- **Routes**: `src/app` (expo-router). Signed out, only `sign-in`; signed in, the `(app)` group.
- **The API, straight**: `src/lib/api.ts` calls api.floorbeat.in with the session's token (`src/lib/session-core.ts`:
  a 15-minute access token in memory, the refresh token in the phone's keystore, one trade at a time since the API
  rotates it). No trip through the website's Worker.
- **Instant screens**: every answer is kept on the phone (`src/lib/query.ts`) and read back before the first frame.
- **The website's own rules and words**: shared files from the repo's `src/lib` (`@/lib/…`), so a figure or a word is
  decided once. Only pure files: `src/__tests__/shared-imports.test.ts` fails on one that imports a package the app
  lacks or browser code. App-only words: `src/lib/app-messages.ts` and `src/lib/messages/`.
- **Push stays native** (`modules/floorbeat-native`, Kotlin package `floorbeat.phone`): 3.0.1's Firebase service,
  channels, sounds and words, moved as they were, so an alert never waits for JavaScript. The JavaScript registers the
  phone's Firebase id with the server (`src/lib/push.ts`).
- **The web view's own session**: the app never shares its tokens with the website; a one-time pass
  (`POST /v1/auth/switch` → `/api/auth/handoff`) signs the web view in (`src/lib/web-session.ts`).
- **The update from 3.0.1** (`src/lib/adopt.ts`): its web view's language and session carry over, so nobody signs in
  or chooses a language again.
- **Test builds never reach production**: a debug build always talks to stage (`src/lib/config.ts`).

## Running it

Needs Node (the repo's `.nvmrc`), Android Studio's JDK and the Android SDK (with the NDK, which Gradle downloads).

```sh
cd mobile
npm ci
npx expo prebuild --platform android --clean      # android/ is generated, never edited by hand
echo "sdk.dir=$HOME/Library/Android/sdk" > android/local.properties
cp ~/esp-intro/keys/firebase/google-services.json .   # push (never committed)
FLOORBEAT_ENV=stage npx expo start                 # the JavaScript, for a debug build
cd android && ./gradlew assembleDebug -PreactNativeArchitectures=arm64-v8a   # an Apple Mac's emulator is arm64
```

Tests: `npx tsc --noEmit && npx jest` (CI: `.github/workflows/mobile.yml`). A push can be handed to a debug build
as Firebase would: `adb shell am broadcast -a floorbeat.alerts.DEBUG_PUSH -p in.floorbeat.alerts --es notification_id … --es title … --es severity HIGH --es url /alerts/…`.

## Releasing a new APK (only when native code changes)

1. Raise `android.versionCode` (by one) and `version` in `app.config.ts`.
2. `keystore.properties` beside this file (the same as `../android/keystore.properties`: the key in
   `esp-intro/keys/android/`; never committed) and `google-services.json`. A release without the key fails on purpose.
3. `npx expo prebuild --platform android --clean`, then `cd android && ./gradlew assembleRelease bundleRelease`
   (production: no `FLOORBEAT_ENV`).
4. The download (floorbeat.in/downloads/floorbeat.apk) is served from the R2 bucket `floorbeat-downloads` (an APK of
   35 MB is over the 25 MiB a Worker's static file may be): upload it under its version's name, then point the alias at
   it in `../marketing/src/downloads.ts` (`CURRENT_APK`) and push:
   `cd ../marketing && npx wrangler r2 object put floorbeat-downloads/floorbeat-<version>.apk --file … --content-type application/vnd.android.package-archive --remote`.
   Every release stays there by its own name (floorbeat.in/downloads/floorbeat-4.0.0.apk). Keep the `.apk` and `.aab`
   with the key in `esp-intro/keys/android/releases/`.

## Over-the-air updates (everything that is JavaScript)

Expo's update service (EAS Update, free up to 1,000 phones a month), project `@ashu131998/floorbeat`
(`8134fb60-48f8-411d-aa74-2814181fb4a0`, in `app.config.ts`). The Expo account must be signed in on the computer
(`npx eas-cli login`). Two channels, one per server: a release build takes `production`, a stage build `stage`.

```sh
# stage builds (test phones)
FLOORBEAT_ENV=stage npx eas-cli@latest update --channel stage --platform android --environment preview --message "…"
# every FloorBeat phone
npx eas-cli@latest update --channel production --platform android --environment production --message "…"
```

A phone checks at every start and runs a new update from the next start (a start never waits for the network).
It takes only updates made for its own native code (`runtimeVersion: fingerprint`): after a change to native code
(a new package with Android code, app.config.ts) an update reaches only the new APK's phones. Settings shows what a
phone runs: "FloorBeat 4.0.0 · 01a29733, 21 Dec" (the update) or "FloorBeat 4.0.0" (the code the APK came with).
Tried end to end on 2026-12-21 (stage).
