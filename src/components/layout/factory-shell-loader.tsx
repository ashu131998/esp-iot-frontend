import { notFound } from 'next/navigation';

import { FactoryShell } from '@/components/layout/factory-shell';
import { serverApi } from '@/lib/server-api';
import { getFactoryConfig } from '@/lib/factory-config';
import { displayOf, factoryTabs } from '@/lib/display';
import { getT } from '@/lib/i18n/server';
import { sortByMachineName } from '@/lib/machine-sort';
import { onDashboardApp, onFactoryAddress } from '@/lib/server/factory-links';
import { factoryHrefFor } from '@/lib/factory-links';
import { DEFAULT_SHIFTS } from '@/lib/shifts';
import { plantTitle } from '@/lib/dashboard-app';

export async function FactoryShellLoader({
  factoryId,
  children,
}: {
  factoryId: string;
  children: React.ReactNode;
}) {
  const config = getFactoryConfig(factoryId);

  let factory;
  let lines;
  try {
    // Reference data fetched once here; the layout persists across page
    // navigations, so the date toolbar never re-fetches it on a date change.
    [factory, { lines }] = await Promise.all([
      serverApi.factory(factoryId),
      serverApi.lines(factoryId),
    ]);
  } catch {
    notFound();
  }

  const { tn } = await getT();
  const shifts = factory.shifts?.length ? factory.shifts : DEFAULT_SHIFTS;
  const shiftLabel = shifts.map((s) => s.label).join(' · ');
  const machineCount = factory.machines?.length ?? 0;

  // Pages and sections our staff switched for this factory (lib/display.ts).
  const display = displayOf(factory);
  // At the factory's own address (<id>.floorbeat.in), and in the FloorBeat app, its links are plain: /energy, not /factories/<id>/energy.
  const plainLinks = await onFactoryAddress(factoryId);
  const sharedAddress = await onDashboardApp();
  const link = factoryHrefFor(plainLinks, sharedAddress);

  return (
    <FactoryShell
      factoryId={factoryId}
      // "Inani Marbles - Main Plant": the organisation's name, then the plant's (lib/dashboard-app.ts plantTitle)
      factoryName={factory.name ? plantTitle(factory, factoryId) : config.name}
      location={factory.location}
      shifts={shifts}
      tabs={factoryTabs(factoryId, display).map((tab) => ({ ...tab, href: link(tab.href) }))}
      plainLinks={plainLinks}
      sharedAddress={sharedAddress}
      branding={factory.branding}
      description={`${factory.location ?? ''} · ${tn(machineCount, '{count} machine', '{count} machines')} · ${shiftLabel}`}
      refs={{
        machines: sortByMachineName(factory.machines ?? []),
        lines: lines ?? [],
        minDate: factory.created_at,
        // Set when this viewer sees data only up to the end of an ended subscription.
        maxDate: factory.data_limit?.until ?? null,
        shifts,
        display,
      }}
      subscription={factory.subscription ?? null}
    >
      {children}
    </FactoryShell>
  );
}
