/**
 * The FloorBeat app's launch screens on iPhones and iPads (the owner, 2026-12-21: "when i open pwa ... i sometimes see
 * complete black and white screen taking long time to load, instead i want to see whitescreen with logo"): what the
 * phone shows from the tap on the icon until the first page is drawn, instead of an empty screen (black in dark mode).
 * The app's background with its mark in the middle (components/dashboard-app/app-mark.tsx), one picture per screen at
 * its own pixels (public/launch/, drawn by Chromium from the mark's SVG). A screen with no picture of its own gets the
 * empty screen as before. iOS keeps the picture it found when the app was added to the Home Screen.
 */
export interface LaunchScreen {
  url: string;
  media: string;
}

export const LAUNCH_SCREENS: LaunchScreen[] = [
  { url: '/launch/launch-1320x2868.png', media: 'screen and (device-width: 440px) and (device-height: 956px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)' },   // iPhone 16 Pro Max, 17 Pro Max
  { url: '/launch/launch-1260x2736.png', media: 'screen and (device-width: 420px) and (device-height: 912px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)' },   // iPhone Air
  { url: '/launch/launch-1206x2622.png', media: 'screen and (device-width: 402px) and (device-height: 874px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)' },   // iPhone 16 Pro, 17, 17 Pro
  { url: '/launch/launch-1290x2796.png', media: 'screen and (device-width: 430px) and (device-height: 932px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)' },   // iPhone 14 Pro Max, 15 Plus, 15 Pro Max, 16 Plus
  { url: '/launch/launch-1179x2556.png', media: 'screen and (device-width: 393px) and (device-height: 852px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)' },   // iPhone 14 Pro, 15, 15 Pro, 16
  { url: '/launch/launch-1284x2778.png', media: 'screen and (device-width: 428px) and (device-height: 926px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)' },   // iPhone 12 Pro Max, 13 Pro Max, 14 Plus
  { url: '/launch/launch-1170x2532.png', media: 'screen and (device-width: 390px) and (device-height: 844px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)' },   // iPhone 12, 13, 14, 16e
  { url: '/launch/launch-1125x2436.png', media: 'screen and (device-width: 375px) and (device-height: 812px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)' },   // iPhone X, XS, 11 Pro, 12 mini, 13 mini
  { url: '/launch/launch-1242x2688.png', media: 'screen and (device-width: 414px) and (device-height: 896px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)' },   // iPhone XS Max, 11 Pro Max
  { url: '/launch/launch-828x1792.png', media: 'screen and (device-width: 414px) and (device-height: 896px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)' },   // iPhone XR, 11
  { url: '/launch/launch-1242x2208.png', media: 'screen and (device-width: 414px) and (device-height: 736px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)' },   // iPhone 6s Plus, 7 Plus, 8 Plus
  { url: '/launch/launch-750x1334.png', media: 'screen and (device-width: 375px) and (device-height: 667px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)' },   // iPhone 6s, 7, 8, SE 2nd/3rd
  { url: '/launch/launch-640x1136.png', media: 'screen and (device-width: 320px) and (device-height: 568px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)' },   // iPhone SE 1st
  { url: '/launch/launch-2064x2752.png', media: 'screen and (device-width: 1032px) and (device-height: 1376px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)' },   // iPad Pro 13 (M4)
  { url: '/launch/launch-2752x2064.png', media: 'screen and (device-width: 1032px) and (device-height: 1376px) and (-webkit-device-pixel-ratio: 2) and (orientation: landscape)' },   // iPad Pro 13 (M4) (landscape)
  { url: '/launch/launch-2048x2732.png', media: 'screen and (device-width: 1024px) and (device-height: 1366px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)' },   // iPad Pro 12.9
  { url: '/launch/launch-2732x2048.png', media: 'screen and (device-width: 1024px) and (device-height: 1366px) and (-webkit-device-pixel-ratio: 2) and (orientation: landscape)' },   // iPad Pro 12.9 (landscape)
  { url: '/launch/launch-1668x2420.png', media: 'screen and (device-width: 834px) and (device-height: 1210px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)' },   // iPad Pro 11 (M4)
  { url: '/launch/launch-2420x1668.png', media: 'screen and (device-width: 834px) and (device-height: 1210px) and (-webkit-device-pixel-ratio: 2) and (orientation: landscape)' },   // iPad Pro 11 (M4) (landscape)
  { url: '/launch/launch-1668x2388.png', media: 'screen and (device-width: 834px) and (device-height: 1194px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)' },   // iPad Pro 11
  { url: '/launch/launch-2388x1668.png', media: 'screen and (device-width: 834px) and (device-height: 1194px) and (-webkit-device-pixel-ratio: 2) and (orientation: landscape)' },   // iPad Pro 11 (landscape)
  { url: '/launch/launch-1640x2360.png', media: 'screen and (device-width: 820px) and (device-height: 1180px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)' },   // iPad Air 10.9, iPad 10th
  { url: '/launch/launch-2360x1640.png', media: 'screen and (device-width: 820px) and (device-height: 1180px) and (-webkit-device-pixel-ratio: 2) and (orientation: landscape)' },   // iPad Air 10.9, iPad 10th (landscape)
  { url: '/launch/launch-1668x2224.png', media: 'screen and (device-width: 834px) and (device-height: 1112px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)' },   // iPad Air 10.5
  { url: '/launch/launch-2224x1668.png', media: 'screen and (device-width: 834px) and (device-height: 1112px) and (-webkit-device-pixel-ratio: 2) and (orientation: landscape)' },   // iPad Air 10.5 (landscape)
  { url: '/launch/launch-1620x2160.png', media: 'screen and (device-width: 810px) and (device-height: 1080px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)' },   // iPad 10.2
  { url: '/launch/launch-2160x1620.png', media: 'screen and (device-width: 810px) and (device-height: 1080px) and (-webkit-device-pixel-ratio: 2) and (orientation: landscape)' },   // iPad 10.2 (landscape)
  { url: '/launch/launch-1536x2048.png', media: 'screen and (device-width: 768px) and (device-height: 1024px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)' },   // iPad 9.7, mini 5
  { url: '/launch/launch-2048x1536.png', media: 'screen and (device-width: 768px) and (device-height: 1024px) and (-webkit-device-pixel-ratio: 2) and (orientation: landscape)' },   // iPad 9.7, mini 5 (landscape)
  { url: '/launch/launch-1488x2266.png', media: 'screen and (device-width: 744px) and (device-height: 1133px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)' },   // iPad mini 6, 7
  { url: '/launch/launch-2266x1488.png', media: 'screen and (device-width: 744px) and (device-height: 1133px) and (-webkit-device-pixel-ratio: 2) and (orientation: landscape)' },   // iPad mini 6, 7 (landscape)
];
