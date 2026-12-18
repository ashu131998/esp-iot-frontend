import { DevicesSkeleton } from '@/components/account/devices-screen';

/** The devices page on its way: its list's shape. */
export default function DevicesLoading() {
  return (
    <div className="mx-auto w-full max-w-2xl px-4 pt-[max(1.5rem,env(safe-area-inset-top))] sm:px-6">
      <DevicesSkeleton />
    </div>
  );
}
