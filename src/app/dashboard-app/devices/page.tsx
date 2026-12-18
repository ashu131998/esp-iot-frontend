import { DevicesScreen } from '@/components/account/devices-screen';

export const dynamic = 'force-dynamic';

/**
 * The devices this account is signed in on, at /devices in the FloorBeat app (middleware.ts serves it here for
 * every signed-in account): see them, sign any out (components/account/devices-screen.tsx).
 */
export default function DevicesPage() {
  return <DevicesScreen />;
}
