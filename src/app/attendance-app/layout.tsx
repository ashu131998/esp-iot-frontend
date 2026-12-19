import type { Viewport } from 'next';

/**
 * The Team app: attendance from the fingerprint terminal at the gate and the factory's workers, a part of the
 * FloorBeat app (dashboard.floorbeat.in/attendance; src/middleware.ts serves its plain addresses from here, and
 * our staff's /factories/<id>/attendance). It has no address, name or sign-in of its own: the FloorBeat app's
 * name, icon and manifest are the root layout's.
 */
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#ffffff',
};

export default function TeamAppLayout({ children }: { children: React.ReactNode }) {
  return <div className="min-h-dvh bg-background text-foreground">{children}</div>;
}
