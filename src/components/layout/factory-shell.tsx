import { ImsFactoryQueue } from '@/components/ims-app/factory-queue';
import { FactoryMobileNav } from '@/components/layout/factory-mobile-nav';
import { PageHeader } from '@/components/layout/page-header';
import { SubscriptionBar } from '@/components/layout/subscription-bar';
import { FactorySidebar } from '@/components/layout/factory-sidebar';
import { FactoryPageSkeleton } from '@/components/ui/page-skeletons';
import { brandStyle, logoUrl, type FactoryBranding } from '@/lib/branding';
import { FactoryLinksProvider } from '@/lib/factory-links-context';
import { FactoryRefsProvider, type FactoryRefs } from '@/lib/factory-refs-context';
import { PageSwap } from '@/lib/navigation-context';
import { RefreshProvider } from '@/lib/refresh-context';
import type { SubscriptionStatus } from '@/lib/subscriptions';
import type { Shift } from '@/lib/types';
import { AppSwitchCover } from '@/components/dashboard-app/app-switch';

/** Isolated shell for a single factory — no platform nav, no other factories. */
export function FactoryShell({
  factoryId,
  factoryName,
  location,
  shifts,
  tabs,
  branding,
  description,
  refs,
  subscription,
  plainLinks = false,
  sharedAddress = false,
  children,
}: {
  factoryId: string;
  factoryName: string;
  location?: string | null;
  shifts: Shift[];
  tabs: Array<{ slug: string; label: string; href: string }>;
  /** Accent colour and logo our staff set for this factory. */
  branding?: FactoryBranding;
  description?: string;
  refs: FactoryRefs;
  /** Where the factory's subscription stands: the bar above every page (subscription-bar.tsx). */
  subscription?: SubscriptionStatus | null;
  /** At the factory's own address: links to its pages are plain (lib/factory-links.ts). */
  plainLinks?: boolean;
  /** In the FloorBeat app (dashboard.floorbeat.in): another factory opens at this same address. */
  sharedAddress?: boolean;
  children: React.ReactNode;
}) {
  return (
    <FactoryLinksProvider plain={plainLinks} shared={sharedAddress}>
      <div className="min-h-screen lg:flex lg:h-screen lg:overflow-hidden print:block print:h-auto print:overflow-visible" style={brandStyle(branding)} data-sheet-root>
        {/* Home tapped: the home screen's skeleton over everything at once (app-switch.tsx). */}
        <AppSwitchCover here="dashboard" />
        <aside className="hidden h-screen w-64 shrink-0 lg:block print:hidden">
          <FactorySidebar
            factoryId={factoryId}
            factoryName={factoryName}
            logoSrc={logoUrl(factoryId, branding)}
            location={location}
            shifts={shifts}
            tabs={tabs}
          />
        </aside>
        <main data-page-scroll className="flex min-h-screen min-w-0 flex-1 flex-col lg:min-h-0 lg:overflow-y-auto lg:overscroll-y-none lg:[scrollbar-gutter:stable] print:block print:overflow-visible">
          <FactoryMobileNav
            factoryId={factoryId}
            factoryName={factoryName}
            logoSrc={logoUrl(factoryId, branding)}
            location={location}
            shifts={shifts}
            tabs={tabs}
            display={refs.display}
          />
          <div className="hidden lg:block print:block">
            <PageHeader title={factoryName} description={description} />
          </div>
          <SubscriptionBar status={subscription} />
          {/* Phones: room under the content for the bottom bar. */}
          <div className="flex-1 pb-[calc(3.5rem+env(safe-area-inset-bottom))] lg:pb-0 print:pb-0">
            <FactoryRefsProvider value={refs}>
              <RefreshProvider>
                {/* The Stock tab's waiting scans and photos keep sending on every page (FloorBeat IMS). */}
                <ImsFactoryQueue factoryId={factoryId} on={tabs.some((t) => t.slug === 'ims')}>
                  {/* A tab tapped: its skeleton at once, until the page is in (lib/navigation-context.tsx). */}
                  <PageSwap skeleton={<FactoryPageSkeleton />}>{children}</PageSwap>
                </ImsFactoryQueue>
              </RefreshProvider>
            </FactoryRefsProvider>
          </div>
        </main>
      </div>
    </FactoryLinksProvider>
  );
}
