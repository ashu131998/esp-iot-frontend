/**
 * What the generated Android project (npx expo prebuild) needs to be an update of the FloorBeat app 3.0.1 that
 * phones already have (android/ in this repo, Kotlin):
 *
 * - The launcher entry keeps the name it has had since 1.0.0, in.floorbeat.alerts.LauncherActivity (an alias of
 *   the main screen), so an icon a worker put on the home screen survives the update.
 * - The icon is 3.0.1's own (plugins/android-res: the adaptive icon, its vector drawables and the older phones'
 *   PNGs), in place of the ones prebuild makes.
 * - A release is signed with FloorBeat's key, the one every earlier version was signed with, or phones refuse the
 *   update: keystore.properties beside this app (never committed; esp-intro/keys/android/README.md), written as for
 *   3.0.1 (storeFile, storePassword, keyAlias, keyPassword). A release built without it fails, never signed with
 *   the debug key.
 */
const fs = require('fs');
const path = require('path');
const { withAndroidManifest, withAppBuildGradle, withDangerousMod } = require('expo/config-plugins');

const ALIAS = 'in.floorbeat.alerts.LauncherActivity';
const RES = path.join(__dirname, 'android-res');

function isLauncher(filter) {
  const actions = (filter.action ?? []).map((a) => a.$['android:name']);
  const categories = (filter.category ?? []).map((c) => c.$['android:name']);
  return actions.includes('android.intent.action.MAIN') && categories.includes('android.intent.category.LAUNCHER');
}

function withLauncherAlias(config) {
  return withAndroidManifest(config, (cfg) => {
    const app = cfg.modResults.manifest.application[0];
    const main = (app.activity ?? []).find((a) => a.$['android:name'] === '.MainActivity');
    if (!main) throw new Error('with-floorbeat-android: no .MainActivity in the manifest');
    // The main screen keeps its links; the launcher entry moves to the alias.
    main['intent-filter'] = (main['intent-filter'] ?? []).filter((f) => !isLauncher(f));
    app['activity-alias'] = (app['activity-alias'] ?? []).filter((a) => a.$['android:name'] !== ALIAS);
    app['activity-alias'].push({
      $: { 'android:name': ALIAS, 'android:exported': 'true', 'android:targetActivity': '.MainActivity' },
      'intent-filter': [{
        action: [{ $: { 'android:name': 'android.intent.action.MAIN' } }],
        category: [{ $: { 'android:name': 'android.intent.category.LAUNCHER' } }],
      }],
    });
    app.$['android:icon'] = '@mipmap/ic_launcher';
    app.$['android:roundIcon'] = '@mipmap/ic_launcher_round';
    return cfg;
  });
}

function copyDir(from, to) {
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const src = path.join(from, entry.name);
    const dst = path.join(to, entry.name);
    if (entry.isDirectory()) {
      fs.mkdirSync(dst, { recursive: true });
      copyDir(src, dst);
    } else {
      fs.copyFileSync(src, dst);
    }
  }
}

function withLauncherIcon(config) {
  return withDangerousMod(config, ['android', async (cfg) => {
    const res = path.join(cfg.modRequest.platformProjectRoot, 'app/src/main/res');
    // Prebuild's own launcher images (any format) go, so ours are the only ic_launcher*.
    for (const dir of fs.readdirSync(res)) {
      if (!dir.startsWith('mipmap')) continue;
      for (const file of fs.readdirSync(path.join(res, dir))) {
        if (file.startsWith('ic_launcher')) fs.rmSync(path.join(res, dir, file));
      }
    }
    copyDir(RES, res);
    return cfg;
  }]);
}

const SIGNING = `
// FloorBeat (plugins/with-floorbeat-android.js): a release is signed with FloorBeat's key, never the debug one.
def floorbeatKeystore = rootProject.file('../keystore.properties')
if (floorbeatKeystore.exists()) {
    def floorbeatKey = new Properties()
    floorbeatKeystore.withInputStream { floorbeatKey.load(it) }
    android.signingConfigs.create('floorbeat') {
        storeFile file(floorbeatKey.getProperty('storeFile'))
        storePassword floorbeatKey.getProperty('storePassword')
        keyAlias floorbeatKey.getProperty('keyAlias')
        keyPassword floorbeatKey.getProperty('keyPassword')
    }
    android.buildTypes.release.signingConfig android.signingConfigs.floorbeat
} else {
    gradle.taskGraph.whenReady { graph ->
        if (graph.allTasks.any { it.name.toLowerCase().contains('release') && (it.name.startsWith('assemble') || it.name.startsWith('bundle')) }) {
            throw new GradleException('No keystore.properties beside the app (mobile/): a release must be signed with FloorBeat\\'s key.')
        }
    }
}
`;

function withReleaseSigning(config) {
  return withAppBuildGradle(config, (cfg) => {
    if (!cfg.modResults.contents.includes('floorbeatKeystore')) cfg.modResults.contents += SIGNING;
    return cfg;
  });
}

module.exports = function withFloorBeatAndroid(config) {
  return withReleaseSigning(withLauncherIcon(withLauncherAlias(config)));
};
