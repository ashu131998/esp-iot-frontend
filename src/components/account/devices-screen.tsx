'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Laptop, Smartphone, Tablet } from 'lucide-react';
import { useState } from 'react';

import { AppLink } from '@/components/ui/app-link';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/lib/auth-context';
import { api } from '@/lib/api';
import type { SignedInDevice } from '@/lib/auth-types';
import { formatDateTime } from '@/lib/format';
import { useT } from '@/lib/i18n/context';
import type { Translate } from '@/lib/i18n/translate';

/** The devices page's list, as the phone holds it. */
export const DEVICES_QUERY_KEY = ['my-devices'] as const;

/** A device as people know it: "Chrome on Android", "FloorBeat app on Android", or what its browser said. */
export function deviceName(d: Pick<SignedInDevice, 'browser' | 'os'>, t: Translate): string {
  const browser = d.browser === 'FloorBeat app' ? t('FloorBeat app') : d.browser;
  if (browser && d.os) return t('{browser} on {os}', { browser, os: d.os });
  return browser ?? d.os ?? t('Unknown device');
}

/** Which picture a device gets. */
export function deviceKind(os: string | null): 'phone' | 'tablet' | 'computer' {
  if (os === 'Android' || os === 'iPhone') return 'phone';
  if (os === 'iPad') return 'tablet';
  return 'computer';
}

const ICON = { phone: Smartphone, tablet: Tablet, computer: Laptop } as const;

/**
 * The devices this account is signed in on (the owner, 2026-12-18: "device management page here where user can
 * manages the devices in which they are logged in, user can be logged in to any number of devices"): each with what
 * it is, when it was last used and when it signed in, and a Sign out; every other device out at once. A device stays
 * signed in for a month after it was last used. This device's Sign out is the ordinary sign-out (back to sign-in).
 */
export function DevicesScreen() {
  const { t, locale } = useT();
  const qc = useQueryClient();
  const { logout } = useAuth();
  const list = useQuery({ queryKey: DEVICES_QUERY_KEY, queryFn: ({ signal }) => api.myDevices({ signal }) });
  const refresh = () => qc.invalidateQueries({ queryKey: DEVICES_QUERY_KEY });
  const [ending, setEnding] = useState<string | null>(null);
  const signOut = useMutation({
    mutationFn: (device: string) => api.signOutDevice(device),
    onMutate: (device) => setEnding(device),
    onSettled: () => {
      setEnding(null);
      void refresh();
    },
  });
  const signOutOthers = useMutation({ mutationFn: () => api.signOutOtherDevices(), onSettled: () => void refresh() });
  const [leaving, setLeaving] = useState(false);
  const signOutHere = async () => {
    setLeaving(true);
    await logout();
    window.location.replace('/');
  };

  const devices = list.data?.devices ?? [];
  const others = devices.filter((d) => !d.current).length;
  const busy = signOut.isPending || signOutOthers.isPending || leaving;
  const error = signOut.error ?? signOutOthers.error;

  return (
    <div className="mx-auto w-full max-w-2xl px-4 pb-10 pt-[max(1.5rem,env(safe-area-inset-top))] sm:px-6">
      <AppLink href="/" className="text-xs font-medium uppercase tracking-wide text-primary hover:underline">‹ {t('Home')}</AppLink>
      <h1 className="mt-2 text-xl font-semibold text-foreground">{t('Your devices')}</h1>
      <p className="mt-1 text-sm text-muted">
        {t('You stay signed in on each device for a month after you last use it. Sign out of any device you no longer use.')}
      </p>

      {list.isPending ? (
        <DevicesSkeleton />
      ) : list.isError ? (
        <div className="mt-6 rounded-2xl bg-white p-4 text-sm shadow-sm ring-1 ring-gray-100">
          <p className="text-red-600" role="alert">{t('Could not load your devices.')}</p>
          <Button type="button" variant="secondary" size="sm" className="mt-3" onClick={() => void list.refetch()}>{t('Try again')}</Button>
        </div>
      ) : (
        <ul className="mt-6 space-y-3">
          {devices.map((d) => {
            const Icon = ICON[deviceKind(d.os)];
            return (
              <li key={d.device} className="flex items-center gap-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gray-100">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-600">
                  <Icon className="h-5 w-5" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 font-medium text-foreground">
                    <span className="truncate">{deviceName(d, t)}</span>
                    {d.current && <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">{t('This device')}</span>}
                  </p>
                  {d.last_used_at && <p className="text-xs text-muted">{t('Last used {time}', { time: formatDateTime(d.last_used_at, locale) })}</p>}
                  {d.signed_in_at && <p className="text-xs text-muted">{t('Signed in {time}', { time: formatDateTime(d.signed_in_at, locale) })}</p>}
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  className="shrink-0"
                  disabled={busy}
                  onClick={() => (d.current ? void signOutHere() : signOut.mutate(d.device))}
                >
                  {ending === d.device || (d.current && leaving) ? t('Signing out…') : t('Sign out')}
                </Button>
              </li>
            );
          })}
        </ul>
      )}

      {error && <p className="mt-3 text-sm text-red-600" role="alert">{t('Could not sign that device out. Try again.')}</p>}
      {others > 0 && (
        <Button type="button" variant="ghost" className="mt-4 w-full text-red-600" disabled={busy} onClick={() => signOutOthers.mutate()}>
          {signOutOthers.isPending ? t('Signing out…') : t('Sign out of all other devices')}
        </Button>
      )}
    </div>
  );
}

/** The list while it loads: two devices. */
export function DevicesSkeleton() {
  return (
    <div className="mt-6 space-y-3" aria-busy="true">
      {[0, 1].map((i) => <Skeleton key={i} className="h-20 w-full rounded-2xl" />)}
    </div>
  );
}
