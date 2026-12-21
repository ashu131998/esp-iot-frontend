'use client';

import { RecoveryScreen } from '@/components/recovery-screen';

/** A screen of the app that failed to draw: never an empty page (components/recovery-screen.tsx). */
export default function ScreenError({ error }: { error: Error & { digest?: string }; reset: () => void }) {
  return <RecoveryScreen error={error} where="page" />;
}
