import { Suspense } from 'react';

import { AppLoginForm } from '@/components/alerts-app/login-form';
import { getT } from '@/lib/i18n/server';
import { otpSignIn } from '@/lib/server/otp-sign-in';

export const dynamic = 'force-dynamic';

export default async function AppLoginPage() {
  const [{ t }, otp] = await Promise.all([getT(), otpSignIn()]);
  return (
    <Suspense fallback={<div className="flex min-h-dvh items-center justify-center text-muted">{t('Loading…')}</div>}>
      <AppLoginForm otp={otp} />
    </Suspense>
  );
}
