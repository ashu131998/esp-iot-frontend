'use client';

import { Phone } from 'lucide-react';

import { useT } from '@/lib/i18n/context';
import { telHref } from '@/lib/plants';
import { cn } from '@/lib/utils';

/**
 * Calls a worker with one tap (the owner, 2026-12-20: "phone call should be happening on click, add button for it, so
 * owner can call any employes through worker page, summary page"): the phone's own dialer opens with their number.
 * Nothing when the worker has no number.
 */
export function CallButton({ phone, name, className }: { phone: string | null | undefined; name: string; className?: string }) {
  const { t } = useT();
  const href = telHref(phone);
  if (!href) return null;
  const label = t('Call {name}', { name });
  return (
    <a
      href={href}
      aria-label={label}
      title={label}
      data-call={href.slice(4)}
      className={cn('grid h-10 w-10 shrink-0 place-items-center rounded-full bg-emerald-50 text-emerald-700 transition-colors hover:bg-emerald-100 active:bg-emerald-200', className)}
    >
      <Phone className="h-4 w-4" aria-hidden />
    </a>
  );
}
