import { PageHeader } from '@/components/layout/internal-shell';
import { OnboardPanel } from '@/components/internal/onboard-panel';

export default function InternalOnboardPage() {
  return (
    <>
      <PageHeader title="Onboard a client" description="Set up a customer and its plants in one go, on site if you like: only its company, one plant and one admin are required, everything else is optional" />
      <div className="p-4 sm:p-6 lg:p-8">
        <OnboardPanel />
      </div>
    </>
  );
}
