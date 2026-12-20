import { BellRing, Boxes, Fingerprint, LayoutDashboard } from 'lucide-react';

import type { AppTile } from '@/lib/dashboard-app';

/**
 * Each app's own look: its icon and the colour of the square it sits in. The home screen's tiles and the top of an
 * app's sidebar on a computer (components/layout/app-frame.tsx) wear the same, so an app is known by it everywhere.
 */
export const APP_LOOK: Record<AppTile, { Icon: typeof BellRing; tint: string }> = {
  alerts: { Icon: BellRing, tint: 'bg-orange-50 text-orange-600' },
  dashboard: { Icon: LayoutDashboard, tint: 'bg-sky-50 text-sky-700' },
  stock: { Icon: Boxes, tint: 'bg-teal-50 text-teal-700' },
  attendance: { Icon: Fingerprint, tint: 'bg-violet-50 text-violet-700' },
};
