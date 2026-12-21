/**
 * Work done once the app is up and idle, so a tap never waits for it: the date and number formatters the screens use
 * are built ahead (building one takes tens of milliseconds on Android's JavaScript engine; the first Alerts open paid
 * ~0.3 s for them, measured 2026-12-21).
 */
import { dayKeyOf } from '@/lib/alerts-app/model';
import { formatDateTime, formatDayMonth, formatFullDateTime, formatInt, formatTime, todayKey } from '@/lib/format';
import type { Locale } from '@/lib/i18n/locale';

export function warmFormatters(locale: Locale): void {
  const now = new Date();
  dayKeyOf(now);
  todayKey(now);
  for (const l of new Set<Locale>([locale, 'en'])) {
    formatTime(now, l);
    formatDayMonth(now, l);
    formatDateTime(now, l);
    formatFullDateTime(now, l);
    formatInt(1, l);
  }
}
