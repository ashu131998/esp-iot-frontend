/**
 * Metro for the FloorBeat app. The app shares the website's pure rules, types and words (the repo's src/lib, as
 * `@/lib/…`, tsconfig.json paths), so a figure or a word is decided in one place for the phone, the iPhone web app
 * and the computer. Only files without React or browser code are shared; React itself always comes from this app's
 * own node_modules, never the website's (two Reacts in one app break it).
 */
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const projectRoot = __dirname;
const webSrc = path.resolve(projectRoot, '..', 'src');

const config = getDefaultConfig(projectRoot);

config.watchFolders = [...(config.watchFolders ?? []), webSrc];
// A shared website file's packages come from this app's node_modules (the website's own are not watched).
config.resolver.nodeModulesPaths = [path.join(projectRoot, 'node_modules')];

/** Packages that must be this app's own copy, whoever imports them. */
const OWN = ['react', 'react-native', '@tanstack/react-query', 'expo', 'expo-router'];
const fromApp = path.join(projectRoot, 'package.json');

config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (OWN.some((name) => moduleName === name || moduleName.startsWith(`${name}/`))) {
    return context.resolveRequest({ ...context, originModulePath: fromApp }, moduleName, platform);
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
