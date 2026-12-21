/**
 * Which app this phone runs, for Settings and support: the version, and the over-the-air update on top of it
 * ("4.0.0 · update 3f2a1c9b, 21 Dec"), or "built in" when it runs the code the APK came with.
 */
import * as Updates from 'expo-updates';

import { APP_VERSION } from './config';

export interface AppBuild {
  version: string;
  /** The update's first 8 characters; null when running the built-in code. */
  update: string | null;
  /** When the update was published. */
  updatedAt: Date | null;
  channel: string | null;
}

export function appBuild(): AppBuild {
  const embedded = !Updates.isEnabled || Updates.isEmbeddedLaunch || !Updates.updateId;
  return {
    version: APP_VERSION,
    update: embedded ? null : (Updates.updateId ?? '').slice(0, 8),
    updatedAt: embedded ? null : Updates.createdAt,
    channel: Updates.channel ?? null,
  };
}
