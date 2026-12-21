/**
 * Which FloorBeat the app talks to: its API, which the app calls straight (never through the website), and the
 * website's app address, whose pages the web view shows.
 *
 * A test build (a debug build, __DEV__) always talks to stage, whatever it was built with: a test can never reach
 * production (2026-12-21: a debug build had been built with production's address and its sign-in went there). A
 * release talks to the one it was built for (app.config.ts `extra`, FLOORBEAT_ENV at build time; production unless
 * told otherwise).
 */
import Constants from 'expo-constants';

type Extra = { env?: string; apiUrl?: string; appUrl?: string };
const extra = (Constants.expoConfig?.extra ?? {}) as Extra;

const STAGE = { apiUrl: 'https://api-stage.floorbeat.in', appUrl: 'https://dashboard.stage.floorbeat.in' };
const PROD = { apiUrl: 'https://api.floorbeat.in', appUrl: 'https://dashboard.floorbeat.in' };

export const ENV: 'prod' | 'stage' = __DEV__ || extra.env === 'stage' ? 'stage' : 'prod';

const server = ENV === 'stage' ? STAGE : { apiUrl: extra.apiUrl ?? PROD.apiUrl, appUrl: extra.appUrl ?? PROD.appUrl };

export const API_URL = server.apiUrl.replace(/\/+$/, '');
export const APP_URL = server.appUrl.replace(/\/+$/, '');

/** The app's version as people see it ("4.0.0"). */
export const APP_VERSION = Constants.expoConfig?.version ?? '';
