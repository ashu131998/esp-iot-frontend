import { CamerasDashboard } from '@/components/factory/cameras-dashboard';
import { NavDim } from '@/lib/navigation-context';
import { factoryPage } from '@/lib/server/factory-page';

export const dynamic = 'force-dynamic';

/**
 * Lidar monitoring (called Cameras until 2026-12-29; the address keeps the old word): the factory's lidar monitors, a
 * row each. A row opens its monitor in a pop-up: its live view and last picture, and for one that measures, the size
 * of what lies under it. Then what each saw (a truck; before 2026-12-24 a hand too) with the pictures. Admins ask for
 * a picture and set each monitor up here. No dates: it is about now.
 */
async function CamerasPage({ params }: { params: Promise<{ factoryId: string }> }) {
  const { factoryId } = await params;
  return (
    <NavDim className="space-y-6 p-4 sm:p-6 lg:p-8">
      <CamerasDashboard factoryId={factoryId} />
    </NavDim>
  );
}

export default factoryPage('cameras', CamerasPage);
