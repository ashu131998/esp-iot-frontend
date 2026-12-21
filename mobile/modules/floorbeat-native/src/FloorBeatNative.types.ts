/** Notifications on this phone: on; off (not asked yet, the app asks); blocked (refused or switched off: Settings only). */
export type NotificationsState = 'on' | 'off' | 'blocked';

/** What the phone says about itself and the app (FloorBeatNativeModule.kt "hello"). */
export interface PhoneHello {
  /** The app's version name ("4.0.0"). */
  version: string;
  notifications: NotificationsState;
  /** This build has its Firebase project: push can reach it. */
  push: boolean;
  /** The phone maker's family (PhoneMaker.kt): xiaomi, vivo, oppo, realme, oneplus, samsung, huawei, motorola, google, other. */
  maker: string;
  /** Android runs the app without battery restrictions. */
  unrestricted: boolean;
  /** The maker has an "auto-start" screen the app can open. */
  autostart: boolean;
  /** Android's API level. */
  android: number;
}

export type FloorBeatNativeModuleEvents = {
  /** An alert was pushed while the app is open: its id. */
  onPush: (event: { value: string }) => void;
  /** Firebase gave this phone a new installation id (FID): it is told to the server. */
  onInstallation: (event: { value: string }) => void;
};
