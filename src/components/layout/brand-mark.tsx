import { cn } from '@/lib/utils';

/**
 * FloorBeat's mark, the same everywhere: on the dashboard's dark blue, its ring white, its pulse the brand's orange, as
 * the app's icon (the owner, 2026-12-21: "use blue background icon everywhere, forgot orange icon"). The icon files are
 * this drawing too: app/icon.svg, favicon.ico, the apple icons, the Alerts app's icons, the website's.
 */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className={cn('shrink-0', className)}>
      <rect width="64" height="64" rx="16" fill="#0f172a" />
      <path
        d="M25.84 15.09A18 18 0 1 0 38.16 15.09"
        fill="none"
        stroke="#fff"
        strokeWidth="5.5"
        strokeLinecap="round"
      />
      <path
        d="M7 32h18l3.5-6 7 12 3.5-6h18"
        fill="none"
        stroke="#f5561e"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
