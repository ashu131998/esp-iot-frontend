import { WorkerMonth } from '@/components/attendance-app/worker-month';

export const dynamic = 'force-dynamic';

/** One worker's month (components/attendance-app/worker-month.tsx). */
export default async function TeamWorkerPage({ params }: { params: Promise<{ workerId: string }> }) {
  const { workerId } = await params;
  return <WorkerMonth workerId={workerId} />;
}
