/**
 * A truck that came in, as its workers say it on the page behind their WhatsApp message (lib/link-pages/truck.ts) and as the
 * monitor's list then shows it (the owner, 2026-12-30: "i question size of truck, stone in that, etc"). The server checks
 * and keeps the answers (query-api truck-entry.js). Pure.
 */
import type { Translate, TranslatePlural } from '@/lib/i18n/translate';

/** Its wheels, or a trailer. */
export type TruckSize = '6' | '10' | '12' | '14' | 'trailer';

/** What somebody said of a truck. `stone`: null when none was named (an empty truck: 0 blocks). */
export interface TruckDetails { number: string; size: TruckSize | string; stone: string | null; blocks: number }

/** The same in the monitor's list: with who said it and when. */
export interface TruckEntry extends TruckDetails { by: string | null; at: string | null }

export function truckSizeWord(size: string, t: Translate): string {
  return size === 'trailer' ? t('Trailer') : t('{count} wheels', { count: size });
}

/** "RJ14 GA 1234 · 10 wheels · Makrana White · 3 blocks". */
export function truckLine(d: TruckDetails, t: Translate, tn: TranslatePlural): string {
  return [d.number, truckSizeWord(d.size, t), d.stone, tn(d.blocks, '{count} block', '{count} blocks')].filter(Boolean).join(' · ');
}
