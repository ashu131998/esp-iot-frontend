import type { Viewport } from 'next';
import { APP_VIEWPORT } from '@/lib/viewport';

/**
 * The Team app: attendance from the fingerprint terminal at the gate and the factory's workers, a part of the
 * FloorBeat app (dashboard.floorbeat.in/attendance; src/middleware.ts serves its plain addresses from here, and
 * our staff's /factories/<id>/attendance). It has no address, name or sign-in of its own: the FloorBeat app's
 * name, icon and manifest are the root layout's.
 */
// Fixed like a native app's: never zoomed (lib/viewport.ts).
export const viewport: Viewport = { ...APP_VIEWPORT, themeColor: '#ffffff' };

export default function TeamAppLayout({ children }: { children: React.ReactNode }) {
  return <div className="min-h-dvh bg-background text-foreground">{children}</div>;
}
