import { AppLink } from '@/components/ui/app-link';
import { factoryLinks } from '@/lib/server/factory-links';
import { Badge } from '@/components/ui/badge';
import { DateRangeToolbar } from '@/components/ui/date-range-toolbar';
import { QuerySuspense } from '@/components/ui/query-suspense';
import { StatGridSkeleton, TableSkeleton } from '@/components/ui/page-skeletons';
import { MachineStatusClient } from '@/components/factory/machine-status-client';
import { CalibrateButton } from '@/components/factory/calibrate-button';
import { GangsawBlocks } from '@/components/factory/gangsaw-blocks';
import { MachineConfigCard } from '@/components/factory/machine-config-card';
import { StopReasonsButton } from '@/components/factory/stop-reasons-button';
import { MachineAlertsButton } from '@/components/factory/whatsapp-alerts';
import { hasBlocks } from '@/lib/blocks';
import { getT } from '@/lib/i18n/server';
import { NavDim } from '@/lib/navigation-context';
import { serverApi } from '@/lib/server-api';
import { reasonsOfMachine } from '@/lib/stop-reasons';

export const dynamic = 'force-dynamic';

export default async function MachineDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ factoryId: string; machineId: string }>;
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const { factoryId, machineId } = await params;
  const link = await factoryLinks(factoryId);
  const sp = await searchParams;
  const { t } = await getT();

  const factory = await serverApi.factory(factoryId);

  const [{ lines }, { machines }, configsData, profilesData, alerts, stopReasons] = await Promise.all([
    serverApi.lines(factoryId),
    serverApi.machines(factoryId),
    serverApi.configurations(factoryId, 200, 0, machineId).catch(() => ({
      configurations: [] as import('@/lib/types').MachineConfiguration[],
    })),
    serverApi.configProfiles(factoryId, machineId).catch(() => ({
      profiles: [] as import('@/lib/types').MachineConfigProfile[],
    })),
    // its WhatsApp alerts: only for those who can change them (the server refuses the others), so without them the page goes on
    serverApi.machineAlerts(factoryId, machineId).catch(() => null),
    serverApi.downtimeReasons(factoryId).catch(() => null),
  ]);

  const machine = machines.find((m) => m.machine_id === machineId);
  const line = machine ? lines.find((l) => l.line_id === machine.line_id) : undefined;

  return (
    <div className="space-y-6 p-4 sm:p-6 lg:p-8">
      {/* Breadcrumb */}
      <nav className="flex items-center gap-1.5 text-sm text-muted">
        <AppLink
          href={link(`/factories/${factoryId}/lines`)}
          className="hover:underline hover:text-foreground transition-colors"
        >
          {t('Production Lines')}
        </AppLink>
        {line && (
          <>
            <span>/</span>
            <AppLink
              href={link(`/factories/${factoryId}/lines/${line.line_id}`)}
              className="hover:underline hover:text-foreground transition-colors"
            >
              {line.name}
            </AppLink>
          </>
        )}
        <span>/</span>
        <span className="font-medium text-foreground">{machine?.name ?? machineId}</span>
      </nav>

      {machine && (
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold">{machine.name}</h2>
            <p className="mt-0.5 font-mono text-xs text-muted">{machine.machine_id}</p>
            {machine.type && (
              <p className="mt-1 text-xs text-muted">{t('Type: {type}', { type: machine.type })}</p>
            )}
            {line && (
              <p className="mt-1 text-xs text-muted">{t('Line: {name}', { name: line.name })}</p>
            )}
          </div>
          <div className="flex flex-col items-end gap-2 shrink-0">
            <div className="flex flex-col items-end gap-2 sm:flex-row">
              <MachineAlertsButton factoryId={factoryId} machineId={machineId} machine={machine.name} alerts={alerts} />
              <StopReasonsButton factoryId={factoryId} machineId={machineId} machine={machine.name} reasons={reasonsOfMachine(stopReasons, machineId)} />
              <CalibrateButton factoryId={factoryId} machineId={machineId} />
            </div>
            {machine.target_cycle_time_sec && (
              <Badge className="bg-green-50 text-green-700">
                {t('Target Cycle: {seconds}s', { seconds: machine.target_cycle_time_sec })}
              </Badge>
            )}
            {machine.target_units_per_hour && (
              <Badge className="bg-blue-50 text-blue-700">
                {t('Target: {n} {unit}/hr', { n: machine.target_units_per_hour, unit: machine.unit_label || t('units') })}
              </Badge>
            )}
            {((machine.rotations_per_unit ?? 1) !== 1 || machine.unit_label) && (
              <Badge className="bg-slate-100 text-slate-700">
                {t('1 {unit} = {n} rotations', { unit: machine.unit_label || t('unit'), n: String(machine.rotations_per_unit ?? 1) })}
              </Badge>
            )}
          </div>
        </div>
      )}

      {/* A gangsaw: its blocks come first, all of them: the dates below are for the figures under them */}
      {hasBlocks(machine) && <GangsawBlocks factoryId={factoryId} machineId={machineId} />}

      <DateRangeToolbar
        minDate={factory.created_at}
        from={sp.from}
        to={sp.to}
        hideMachineSelector
      />

      {/* Live metrics section — auto-refreshes every 60s */}
      <NavDim>
        <QuerySuspense
          fallback={
            <div className="space-y-6">
              <StatGridSkeleton count={3} />
              <TableSkeleton rows={5} cols={5} />
            </div>
          }
        >
          <MachineStatusClient
            factoryId={factoryId}
            machineId={machineId}
            from={sp.from}
            to={sp.to}
            minDate={factory.created_at}
          />
        </QuerySuspense>
      </NavDim>

      {/* Machine configuration */}
      {machine && (
        <MachineConfigCard
          factoryId={factoryId}
          machine={machine}
          configurations={configsData.configurations ?? []}
          profiles={profilesData.profiles ?? []}
        />
      )}
    </div>
  );
}
