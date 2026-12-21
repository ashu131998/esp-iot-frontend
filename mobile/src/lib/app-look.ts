/** Each app's own look (the website's APP_LOOK, components/dashboard-app/app-look.ts): its icon and its square's colours. */
import { BellRing, Boxes, Fingerprint, LayoutDashboard, type LucideIcon } from 'lucide-react-native';

import type { AppTile } from '@/lib/dashboard-app';

import { colors } from './theme';

export const APP_LOOK: Record<AppTile, { Icon: LucideIcon; bg: string; fg: string }> = {
  alerts: { Icon: BellRing, bg: colors.orange50, fg: colors.orange600 },
  dashboard: { Icon: LayoutDashboard, bg: colors.sky50, fg: colors.sky700 },
  stock: { Icon: Boxes, bg: colors.teal50, fg: colors.teal700 },
  attendance: { Icon: Fingerprint, bg: colors.violet50, fg: colors.violet700 },
};

export { APP_NAME } from './app-names';
