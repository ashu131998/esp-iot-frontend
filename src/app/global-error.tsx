'use client';

import { RecoveryScreen } from '@/components/recovery-screen';

/** The app's frame itself failed to draw: never an empty page (components/recovery-screen.tsx). */
export default function AppError({ error }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ margin: 0 }}>
        <RecoveryScreen error={error} where="app" />
      </body>
    </html>
  );
}
