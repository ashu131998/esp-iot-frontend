import { NativeModule, requireNativeModule } from 'expo';

import type { FloorBeatNativeModuleEvents, NotificationsState, PhoneHello } from './FloorBeatNative.types';

declare class FloorBeatNativeModule extends NativeModule<FloorBeatNativeModuleEvents> {
  hello(): PhoneHello;
  notificationsState(): NotificationsState;
  markNotificationsAsked(): void;
  openNotificationSettings(): boolean;
  openBatterySettings(): boolean;
  openAutostartSettings(): boolean;
  /** This phone's Firebase installation id ("" when push is not set up in this build). */
  installation(): Promise<string>;
  setLanguage(locale: string): void;
  /** The alerts pushed lately, newest first: a JSON array of the push data (every value a string) plus received_at. */
  recentPushes(): string;
  /** The cookies the web view sends to `url`, httpOnly ones too ("name=value; …"). */
  cookies(url: string): string;
  setCookie(url: string, cookie: string): Promise<boolean>;
  clearCookies(): Promise<boolean>;
}

export default requireNativeModule<FloorBeatNativeModule>('FloorBeatNative');
