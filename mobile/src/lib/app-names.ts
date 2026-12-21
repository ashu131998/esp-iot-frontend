import type { AppTile } from '@/lib/dashboard-app';

/** Each app by its own name (the website's Tile): the Team app's tile says "Team". */
export const APP_NAME: Record<AppTile, string> = {
  alerts: 'Alerts',
  dashboard: 'Dashboard',
  stock: 'Stock',
  attendance: 'Team',
};
