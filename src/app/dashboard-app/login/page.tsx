import { Suspense } from 'react';

import { DashboardLoginForm } from '@/components/dashboard-app/login-form';
import { getT } from '@/lib/i18n/server';
import { otpSignIn } from '@/lib/server/otp-sign-in';

export const dynamic = 'force-dynamic';

/** The FloorBeat app's sign-in: shown in place at whatever address was asked for, signed out (middleware.ts). */
export default async function DashboardAppLoginPage() {
  const [{ t }, otp] = await Promise.all([getT(), otpSignIn()]);
  return (
    <Suspense fallback={<div className="flex min-h-dvh items-center justify-center text-muted">{t('Loading…')}</div>}>
      <DashboardLoginForm otp={otp} />
    </Suspense>
  );
}
