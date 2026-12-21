import { AppSkeleton } from '@/components/dashboard-app/app-switch';

/**
 * The home screen on its way: its tiles' shape, sent as soon as the server knows who is signed in, before the
 * factory, the plants and the alerts are looked up (the owner, 2026-12-21: opening the app took long on an empty
 * screen). Opening the app: the iPhone's launch screen, then this, then the tiles. From another app the same skeleton
 * the tap showed (app-switch.tsx).
 */
export default function AppHomeLoading() {
  return <AppSkeleton app="home" />;
}
