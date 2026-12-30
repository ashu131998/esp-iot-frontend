import { AiModelsCard } from '@/components/internal/ai-models-card';
import { CompanyCard } from '@/components/internal/company-card';
import { FactorySetupPanel } from '@/components/internal/factory-setup-panel';
import { PresenceCard } from '@/components/internal/presence-card';
import { ReferralCard } from '@/components/internal/referral-card';
import { SubscriptionCard } from '@/components/internal/subscription-card';
import { PageHeader } from '@/components/layout/page-header';
import { WifiManager } from '@/components/wifi/wifi-manager';
import { serverApi } from '@/lib/server-api';

export const dynamic = 'force-dynamic';

export default async function InternalFactorySetupPage({
  params,
}: {
  params: Promise<{ factoryId: string }>;
}) {
  const { factoryId } = await params;
  // The partner is on the staff factory list only (never on the factory's own record).
  const listed = await serverApi.factories().then(
    (d) => d.factories.find((f) => f.factory_id === factoryId) ?? null,
    () => null,
  );

  return (
    <>
      <PageHeader
        title="Factory setup"
        description="Lines, machines, node registration and WiFi for this site"
      />
      <FactorySetupPanel factoryId={factoryId} />
      <section className="px-4 pb-4 sm:px-6 sm:pb-6 lg:px-8 lg:pb-8">
        <SubscriptionCard factoryId={factoryId} />
      </section>
      {/* the Team app's presence punches: ours to switch on per factory (nothing is drawn where the Team app is off) */}
      <section className="px-4 pb-4 sm:px-6 sm:pb-6 lg:px-8 lg:pb-8">
        <PresenceCard factoryId={factoryId} />
      </section>
      {/* which AI models may see its organisation's camera pictures: ours to switch on, off until then */}
      <section className="px-4 pb-4 sm:px-6 sm:pb-6 lg:px-8 lg:pb-8">
        <AiModelsCard factoryId={factoryId} />
      </section>
      {listed && (
        <section className="grid gap-4 px-4 pb-4 sm:px-6 sm:pb-6 lg:grid-cols-2 lg:px-8 lg:pb-8">
          <CompanyCard factoryId={factoryId} initial={listed.company ?? null} />
          <ReferralCard factoryId={factoryId} initial={listed.referred_by ?? null} />
        </section>
      )}
      <section className="space-y-4 px-4 pb-4 sm:px-6 sm:pb-6 lg:px-8 lg:pb-8">
        <h2 className="text-lg font-semibold">WiFi</h2>
        <WifiManager factoryId={factoryId} />
      </section>
    </>
  );
}
