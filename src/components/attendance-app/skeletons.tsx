import { Skeleton } from '@/components/ui/skeleton';

/**
 * The Team app's pages while they load, in the shape of what follows: the same ones show the moment a tab is
 * tapped (each page's loading.tsx, the shell's swap) and while the page's own figures are on their way.
 */
export function TodaySkeleton() {
  return (
    <div className="space-y-5" aria-busy="true">
      <Skeleton className="h-20 w-full rounded-2xl" />
      {/* the shifts */}
      <div className="space-y-2">
        <Skeleton className="h-4 w-16" />
        <Skeleton className="h-36 w-full rounded-2xl" />
      </div>
      {/* the workers: the four counts in a row, then the list */}
      <div className="space-y-3">
        <Skeleton className="h-4 w-24" />
        <div className="grid grid-cols-4 gap-2">
          <Skeleton className="h-[68px] w-full rounded-2xl" />
          <Skeleton className="h-[68px] w-full rounded-2xl" />
          <Skeleton className="h-[68px] w-full rounded-2xl" />
          <Skeleton className="h-[68px] w-full rounded-2xl" />
        </div>
        <Skeleton className="h-56 w-full rounded-2xl" />
      </div>
    </div>
  );
}

/** A titled list: the workers, a month's days, what is to fix. */
export function ListSkeleton() {
  return (
    <div className="space-y-2" aria-busy="true">
      <Skeleton className="h-4 w-24" />
      <Skeleton className="h-56 w-full rounded-2xl" />
    </div>
  );
}

/** A month: its filter, its totals, its rows. */
export function MonthSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true">
      <Skeleton className="h-12 w-full rounded-xl" />
      <div className="grid grid-cols-2 gap-3">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="h-24 w-full rounded-2xl" />
      </div>
      <ListSkeleton />
    </div>
  );
}
