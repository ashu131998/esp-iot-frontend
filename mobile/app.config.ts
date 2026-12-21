/**
 * FloorBeat for Android 4.0.0: React Native + Expo (the owner, 2026-12-21: "i want apk to be built in react native,
 * and expo, so update can go OTA ... here i want maximum performance in app"). The same package and signing key as
 * the Kotlin app 3.0.1 (android/), so it installs over it as an update and its alerts ring on through it.
 *
 * Which server: FLOORBEAT_ENV=stage (test builds, stage's test logins) or prod (the default; every release and
 * over-the-air update). Over-the-air updates: Expo's update service (EAS Update) once FLOORBEAT_EAS_PROJECT_ID is
 * set (`npx eas-cli init` prints it); a binary only takes updates made for its own native code (runtimeVersion
 * fingerprint), so an update never reaches a phone it would break.
 */
import fs from 'fs';
import path from 'path';

import type { ConfigContext, ExpoConfig } from 'expo/config';

const ENV = process.env.FLOORBEAT_ENV === 'stage' ? 'stage' : 'prod';
const SERVERS = {
  prod: { apiUrl: 'https://api.floorbeat.in', appUrl: 'https://dashboard.floorbeat.in' },
  stage: { apiUrl: 'https://api-stage.floorbeat.in', appUrl: 'https://dashboard.stage.floorbeat.in' },
} as const;

/** Expo's project for over-the-air updates (EAS Update): @ashu131998/floorbeat, made 2026-12-21 (npx eas-cli init). */
const EAS_PROJECT_ID = process.env.FLOORBEAT_EAS_PROJECT_ID ?? '8134fb60-48f8-411d-aa74-2814181fb4a0';

/** Firebase's file for push (esp-intro/keys/firebase/google-services.json, copied in for a build; never committed). */
const GOOGLE_SERVICES = path.join(__dirname, 'google-services.json');

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'FloorBeat',
  slug: 'floorbeat',
  owner: process.env.FLOORBEAT_EAS_OWNER || undefined,
  scheme: 'floorbeat',
  version: '4.0.0',
  orientation: 'portrait',
  userInterfaceStyle: 'light',
  backgroundColor: '#ffffff',
  runtimeVersion: { policy: 'fingerprint' },
  updates: EAS_PROJECT_ID
    ? {
        url: `https://u.expo.dev/${EAS_PROJECT_ID}`,
        enabled: true,
        // Checked at every start and used from the next one: a start never waits for the network.
        checkAutomatically: 'ON_LOAD',
        fallbackToCacheTimeout: 0,
        // Which updates this build takes: stage builds stage's, releases production's (eas update --channel …).
        requestHeaders: { 'expo-channel-name': ENV === 'stage' ? 'stage' : 'production' },
      }
    : { enabled: false },
  android: {
    // The package every FloorBeat Alerts install has had since 1.0.0: the update installs over 3.0.1.
    package: 'in.floorbeat.alerts',
    versionCode: 5,
    allowBackup: false,
    softwareKeyboardLayoutMode: 'resize',
    predictiveBackGestureEnabled: false,
    googleServicesFile: fs.existsSync(GOOGLE_SERVICES) ? './google-services.json' : undefined,
    permissions: [
      'android.permission.INTERNET',
      'android.permission.ACCESS_NETWORK_STATE',
      'android.permission.POST_NOTIFICATIONS',
      'android.permission.CAMERA',
    ],
    blockedPermissions: [
      'android.permission.RECORD_AUDIO',
      'android.permission.SYSTEM_ALERT_WINDOW',
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
      'android.permission.READ_MEDIA_IMAGES',
      'android.permission.READ_MEDIA_VIDEO',
      'android.permission.READ_MEDIA_AUDIO',
      'android.permission.READ_MEDIA_VISUAL_USER_SELECTED',
    ],
    // Links to the app's address, and to the alerts' old one, open in the app (assetlinks.json on both hosts).
    intentFilters: [
      {
        action: 'VIEW',
        autoVerify: true,
        data: [{ scheme: 'https', host: 'dashboard.floorbeat.in' }],
        category: ['BROWSABLE', 'DEFAULT'],
      },
      {
        action: 'VIEW',
        autoVerify: true,
        data: [{ scheme: 'https', host: 'alerts.floorbeat.in' }],
        category: ['BROWSABLE', 'DEFAULT'],
      },
    ],
  },
  plugins: [
    'expo-router',
    [
      'expo-splash-screen',
      { image: './assets/floorbeat-mark.png', imageWidth: 120, backgroundColor: '#ffffff' },
    ],
    'expo-secure-store',
    'expo-sqlite',
    [
      'expo-font',
      {
        // The website's font (Geist), built into the app: never loaded at a start. Hindi and Gujarati text falls back
        // to the phone's own fonts for those scripts.
        android: {
          fonts: [
            {
              fontFamily: 'Geist',
              fontDefinitions: [
                { path: './assets/fonts/Geist-Regular.ttf', weight: 400 },
                { path: './assets/fonts/Geist-Medium.ttf', weight: 500 },
                { path: './assets/fonts/Geist-SemiBold.ttf', weight: 600 },
                { path: './assets/fonts/Geist-Bold.ttf', weight: 700 },
              ],
            },
            {
              fontFamily: 'GeistMono',
              fontDefinitions: [
                { path: './assets/fonts/GeistMono-Regular.ttf', weight: 400 },
                { path: './assets/fonts/GeistMono-Medium.ttf', weight: 500 },
              ],
            },
          ],
        },
      },
    ],
    'expo-image',
    [
      'expo-camera',
      { cameraPermission: 'FloorBeat takes photos of stock and scans its QR codes.', recordAudioAndroid: false, barcodeScannerEnabled: true },
    ],
    [
      'expo-image-picker',
      { photosPermission: 'FloorBeat adds photos of stock from the phone.', cameraPermission: 'FloorBeat takes photos of stock.', microphonePermission: false },
    ],
    // Phones only (no x86 in the download): 32-bit ARM for the older and cheaper phones, 64-bit for the rest.
    [
      'expo-build-properties',
      {
        android: {
          buildArchs: ['armeabi-v7a', 'arm64-v8a'],
          // The download is ~half as big with the native libraries compressed in the APK (the app is downloaded on
          // factory phones' mobile data); Android unpacks them once at install.
          useLegacyPackaging: true,
        },
      },
    ],
    './plugins/with-floorbeat-android.js',
  ],
  experiments: {
    typedRoutes: true,
    reactCompiler: true,
  },
  extra: {
    env: ENV,
    ...SERVERS[ENV],
    ...(EAS_PROJECT_ID ? { eas: { projectId: EAS_PROJECT_ID } } : {}),
  },
});
