import type { ClaimMachine, MachineKind } from '@/lib/machine-kinds';
import type { AdminBoard, BoardBeat, BrokerLogins } from '@/lib/board-status';
import type { Capacity } from '@/lib/capacity';
import type { FirmwareRelease, ReleaseSignature } from '@/lib/firmware';
import type { BoardSettings } from '@/lib/board-settings';
import type { SensorsDetail } from '@/lib/board-sensors';
import type {
  ActiveAssignmentsResponse,
  AlertSettings,
  AvailabilityResponse,
  CalibrationContext,
  ConfigSelection,
  CountSamplesResponse,
  CreateConfigProfileInput,
  CreateConfigurationInput,
  CreateQualityInput,
  CreateScheduleInput,
  CreateWorkerInput,
  CurrentSamplesResponse,
  DateRangeParams,
  DowntimeReason,
  DowntimeReport,
  EnergyResponse,
  Factory,
  FactoryDailyAvailabilityResponse,
  FactoryNodeSummary,
  Machine,
  MachineConfigProfile,
  MachineConfiguration,
  MachineDailyTrendResponse,
  MachineLiveDaysResponse,
  MaintenanceEntry,
  MaintenanceOverview,
  NodeDetailResponse,
  NotificationItem,
  PaginatedMeta,
  PaginationParams,
  PerformanceResponse,
  PlatformOverview,
  ProductionLine,
  ProductionResponse,
  QualityRecord,
  SaveCountCalibrationBody,
  SaveCountCalibrationResponse,
  SaveCurrentCalibrationBody,
  SaveCurrentCalibrationResponse,
  SensorBinding,
  SensorFiguresResponse,
  SensorKind,
  ShiftReportAdminOverview,
  ShiftReportScheduleResponse,
  UptimeResponse,
  Worker,
  WorkerSchedule,
} from './types';
import { getClientCsrf } from './auth-context';
import { sortByMachineName } from './machine-sort';
import {
  type ApiRequestOptions,
  fetchWithSignal,
  isAbortError,
} from './request-signal';
import type { WifiNetwork, WifiPage } from '@/lib/wifi';
import { boardWifiPath, type BoardWifi, type BoardWifiAction, type WifiScope } from '@/lib/board-wifi';
import { livePath, type LiveScope, type LiveStart, type LiveStatus } from '@/lib/live';
import type { ResultsResponse, ResultsSettings, SetupProgress, StopFollowUp } from '@/lib/results';
import type { StopSummary } from '@/lib/stop-summary';
import type {
  AttendanceToday, AttendanceWorkers, CheckChoices, CheckReviewBody, CorrectionBody, Leave, Leaves, MonthSheet, PresenceChecks, PunchReminder, ReminderLanguage, TerminalRequest, ToFix,
  WorkerDays, WorkerShiftDays,
  WorkerFinger,
} from '@/lib/attendance';
import type { Block, BlockChange, BlocksResponse, NewBlock } from '@/lib/blocks';
import type { CameraEvent, CamerasResponse, CamMeasure, CamMeasurement, CamSettings, CamSettingsBody, CamWhite } from '@/lib/cameras';
import type { PeriodBody, SubscriptionPeriod, SubscriptionResponse } from '@/lib/subscriptions';
import type {
  NewTicket, StaffSupportTicket, StaffSupportTicketsResponse, SupportTicket, SupportTicketsResponse, TicketStatus, TicketThread,
} from '@/lib/support';

export type { ApiRequestOptions };

const API_BASE = '/api';

class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    /** The error response's JSON, for routes that say more than a message (e.g. problems by step). */
    public body: unknown = null,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

function csrfHeaders(method?: string): Record<string, string> {
  if (!method || method === 'GET' || method === 'HEAD') return {};
  const token = typeof document !== 'undefined' ? getClientCsrf() : '';
  return token ? { 'X-CSRF-Token': token } : {};
}

async function request<T>(path: string, init?: RequestInit & ApiRequestOptions): Promise<T> {
  const { signal, timeoutMs, method: initMethod, headers: initHeaders, ...fetchInit } = init ?? {};
  const method = initMethod ?? 'GET';
  const headers = {
    'Content-Type': 'application/json',
    ...csrfHeaders(method),
    ...(initHeaders as Record<string, string> | undefined),
  };

  try {
    const res = await fetchWithSignal(`${API_BASE}${path}`, {
      ...fetchInit,
      method,
      credentials: 'same-origin',
      headers,
      cache: 'no-store',
      signal,
      timeoutMs,
    });

    if (!res.ok) {
      let message = res.statusText;
      let body: unknown = null;
      try {
        body = await res.json();
        message = (body as { error?: string } | null)?.error ?? message;
      } catch {
        /* ignore */
      }
      throw new ApiError(message, res.status, body);
    }

    if (res.status === 204) return undefined as T;
    return res.json() as Promise<T>;
  } catch (error) {
    if (isAbortError(error)) throw error;
    throw error;
  }
}

function qs(
  params?: DateRangeParams &
    PaginationParams & {
      machine_id?: string;
      status?: string;
      factory_id?: string;
      worker_id?: string;
      shift?: string;
      type?: string;
      latest?: string;
      stale_minutes?: number;
      device_id?: string;
      stale_only?: string | boolean;
      fresh_only?: string | boolean;
      q?: string;
      line_id?: string;
      action?: string;
      actor?: string;
      kind?: string;
    },
): string {
  if (!params) return '';
  const search = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === '') continue;
    search.set(k, String(v));
  }
  if (params.offset === 0 && !search.has('offset')) {
    search.set('offset', '0');
  }
  const s = search.toString();
  return s ? `?${s}` : '';
}

export const api = {
  overview: (params?: DateRangeParams, options?: ApiRequestOptions) =>
    request<PlatformOverview>(`/v1/overview${qs(params)}`, options),

  factories: (options?: ApiRequestOptions) =>
    request<{ factories: Factory[] }>('/v1/factories', options),

  factory: async (factoryId: string, options?: ApiRequestOptions) => {
    const data = await request<Factory & { machines: Machine[] }>(
      `/v1/factories/${factoryId}`,
      options,
    );
    return { ...data, machines: sortByMachineName(data.machines ?? []) };
  },

  machines: async (factoryId: string, params?: { line_id?: string }, options?: ApiRequestOptions) => {
    const data = await request<{ factory_id: string; machines: Machine[] }>(
      `/v1/factories/${factoryId}/machines${qs(params)}`,
      options,
    );
    return { ...data, machines: sortByMachineName(data.machines) };
  },

  lines: (factoryId: string, params?: PaginationParams, options?: ApiRequestOptions) =>
    request<{ factory_id: string; lines: ProductionLine[] }>(
      `/v1/factories/${factoryId}/lines${qs(params)}`,
      options,
    ),

  /** Predictive maintenance: every machine's condition from its signs (the page must be switched on for the factory). */
  maintenance: (factoryId: string, params?: { line_id?: string; machine_id?: string }, options?: ApiRequestOptions) =>
    request<MaintenanceOverview>(`/v1/factories/${factoryId}/maintenance${qs(params)}`, options),
  maintenanceLog: (factoryId: string, params?: { machine_id?: string; limit?: number }, options?: ApiRequestOptions) =>
    request<{ factory_id: string; entries: MaintenanceEntry[] }>(`/v1/factories/${factoryId}/maintenance/log${qs(params)}`, options),
  addMaintenanceLog: (factoryId: string, body: { machine_id: string; done_at: string; kind: string; note?: string }) =>
    request<MaintenanceEntry>(`/v1/factories/${factoryId}/maintenance/log`, { method: 'POST', body: JSON.stringify(body) }),
  deleteMaintenanceLog: (factoryId: string, id: number) =>
    request<{ ok: true }>(`/v1/factories/${factoryId}/maintenance/log/${id}`, { method: 'DELETE' }),
  setServiceInterval: (factoryId: string, machineId: string, hours: number | null) =>
    request<{ machine_id: string; service_interval_hours: number | null }>(`/v1/factories/${factoryId}/machines/${machineId}/service-interval`, {
      method: 'PUT', body: JSON.stringify({ service_interval_hours: hours }),
    }),

  /** Temperature or vibration figures per machine for a window (the page must be switched on for the factory). */
  sensorFigures: (factoryId: string, kind: SensorKind, params?: DateRangeParams, options?: ApiRequestOptions) =>
    request<SensorFiguresResponse>(`/v1/factories/${factoryId}/metrics/${kind}${qs(params)}`, options),

  availability: async (factoryId: string, params?: DateRangeParams, options?: ApiRequestOptions) => {
    const data = await request<AvailabilityResponse>(
      `/v1/factories/${factoryId}/metrics/availability${qs(params)}`,
      options,
    );
    return { ...data, machines: sortByMachineName(data.machines) };
  },

  energy: async (factoryId: string, params?: DateRangeParams, options?: ApiRequestOptions) => {
    const data = await request<EnergyResponse>(
      `/v1/factories/${factoryId}/metrics/energy${qs(params)}`,
      options,
    );
    return { ...data, machines: sortByMachineName(data.machines) };
  },

  performance: async (factoryId: string, params?: DateRangeParams, options?: ApiRequestOptions) => {
    const data = await request<PerformanceResponse>(
      `/v1/factories/${factoryId}/metrics/performance${qs(params)}`,
      options,
    );
    return { ...data, machines: sortByMachineName(data.machines) };
  },

  production: async (factoryId: string, params?: DateRangeParams, options?: ApiRequestOptions) => {
    const data = await request<ProductionResponse>(
      `/v1/factories/${factoryId}/metrics/production${qs(params)}`,
      options,
    );
    return { ...data, machines: sortByMachineName(data.machines) };
  },

  uptime: async (factoryId: string, params?: DateRangeParams, options?: ApiRequestOptions) => {
    const data = await request<UptimeResponse>(
      `/v1/factories/${factoryId}/uptime${qs(params)}`,
      options,
    );
    return { ...data, machines: sortByMachineName(data.machines) };
  },

  shiftReportSchedule: (factoryId: string, options?: ApiRequestOptions) =>
    request<ShiftReportScheduleResponse>(
      `/v1/factories/${factoryId}/shift-report-schedule`,
      options,
    ),

  updateShiftReportSchedule: (
    factoryId: string,
    body: { enabled: boolean; recipient_emails: string[] },
    options?: ApiRequestOptions,
  ) =>
    request<ShiftReportScheduleResponse>(
      `/v1/factories/${factoryId}/shift-report-schedule`,
      { method: 'PUT', body: JSON.stringify(body), ...options },
    ),

  testShiftReportSchedule: (
    factoryId: string,
    body?: { recipient_emails?: string[] },
    options?: ApiRequestOptions,
  ) =>
    request<{ ok: boolean; recipients: string[]; message_id?: string }>(
      `/v1/factories/${factoryId}/shift-report-schedule/test`,
      { method: 'POST', body: JSON.stringify(body ?? {}), ...options },
    ),

  factoryNodes: (factoryId: string, options?: ApiRequestOptions) =>
    request<{ factory_id: string; nodes: FactoryNodeSummary[] }>(
      `/v1/factories/${factoryId}/nodes`,
      options,
    ),

  nodeDetail: (factoryId: string, deviceId: string, options?: ApiRequestOptions) =>
    request<NodeDetailResponse>(`/v1/factories/${factoryId}/nodes/${deviceId}`, options),

  replaceNodeSensorBindings: (
    factoryId: string,
    deviceId: string,
    bindings: SensorBinding[],
    options?: ApiRequestOptions,
  ) =>
    request<{ factory_id: string; device_id: string; bindings: SensorBinding[] }>(
      `/v1/factories/${factoryId}/nodes/${deviceId}/sensor-bindings`,
      { method: 'PUT', body: JSON.stringify({ bindings }), ...options },
    ),

  sensorBindings: (
    factoryId: string,
    params?: { device_id?: string; machine_id?: string },
    options?: ApiRequestOptions,
  ) =>
    request<{ factory_id: string; bindings: SensorBinding[] }>(
      `/v1/factories/${factoryId}/sensor-bindings${qs(params)}`,
      options,
    ),

  adminNodeDetail: (factoryId: string, deviceId: string, options?: ApiRequestOptions) =>
    request<NodeDetailResponse>(`/v1/admin/nodes/${factoryId}/${deviceId}`, options),

  /**
   * A device's sensors saved as one list (lib/board-sensors.ts): our staff (Nodes, Boards) or a factory's
   * Sensor mapping. 409 when they changed since `version` was read; 422 with `problems` by row.
   */
  saveDeviceSensors: (
    mode: 'admin' | 'factory',
    factoryId: string,
    deviceId: string,
    body: { version: string; rows: unknown[]; thresholds?: { on_amps: number; confirm_samples: number } },
    options?: ApiRequestOptions,
  ) =>
    request<{ factory_id: string; device_id: string; sensors: SensorsDetail; sent: boolean }>(
      mode === 'admin' ? `/v1/admin/nodes/${factoryId}/${deviceId}/sensors` : `/v1/factories/${factoryId}/nodes/${deviceId}/sensors`,
      { method: 'PUT', body: JSON.stringify(body), ...options },
    ),

  adminReplaceNodeSensorBindings: (
    factoryId: string,
    deviceId: string,
    bindings: SensorBinding[],
    options?: ApiRequestOptions,
  ) =>
    request<{ factory_id: string; device_id: string; bindings: SensorBinding[] }>(
      `/v1/admin/nodes/${factoryId}/${deviceId}/sensor-bindings`,
      { method: 'PUT', body: JSON.stringify({ bindings }), ...options },
    ),

  adminCreateLine: (
    factoryId: string,
    body: { line_id: string; name?: string },
    options?: ApiRequestOptions,
  ) =>
    request<{ factory_id: string; line: ProductionLine }>(
      `/v1/admin/factories/${factoryId}/lines`,
      { method: 'POST', body: JSON.stringify(body), ...options },
    ),

  adminCreateMachine: (
    factoryId: string,
    body: {
      /** Generated by the backend when left out (recommended): unique across factories. */
      machine_id?: string;
      line_id: string;
      name: string;
      type?: string;
      voltage_v?: number;
      target_cycle_time_sec?: number;
      target_units_per_hour?: number;
      rotations_per_unit?: number;
      unit_label?: string | null;
    },
    options?: ApiRequestOptions,
  ) =>
    request<{ factory_id: string; machine: Machine }>(
      `/v1/admin/factories/${factoryId}/machines`,
      { method: 'POST', body: JSON.stringify(body), ...options },
    ),

  // ── Calibration from the dashboard (factory admins) ──────────────────────────────
  calibrationContext: (factoryId: string, machineId: string, options?: ApiRequestOptions) =>
    request<CalibrationContext>(
      `/v1/factories/${factoryId}/calibration/machines/${encodeURIComponent(machineId)}`,
      options,
    ),

  /** One-minute current windows of a channel that began at or after `since`. */
  calibrationCurrentSamples: (
    factoryId: string,
    params: { binding_id: string; since: string },
    options?: ApiRequestOptions,
  ) =>
    request<CurrentSamplesResponse>(
      `/v1/factories/${factoryId}/calibration/current-samples?binding_id=${encodeURIComponent(params.binding_id)}&since=${encodeURIComponent(params.since)}`,
      options,
    ),

  /** A machine's proximity pulses since `since`, and the units its current setting makes of them. */
  calibrationCountSamples: (
    factoryId: string,
    params: { machine_id: string; since: string },
    options?: ApiRequestOptions,
  ) =>
    request<CountSamplesResponse>(
      `/v1/factories/${factoryId}/calibration/count-samples?machine_id=${encodeURIComponent(params.machine_id)}&since=${encodeURIComponent(params.since)}`,
      options,
    ),

  saveCurrentCalibration: (
    factoryId: string,
    bindingId: string,
    body: SaveCurrentCalibrationBody,
    options?: ApiRequestOptions,
  ) =>
    request<SaveCurrentCalibrationResponse>(
      `/v1/factories/${factoryId}/calibration/current/${encodeURIComponent(bindingId)}`,
      { method: 'PUT', body: JSON.stringify(body), ...options },
    ),

  saveCountCalibration: (
    factoryId: string,
    machineId: string,
    body: SaveCountCalibrationBody,
    options?: ApiRequestOptions,
  ) =>
    request<SaveCountCalibrationResponse>(
      `/v1/factories/${factoryId}/calibration/count/${encodeURIComponent(machineId)}`,
      { method: 'PUT', body: JSON.stringify(body), ...options },
    ),

  /** Change a machine's production unit: proximity pulses per unit and the unit name. */
  adminUpdateMachineUnits: (
    factoryId: string,
    machineId: string,
    body: { rotations_per_unit?: number; unit_label?: string | null },
    options?: ApiRequestOptions,
  ) =>
    request<{ factory_id: string; machine: Machine }>(
      `/v1/admin/factories/${factoryId}/machines/${encodeURIComponent(machineId)}`,
      { method: 'PATCH', body: JSON.stringify(body), ...options },
    ),

  adminRegisterDevice: (
    body: {
      factory_id: string;
      line_id: string;
      device_id: string;
      device_type?: string;
      bindings?: SensorBinding[];
    },
    options?: ApiRequestOptions,
  ) =>
    request<NodeDetailResponse>('/v1/admin/devices', {
      method: 'POST',
      body: JSON.stringify(body),
      ...options,
    }),

  activeAssignments: (factoryId: string, options?: ApiRequestOptions) =>
    request<ActiveAssignmentsResponse>(
      `/v1/factories/${factoryId}/active-assignments`,
      options,
    ),

  machineDailyTrend: (
    factoryId: string,
    machineId: string,
    params?: DateRangeParams,
    options?: ApiRequestOptions,
  ) =>
    request<MachineDailyTrendResponse>(
      `/v1/factories/${factoryId}/machines/${machineId}/daily-trend${qs(params)}`,
      options,
    ),

  machineLiveDays: (
    factoryId: string,
    machineId: string,
    options?: ApiRequestOptions,
  ) =>
    request<MachineLiveDaysResponse>(
      `/v1/factories/${factoryId}/machines/${machineId}/daily-trend/live`,
      options,
    ),

  factoryDailyAvailability: (factoryId: string, params?: DateRangeParams, options?: ApiRequestOptions) =>
    request<FactoryDailyAvailabilityResponse>(
      `/v1/factories/${factoryId}/metrics/daily-availability${qs(params)}`,
      options,
    ),

  quality: (
    factoryId: string,
    params?: DateRangeParams & PaginationParams & { machine_id?: string; line_id?: string },
    options?: ApiRequestOptions,
  ) =>
    request<{ factory_id: string; records: QualityRecord[] } & PaginatedMeta>(
      `/v1/factories/${factoryId}/quality${qs(params)}`,
      options,
    ),

  createQuality: (factoryId: string, body: CreateQualityInput, options?: ApiRequestOptions) =>
    request<QualityRecord>(`/v1/factories/${factoryId}/quality`, {
      method: 'POST',
      body: JSON.stringify(body),
      ...options,
    }),

  updateQuality: (
    factoryId: string,
    recordId: string,
    body: Partial<CreateQualityInput>,
    options?: ApiRequestOptions,
  ) =>
    request<QualityRecord>(`/v1/factories/${factoryId}/quality/${recordId}`, {
      method: 'PUT',
      body: JSON.stringify(body),
      ...options,
    }),

  deleteQuality: (factoryId: string, recordId: string, options?: ApiRequestOptions) =>
    request<void>(`/v1/factories/${factoryId}/quality/${recordId}`, {
      method: 'DELETE',
      ...options,
    }),

  configurations: (
    factoryId: string,
    params?: PaginationParams & { machine_id?: string; line_id?: string },
    options?: ApiRequestOptions,
  ) =>
    request<{ factory_id: string; configurations: MachineConfiguration[] } & PaginatedMeta>(
      `/v1/factories/${factoryId}/configurations${qs(params)}`,
      options,
    ),

  createConfiguration: (
    factoryId: string,
    body: CreateConfigurationInput,
    options?: ApiRequestOptions,
  ) =>
    request<
      MachineConfiguration | { factory_id: string; configurations: MachineConfiguration[] }
    >(`/v1/factories/${factoryId}/configurations`, {
      method: 'POST',
      body: JSON.stringify(body),
      ...options,
    }),

  updateConfiguration: (
    factoryId: string,
    configId: string,
    body: Partial<CreateConfigurationInput>,
    options?: ApiRequestOptions,
  ) =>
    request<MachineConfiguration>(`/v1/factories/${factoryId}/configurations/${configId}`, {
      method: 'PUT',
      body: JSON.stringify(body),
      ...options,
    }),

  deleteConfiguration: (factoryId: string, configId: string, options?: ApiRequestOptions) =>
    request<void>(`/v1/factories/${factoryId}/configurations/${configId}`, {
      method: 'DELETE',
      ...options,
    }),

  configProfiles: (
    factoryId: string,
    params?: { machine_id?: string },
    options?: ApiRequestOptions,
  ) =>
    request<{ factory_id: string; profiles: MachineConfigProfile[] }>(
      `/v1/factories/${factoryId}/config-profiles${qs(params)}`,
      options,
    ),

  createConfigProfile: (
    factoryId: string,
    body: CreateConfigProfileInput,
    options?: ApiRequestOptions,
  ) =>
    request<MachineConfigProfile | { factory_id: string; profiles: MachineConfigProfile[] }>(
      `/v1/factories/${factoryId}/config-profiles`,
      {
        method: 'POST',
        body: JSON.stringify(body),
        ...options,
      },
    ),

  updateConfigProfile: (
    factoryId: string,
    profileId: string,
    body: Partial<CreateConfigProfileInput>,
    options?: ApiRequestOptions,
  ) =>
    request<MachineConfigProfile>(`/v1/factories/${factoryId}/config-profiles/${profileId}`, {
      method: 'PUT',
      body: JSON.stringify(body),
      ...options,
    }),

  deleteConfigProfile: (factoryId: string, profileId: string, options?: ApiRequestOptions) =>
    request<void>(`/v1/factories/${factoryId}/config-profiles/${profileId}`, {
      method: 'DELETE',
      ...options,
    }),

  applyConfigProfile: (factoryId: string, profileId: string, options?: ApiRequestOptions) =>
    request<MachineConfigProfile>(
      `/v1/factories/${factoryId}/config-profiles/${profileId}/apply`,
      { method: 'POST', body: '{}', ...options },
    ),

  workers: (
    factoryId: string,
    params?: PaginationParams & { status?: string },
    options?: ApiRequestOptions,
  ) =>
    request<{ factory_id: string; workers: Worker[] } & PaginatedMeta>(
      `/v1/factories/${factoryId}/workers${qs(params)}`,
      options,
    ),

  createWorker: (factoryId: string, body: CreateWorkerInput, options?: ApiRequestOptions) =>
    request<Worker>(`/v1/factories/${factoryId}/workers`, {
      method: 'POST',
      body: JSON.stringify(body),
      ...options,
    }),

  updateWorker: (
    factoryId: string,
    workerId: string,
    body: Partial<CreateWorkerInput>,
    options?: ApiRequestOptions,
  ) =>
    request<Worker>(`/v1/factories/${factoryId}/workers/${workerId}`, {
      method: 'PUT',
      body: JSON.stringify(body),
      ...options,
    }),

  /**
   * Delete a worker. One with attendance on record (or in a factory with the Team app on) is never deleted: they
   * are kept and marked as left, and the answer says so ({ left: true }); else nothing comes back.
   */
  deleteWorker: (factoryId: string, workerId: string, options?: ApiRequestOptions) =>
    request<{ worker_id: string; status: string; left: true } | undefined>(`/v1/factories/${factoryId}/workers/${workerId}`, {
      method: 'DELETE',
      ...options,
    }),

  schedules: (
    factoryId: string,
    params?: PaginationParams & {
      from?: string;
      to?: string;
      worker_id?: string;
      shift?: string;
      status?: string;
    },
    options?: ApiRequestOptions,
  ) =>
    request<{ factory_id: string; schedules: WorkerSchedule[] } & PaginatedMeta>(
      `/v1/factories/${factoryId}/schedules${qs(params)}`,
      options,
    ),

  createSchedule: (factoryId: string, body: CreateScheduleInput, options?: ApiRequestOptions) =>
    request<WorkerSchedule>(`/v1/factories/${factoryId}/schedules`, {
      method: 'POST',
      body: JSON.stringify(body),
      ...options,
    }),

  updateSchedule: (
    factoryId: string,
    scheduleId: string,
    body: Partial<CreateScheduleInput>,
    options?: ApiRequestOptions,
  ) =>
    request<WorkerSchedule>(`/v1/factories/${factoryId}/schedules/${scheduleId}`, {
      method: 'PUT',
      body: JSON.stringify(body),
      ...options,
    }),

  deleteSchedule: (factoryId: string, scheduleId: string, options?: ApiRequestOptions) =>
    request<void>(`/v1/factories/${factoryId}/schedules/${scheduleId}`, {
      method: 'DELETE',
      ...options,
    }),

  alertSettings: (factoryId: string, options?: ApiRequestOptions) =>
    request<AlertSettings>(`/v1/factories/${factoryId}/alert-settings`, options),

  updateAlertSettings: (
    factoryId: string,
    body: Partial<
      Omit<
        AlertSettings,
        | 'factory_id'
        | 'updated_at'
        | 'mobile_configured'
        | 'alertops_configured'
        | 'board_email_configured'
        | 'board_email_from'
      >
    >,
    options?: ApiRequestOptions,
  ) =>
    request<AlertSettings>(`/v1/factories/${factoryId}/alert-settings`, {
      method: 'PUT',
      body: JSON.stringify(body),
      ...options,
    }),

  notifications: (
    factoryId: string,
    params?: PaginationParams & { type?: string },
    options?: ApiRequestOptions,
  ) =>
    request<{ factory_id: string; notifications: NotificationItem[] } & PaginatedMeta>(
      `/v1/factories/${factoryId}/notifications${qs(params)}`,
      options,
    ),

  sendTestNotification: (
    factoryId: string,
    body: { phone: string; message?: string },
    options?: ApiRequestOptions,
  ) =>
    request<{ ok: boolean; channel: string; error: string | null }>(
      `/v1/factories/${factoryId}/notifications/test`,
      { method: 'POST', body: JSON.stringify(body), ...options },
    ),

  sendTestPush: (
    factoryId: string,
    body: { worker_id: string; message?: string },
    options?: ApiRequestOptions,
  ) =>
    request<{
      ok: boolean;
      channel: string;
      error: string | null;
      recipient_count: number | null;
    }>(`/v1/factories/${factoryId}/notifications/test-push`, {
      method: 'POST',
      body: JSON.stringify(body),
      ...options,
    }),

  sendTestBoardAlertEmail: (factoryId: string, options?: ApiRequestOptions) =>
    request<{
      ok: boolean;
      sent: number;
      failed: number;
      from_email: string;
      results: Array<{ email: string; ok: boolean; error: string | null; from_email?: string }>;
    }>(`/v1/factories/${factoryId}/board-alerts/test`, { method: 'POST', body: '{}', ...options }),

  downtimeReasons: (factoryId: string, options?: ApiRequestOptions) =>
    request<import('./stop-reasons').FactoryStopReasons>(
      `/v1/factories/${factoryId}/downtime-reasons`,
      options,
    ),

  /** Set a machine's own stop reasons (lib/stop-reasons.ts): the whole list, in order, as it is to be. */
  setStopReasons: (factoryId: string, machineId: string, reasons: string[]) =>
    request<{ machine_id: string; reasons: DowntimeReason[] }>(
      `/v1/factories/${encodeURIComponent(factoryId)}/machines/${encodeURIComponent(machineId)}/stop-reasons`, { method: 'PUT', body: JSON.stringify({ reasons }) },
    ),

  downtimeReports: (
    factoryId: string,
    params?: DateRangeParams & PaginationParams & { machine_id?: string },
    options?: ApiRequestOptions,
  ) =>
    request<{ factory_id: string; reports: DowntimeReport[] } & PaginatedMeta>(
      `/v1/factories/${factoryId}/downtime-reports${qs(params)}`,
      options,
    ),

  setDowntimeReason: (
    factoryId: string,
    reportId: string,
    body: { reason_code: string },
    options?: ApiRequestOptions,
  ) =>
    request<DowntimeReport>(`/v1/factories/${factoryId}/downtime-reports/${reportId}`, {
      method: 'PUT',
      body: JSON.stringify(body),
      ...options,
    }),

  /** Confirm (or take back) that a stop was fixed; first confirmation stands. Factory admins. */
  setDowntimeFixed: (factoryId: string, reportId: string, fixed: boolean, options?: ApiRequestOptions) =>
    request<DowntimeReport>(
      `/v1/factories/${factoryId}/downtime-reports/${encodeURIComponent(reportId)}/fixed`,
      { method: 'PUT', body: JSON.stringify({ fixed }), ...options },
    ),

  /** How the stops that began in [from, to) were followed up (at most 92 days). */
  stopFollowUp: (factoryId: string, params: { from: string; to: string }, options?: ApiRequestOptions) =>
    request<StopFollowUp>(
      `/v1/factories/${factoryId}/stop-follow-up?from=${encodeURIComponent(params.from)}&to=${encodeURIComponent(params.to)}`,
      options,
    ),

  /** A day's stops for the Alerts app's Stop summary (lib/stop-summary.ts); `day` "YYYY-MM-DD" in factory time. */
  stopSummary: (factoryId: string, params: { day: string; limit?: number }, options?: ApiRequestOptions) =>
    request<StopSummary>(
      `/v1/factories/${factoryId}/stop-summary?day=${encodeURIComponent(params.day)}${params.limit ? `&limit=${params.limit}` : ''}`,
      options,
    ),

  // ── Team: attendance from the fingerprint terminal, and the factory's workers (lib/attendance.ts) ──
  // Every call answers 404 while the factory's Attendance switch is off, 403 `subscription_ended` after its
  // subscription has ended; a refusal the app says in plain words carries a `code`.
  /** Today: the counts and one row per worker. */
  attendanceToday: (factoryId: string, options?: ApiRequestOptions) =>
    request<AttendanceToday>(`/v1/factories/${factoryId}/attendance/today`, options),

  /** Each worker with their fingers and consent, and the factory's terminals. */
  attendanceWorkers: (factoryId: string, options?: ApiRequestOptions) =>
    request<AttendanceWorkers>(`/v1/factories/${factoryId}/attendance/workers`, options),

  /** Start registering a finger: the request to poll. `consent: true` records the worker's consent with it. */
  attendanceRegisterFinger: (factoryId: string, workerId: string, body: { consent?: true; board_id?: string } = {}, options?: ApiRequestOptions) =>
    request<{ request: TerminalRequest }>(`/v1/factories/${factoryId}/attendance/workers/${encodeURIComponent(workerId)}/fingers`, {
      method: 'POST', body: JSON.stringify(body), ...options,
    }),

  /** Start removing a finger: it is "removing" until the terminal confirms. */
  attendanceRemoveFinger: (factoryId: string, workerId: string, finger: number, options?: ApiRequestOptions) =>
    request<{ finger: WorkerFinger; sent: boolean }>(`/v1/factories/${factoryId}/attendance/workers/${encodeURIComponent(workerId)}/fingers/${finger}`, {
      method: 'DELETE', ...options,
    }),

  /** Put a worker on a shift (null: on none) for one day alone; their usual shift stays as it is. */
  attendanceSetDayShift: (factoryId: string, workerId: string, day: string, shiftId: string | null, options?: ApiRequestOptions) =>
    request<WorkerShiftDays>(`/v1/factories/${factoryId}/attendance/workers/${encodeURIComponent(workerId)}/shift-days/${encodeURIComponent(day)}`, {
      method: 'PUT', body: JSON.stringify({ shift_id: shiftId }), ...options,
    }),

  /** Take a day's own shift back: the worker is on their usual shift that day again. */
  attendanceClearDayShift: (factoryId: string, workerId: string, day: string, options?: ApiRequestOptions) =>
    request<WorkerShiftDays>(`/v1/factories/${factoryId}/attendance/workers/${encodeURIComponent(workerId)}/shift-days/${encodeURIComponent(day)}`, {
      method: 'DELETE', ...options,
    }),

  /** The leaves that stand, from a month back on; who can be given one. For the factory's admins and operators (and our staff). */
  attendanceLeaves: (factoryId: string, options?: ApiRequestOptions) =>
    request<Leaves>(`/v1/factories/${factoryId}/attendance/leaves`, options),

  /** Put a worker (or everybody: a holiday) on leave from one day to another. */
  attendanceAddLeave: (
    factoryId: string,
    body: { everybody?: true; worker_id?: string; from: string; to: string; note?: string },
    options?: ApiRequestOptions,
  ) =>
    request<{ leave: Leave }>(`/v1/factories/${factoryId}/attendance/leaves`, { method: 'POST', body: JSON.stringify(body), ...options }),

  /** Take a leave back: it is kept on record and counts for nothing from then on. */
  attendanceCancelLeave: (factoryId: string, leaveId: number, options?: ApiRequestOptions) =>
    request<{ leave: Leave & { cancelled: true } }>(`/v1/factories/${factoryId}/attendance/leaves/${leaveId}`, { method: 'DELETE', ...options }),

  /** The worker left: kept and marked, their fingers taken off the terminal. */
  attendanceWorkerLeft: (factoryId: string, workerId: string, options?: ApiRequestOptions) =>
    request<{ worker_id: string; status: string; fingers_removing: number[] }>(`/v1/factories/${factoryId}/attendance/workers/${encodeURIComponent(workerId)}/left`, {
      method: 'POST', body: '{}', ...options,
    }),

  /** A worker's days of a month ('YYYY-MM'), with stays and marks. */
  attendanceWorkerDays: (factoryId: string, workerId: string, month: string, options?: ApiRequestOptions) =>
    request<WorkerDays>(`/v1/factories/${factoryId}/attendance/workers/${encodeURIComponent(workerId)}/days?month=${encodeURIComponent(month)}`, options),

  /** Where a registration or a removal stands. */
  attendanceRequest: (factoryId: string, requestId: string, options?: ApiRequestOptions) =>
    request<{ request: TerminalRequest }>(`/v1/factories/${factoryId}/attendance/requests/${encodeURIComponent(requestId)}`, options),

  /** Stop a registration on the terminal. */
  attendanceCancelRequest: (factoryId: string, requestId: string, options?: ApiRequestOptions) =>
    request<{ request: TerminalRequest }>(`/v1/factories/${factoryId}/attendance/requests/${encodeURIComponent(requestId)}/cancel`, {
      method: 'POST', body: '{}', ...options,
    }),

  /** A correction by hand, with its reason: an entry or exit added, a punch turned, cancelled or given to a worker. */
  attendanceCorrect: (factoryId: string, body: CorrectionBody, options?: ApiRequestOptions) =>
    request<{ correction: { correction_id: number; kind: string } }>(`/v1/factories/${factoryId}/attendance/corrections`, {
      method: 'POST', body: JSON.stringify(body), ...options,
    }),

  /** An admin's word on a presence punch the terminal recorded as missed (To fix): present all the same, or not. */
  attendanceReviewCheck: (factoryId: string, body: CheckReviewBody, options?: ApiRequestOptions) =>
    request<{ review: { worker_id: string; due_at: string; present: boolean } }>(`/v1/factories/${factoryId}/attendance/checks/review`, {
      method: 'POST', body: JSON.stringify(body), ...options,
    }),

  /** What an admin has to put right. */
  attendanceToFix: (factoryId: string, options?: ApiRequestOptions) =>
    request<ToFix>(`/v1/factories/${factoryId}/attendance/to-fix`, options),

  /** The month's sheet: one row per worker. */
  attendanceMonth: (factoryId: string, month: string, options?: ApiRequestOptions) =>
    request<MonthSheet>(`/v1/factories/${factoryId}/attendance/month?month=${encodeURIComponent(month)}`, options),

  /** The same sheet for its file: this call is what the audit log records, so the file is built from its answer alone. */
  attendanceMonthDownload: (factoryId: string, month: string, options?: ApiRequestOptions) =>
    request<MonthSheet>(`/v1/factories/${factoryId}/attendance/month/download`, {
      method: 'POST', body: JSON.stringify({ month }), ...options,
    }),

  /** The reminder to punch: its setting, whom it reaches, how the last one went. */
  attendanceReminder: (factoryId: string, options?: ApiRequestOptions) =>
    request<PunchReminder>(`/v1/factories/${factoryId}/attendance/reminder`, options),

  /** Set it: how long before each shift (0: off) and in which language. Only what is sent changes. */
  attendanceSetReminder: (factoryId: string, body: { minutes?: number; language?: ReminderLanguage }, options?: ApiRequestOptions) =>
    request<PunchReminder>(`/v1/factories/${factoryId}/attendance/reminder`, {
      method: 'PUT', body: JSON.stringify(body), ...options,
    }),

  /** The working hours the factory defines, for its workers to be given: the whole list. For its admins and its operator. */
  attendanceSetWorkTimes: (factoryId: string, times: readonly string[], options?: ApiRequestOptions) =>
    request<{ factory_id: string; work_times_choices: string[] }>(`/v1/factories/${factoryId}/attendance/work-times`, {
      method: 'PUT', body: JSON.stringify({ times }), ...options,
    }),

  /**
   * How many presence punches a shift a worker is asked for, 1 to 8. For the factory's admins and its operator; the
   * terminal is told within a few seconds.
   */
  attendanceSetCheckTimes: (factoryId: string, workerId: string, times: number, options?: ApiRequestOptions) =>
    request<{ worker_id: string; check_times: number; check_choices: CheckChoices }>(
      `/v1/factories/${factoryId}/attendance/workers/${encodeURIComponent(workerId)}/check-every`,
      { method: 'PUT', body: JSON.stringify({ times }), ...options },
    ),

  /** The factory's presence punches: the setting, each terminal's part in it, the last message. */
  attendanceChecks: (factoryId: string, options?: ApiRequestOptions) =>
    request<PresenceChecks>(`/v1/factories/${factoryId}/attendance/checks`, options),

  /** Set them (our super admin alone): the minutes a worker gets (0: none), whether a WhatsApp message asks. Only what is sent changes. */
  attendanceSetChecks: (factoryId: string, body: { minutes?: number; remind_min?: number }, options?: ApiRequestOptions) =>
    request<PresenceChecks>(`/v1/factories/${factoryId}/attendance/checks`, {
      method: 'PUT', body: JSON.stringify(body), ...options,
    }),

  /** Stage only: a touch on the simulated terminal, as this worker. */
  attendanceSimTouch: (factoryId: string, body: { worker_id: string } | { finger: number }, options?: ApiRequestOptions) =>
    request<{ board_id: string; finger: number }>(`/v1/factories/${factoryId}/attendance/sim/touch`, {
      method: 'POST', body: JSON.stringify(body), ...options,
    }),

  // ── Results: what the service gave the factory back ───────────────────────────────
  /** A month's results ('YYYY-MM'; this month when left out). Rupees only for admins and staff. */
  results: (factoryId: string, month?: string, options?: ApiRequestOptions) =>
    request<ResultsResponse>(
      `/v1/factories/${factoryId}/results${month ? `?month=${encodeURIComponent(month)}` : ''}`,
      options,
    ),

  saveResultsSettings: (factoryId: string, body: Partial<ResultsSettings>, options?: ApiRequestOptions) =>
    request<{ settings: ResultsSettings }>(`/v1/factories/${factoryId}/results/settings`, {
      method: 'PUT',
      body: JSON.stringify(body),
      ...options,
    }),

  /** The first-week rollout checklist (shown to admins and staff until every machine is live). */
  setupProgress: (factoryId: string, options?: ApiRequestOptions) =>
    request<SetupProgress>(`/v1/factories/${factoryId}/setup-progress`, options),

  configSelections: (
    factoryId: string,
    params?: PaginationParams & { machine_id?: string; latest?: string },
    options?: ApiRequestOptions,
  ) =>
    request<{ factory_id: string; selections: ConfigSelection[]; total: number }>(
      `/v1/factories/${factoryId}/config-selections${qs(params)}`,
      options,
    ),

  factoryUsers: (
    factoryId: string,
    params?: PaginationParams & { status?: string },
    options?: ApiRequestOptions,
  ) =>
    request<{ factory_id: string; users: import('./auth-types').AuthUser[] } & PaginatedMeta>(
      `/v1/factories/${factoryId}/users${qs(params)}`,
      options,
    ),

  /** A factory's admins manage its team: add an account (an admin of a company's factory becomes the company's). */
  factoryCreateUser: (
    factoryId: string,
    body: { username: string; password: string; email?: string | null; phone?: string | null; role: 'admin' | 'operator' | 'employee' },
    options?: ApiRequestOptions,
  ) =>
    request<import('./auth-types').AuthUser & { welcome_email: { sent: boolean; error?: string } | null }>(
      `/v1/factories/${factoryId}/users`,
      { method: 'POST', body: JSON.stringify(body), ...options },
    ),

  factoryUpdateUser: (
    factoryId: string,
    userId: string,
    body: { status?: 'active' | 'disabled'; role?: 'admin' | 'operator' | 'employee'; phone?: string | null },
    options?: ApiRequestOptions,
  ) =>
    request<import('./auth-types').AuthUser>(`/v1/factories/${factoryId}/users/${userId}`, {
      method: 'PATCH', body: JSON.stringify(body), ...options,
    }),

  factorySetUserPassword: (factoryId: string, userId: string, password: string, options?: ApiRequestOptions) =>
    request<import('./auth-types').AuthUser>(`/v1/factories/${factoryId}/users/${userId}/password`, {
      method: 'POST', body: JSON.stringify({ password }), ...options,
    }),

  factoryDeleteUser: (factoryId: string, userId: string, options?: ApiRequestOptions) =>
    request<{ ok: true }>(`/v1/factories/${factoryId}/users/${userId}`, { method: 'DELETE', ...options }),

  approveUser: (factoryId: string, userId: string, options?: ApiRequestOptions) =>
    request<import('./auth-types').AuthUser>(
      `/v1/factories/${factoryId}/users/${userId}/approve`,
      { method: 'PATCH', body: '{}', ...options },
    ),

  adminFactories: (options?: ApiRequestOptions) =>
    request<{ factories: Factory[] }>('/v1/admin/factories', options),

  /** The factories this account can be at: a company's admin, all of its company's. */
  authPlants: (options?: ApiRequestOptions) =>
    request<{ plants: { factory_id: string; name: string }[]; current: string | null }>('/v1/auth/plants', options),

  /** A one-time pass to another factory of the company: opening `url` signs in there. */
  authSwitch: (factoryId: string, options?: ApiRequestOptions) =>
    request<{ factory_id: string; url: string; expires_in: number }>('/v1/auth/switch', {
      method: 'POST', body: JSON.stringify({ factory_id: factoryId }), ...options,
    }),

  /** The companies, each with its factories (the onboarding form's first step). */
  adminCompanies: (options?: ApiRequestOptions) =>
    request<{ companies: import('./onboarding').CompanyOption[] }>('/v1/admin/companies', options),

  adminUsers: (
    params?: PaginationParams & { factory_id?: string; status?: string },
    options?: ApiRequestOptions,
  ) =>
    request<{ users: import('./auth-types').AuthUser[] } & PaginatedMeta>(
      `/v1/admin/users${qs(params)}`,
      options,
    ),

  /** The demo invites sent (/internal/demo-invites), newest first, with the demo factory. Staff only. */
  adminDemoInvites: (options?: ApiRequestOptions) =>
    request<import('./demo-invites').DemoInvitesResponse>('/v1/admin/demo-invites', options),

  /** The demo invite email for what the form holds so far; nothing is made or sent. Staff only. */
  adminPreviewDemoInvite: (body: Partial<import('./demo-invites').DemoInviteForm>, options?: ApiRequestOptions) =>
    request<import('./demo-invites').DemoInvitePreview>('/v1/admin/demo-invites/preview', {
      method: 'POST', body: JSON.stringify(body), ...options,
    }),

  /**
   * Invite a prospect into the demo factory as its admin and email them (409 `invited` when they were invited
   * already: `resend: true` sends again with a new password). Staff who may write only.
   */
  adminSendDemoInvite: (
    body: import('./demo-invites').DemoInviteForm & { resend?: boolean },
    options?: ApiRequestOptions,
  ) =>
    request<import('./demo-invites').DemoInviteSendResult>('/v1/admin/demo-invites', {
      method: 'POST', body: JSON.stringify(body), ...options,
    }),

  /** A factory with its first admins; each admin is emailed their sign-in details. */
  /** A whole factory in one go (/internal/onboard): created all or nothing. Staff only. */
  adminSetupFactory: (body: import('./onboarding').SetupRequest, options?: ApiRequestOptions) =>
    request<import('./onboarding').SetupResponse>('/v1/admin/factories/setup', {
      method: 'POST', body: JSON.stringify(body), ...options,
    }),

  /** Switch factory pages / page sections (keys from adminDisplayCatalog). Staff only. */
  adminUpdateFactoryFeatures: (
    factoryId: string,
    features: Record<string, boolean>,
    options?: ApiRequestOptions,
  ) =>
    // `display`: the switches resolved with what the factory has (a camera turns the Cameras page on).
    request<{ factory_id: string; features: Record<string, boolean>; display?: Record<string, boolean> }>(
      `/v1/admin/factories/${factoryId}/features`,
      { method: 'PATCH', body: JSON.stringify(features), ...options },
    ),

  /**
   * Set a factory's accent colour and/or logo (staff only). null clears; a
   * field left out is unchanged. Logo: PNG / JPEG / WebP, base64, up to 200 KB.
   */
  adminUpdateFactoryBranding: (
    factoryId: string,
    body: { accent_color?: string | null; logo?: { type: string; data: string } | null },
    options?: ApiRequestOptions,
  ) =>
    request<{ factory_id: string; branding: import('./branding').FactoryBranding }>(
      `/v1/admin/factories/${factoryId}/branding`,
      { method: 'PUT', body: JSON.stringify(body), ...options },
    ),

  /** Set or clear the partner (machine dealer, electrician) who referred a factory. Staff only. */
  /** The company a factory belongs to (staff): an existing one, a new one by name, or none. */
  adminSetFactoryCompany: (
    factoryId: string,
    body: { company_id: string | null } | { name: string },
    options?: ApiRequestOptions,
  ) =>
    request<{ factory_id: string; company: { company_id: string; name: string } | null; admins: string[] }>(
      `/v1/admin/factories/${factoryId}/company`,
      { method: 'PUT', body: JSON.stringify(body), ...options },
    ),

  /** Which AI models may see the camera pictures of a factory's organisation. Staff read it. */
  adminAiModels: (factoryId: string, options?: ApiRequestOptions) =>
    request<import('./ai-models').AiModels>(`/v1/admin/factories/${factoryId}/ai-models`, options),

  /** Switch some of them on or off, for every plant of the organisation. Our super admin only. */
  adminSetAiModels: (factoryId: string, switches: Record<string, boolean>, options?: ApiRequestOptions) =>
    request<import('./ai-models').AiModels>(`/v1/admin/factories/${factoryId}/ai-models`, {
      method: 'PATCH', body: JSON.stringify(switches), ...options,
    }),

  adminSetFactoryReferral: (factoryId: string, referredBy: string | null, options?: ApiRequestOptions) =>
    request<{ factory_id: string; referred_by: string | null }>(
      `/v1/admin/factories/${factoryId}/referral`,
      { method: 'PUT', body: JSON.stringify({ referred_by: referredBy }), ...options },
    ),

  /** A factory's subscription: its state and every period. Staff only. */
  adminSubscription: (factoryId: string, options?: ApiRequestOptions) =>
    request<SubscriptionResponse>(`/v1/admin/factories/${factoryId}/subscription`, options),

  /** Add a subscription period (a renewal is the next one). Staff only. */
  adminAddSubscriptionPeriod: (factoryId: string, body: PeriodBody, options?: ApiRequestOptions) =>
    request<SubscriptionResponse & { period: SubscriptionPeriod }>(
      `/v1/admin/factories/${factoryId}/subscription/periods`,
      { method: 'POST', body: JSON.stringify(body), ...options },
    ),

  /** Change a subscription period. Staff only. */
  adminUpdateSubscriptionPeriod: (factoryId: string, periodId: number, body: Partial<PeriodBody>, options?: ApiRequestOptions) =>
    request<SubscriptionResponse & { period: SubscriptionPeriod }>(
      `/v1/admin/factories/${factoryId}/subscription/periods/${periodId}`,
      { method: 'PUT', body: JSON.stringify(body), ...options },
    ),

  /** Remove a subscription period. Staff only. */
  adminDeleteSubscriptionPeriod: (factoryId: string, periodId: number, options?: ApiRequestOptions) =>
    request<SubscriptionResponse & { deleted: boolean }>(
      `/v1/admin/factories/${factoryId}/subscription/periods/${periodId}`,
      { method: 'DELETE', ...options },
    ),

  /** Every page that can be switched per factory, with its sections. Staff only. */
  adminDisplayCatalog: (options?: ApiRequestOptions) =>
    request<{ pages: import('./display').DisplayPage[] }>('/v1/admin/display-catalog', options),

  adminSummary: (params?: { stale_minutes?: number }, options?: ApiRequestOptions) =>
    request<{
      factory_count: number;
      device_count: number;
      device_stale_count: number;
      stale_threshold_minutes: number;
    }>(`/v1/admin/summary${qs(params)}`, options),

  adminShiftReportJob: (options?: ApiRequestOptions) =>
    request<ShiftReportAdminOverview>('/v1/admin/jobs/shift-reports', options),

  adminUpdateShiftReportJob: (
    body: { enabled: boolean; tick_minutes?: number },
    options?: ApiRequestOptions,
  ) =>
    request<ShiftReportAdminOverview>('/v1/admin/jobs/shift-reports', {
      method: 'PUT',
      body: JSON.stringify(body),
      ...options,
    }),

  adminRunShiftReportJob: (options?: ApiRequestOptions) =>
    request<{ ran_at: string; results: unknown[] }>('/v1/admin/jobs/shift-reports/run', {
      method: 'POST',
      body: '{}',
      ...options,
    }),

  adminSendFactoryShiftReport: (
    factoryId: string,
    body?: { recipient_emails?: string[] },
    options?: ApiRequestOptions,
  ) =>
    request<{ ok: boolean; factory_id: string; recipients: string[]; message_id?: string }>(
      `/v1/admin/factories/${factoryId}/shift-reports/send-now`,
      { method: 'POST', body: JSON.stringify(body ?? {}), ...options },
    ),

  adminHealth: (params?: { stale_minutes?: number }, options?: ApiRequestOptions) =>
    request<{
      postgres: string;
      checked_at: string;
      error?: string;
      summary?: {
        factory_count: number;
        device_count: number;
        device_stale_count: number;
        stale_threshold_minutes: number;
      };
      /** The server's disk, database growth and machines (null: not known here). */
      capacity?: Capacity | null;
      aggregator?: {
        pending_failures: number;
        failures_since: string | null;
        last_pass_at: string | null;
        last_stats: Record<string, unknown>;
        updated_at: string | null;
      } | null;
    }>(`/v1/admin/health${qs(params)}`, options),

  /** A factory's WiFi networks and where each of its boards stands (its admins and the super admin). */
  factoryWifi: (factoryId: string, options?: ApiRequestOptions) =>
    request<WifiPage>(`/v1/factories/${encodeURIComponent(factoryId)}/wifi`, options),

  /** Save a factory's WiFi networks: sent at once to every board placed in it. */
  saveFactoryWifi: (factoryId: string, networks: WifiNetwork[], options?: ApiRequestOptions) =>
    request<WifiPage>(`/v1/factories/${encodeURIComponent(factoryId)}/wifi`, {
      method: 'PUT', body: JSON.stringify({ networks }), ...options,
    }),

  /** The factory's support tickets (lib/support.ts): its admins see all of them, everyone else the ones they raised. */
  supportTickets: (factoryId: string, options?: ApiRequestOptions) =>
    request<SupportTicketsResponse>(`/v1/factories/${encodeURIComponent(factoryId)}/support/tickets`, options),

  /** Raise a ticket: emailed to our support inbox at once. */
  raiseSupportTicket: (factoryId: string, body: NewTicket) =>
    request<TicketThread>(`/v1/factories/${encodeURIComponent(factoryId)}/support/tickets`, { method: 'POST', body: JSON.stringify(body) }),

  supportTicket: (factoryId: string, ticketId: string, options?: ApiRequestOptions) =>
    request<TicketThread>(`/v1/factories/${encodeURIComponent(factoryId)}/support/tickets/${encodeURIComponent(ticketId)}`, options),

  /** A reply from the factory: the ticket is open again. */
  replySupportTicket: (factoryId: string, ticketId: string, message: string) =>
    request<TicketThread>(`/v1/factories/${encodeURIComponent(factoryId)}/support/tickets/${encodeURIComponent(ticketId)}/messages`, {
      method: 'POST', body: JSON.stringify({ message }),
    }),

  resolveSupportTicket: (factoryId: string, ticketId: string) =>
    request<{ ticket: SupportTicket }>(`/v1/factories/${encodeURIComponent(factoryId)}/support/tickets/${encodeURIComponent(ticketId)}/resolve`, {
      method: 'POST', body: '{}',
    }),

  /** Every factory's tickets for our staff, waiting on us first. */
  adminSupportTickets: (options?: ApiRequestOptions) =>
    request<StaffSupportTicketsResponse>('/v1/admin/support/tickets', options),

  adminSupportTicket: (ticketId: string, options?: ApiRequestOptions) =>
    request<TicketThread<StaffSupportTicket>>(`/v1/admin/support/tickets/${encodeURIComponent(ticketId)}`, options),

  /** Our reply (our admins): emailed to whoever raised the ticket; `resolve` marks it solved with it. */
  adminReplySupportTicket: (ticketId: string, body: { message: string; resolve: boolean }) =>
    request<TicketThread<StaffSupportTicket> & { emailed: boolean }>(`/v1/admin/support/tickets/${encodeURIComponent(ticketId)}/messages`, {
      method: 'POST', body: JSON.stringify(body),
    }),

  adminSetSupportStatus: (ticketId: string, status: TicketStatus) =>
    request<{ ticket: StaffSupportTicket }>(`/v1/admin/support/tickets/${encodeURIComponent(ticketId)}/status`, {
      method: 'PUT', body: JSON.stringify({ status }),
    }),

  /** A board's WiFi as on a phone (lib/board-wifi.ts): from ops (scope null: our super admin) or its factory's WiFi page. */
  boardWifi: (scope: WifiScope, boardId: string, options?: ApiRequestOptions) =>
    request<BoardWifi>(boardWifiPath(scope, boardId), options),

  /** Scan, connect and retry (everyone of its factory); add and forget (its admins): sent to the board at once. */
  boardWifiAction: (scope: WifiScope, boardId: string, what: BoardWifiAction, body: Record<string, unknown> = {}) =>
    request<BoardWifi>(`${boardWifiPath(scope, boardId)}/${what}`, { method: 'POST', body: JSON.stringify(body) }),

  /** A camera's live view (lib/live.ts): the camera told to start, and a link to its stream. */
  startLive: (scope: LiveScope, boardId: string) =>
    request<LiveStart>(livePath(scope, boardId), { method: 'POST', body: JSON.stringify({}) }),
  /** How the live view is going: frames arriving, how many a second, who watches. */
  liveStatus: (scope: LiveScope, boardId: string, options?: ApiRequestOptions) =>
    request<LiveStatus>(livePath(scope, boardId), options),

  /** The factory's cameras, each with its last picture and whether something is in front of it (lib/cameras.ts). */
  cameras: (factoryId: string, options?: ApiRequestOptions) =>
    request<CamerasResponse>(`/v1/factories/${encodeURIComponent(factoryId)}/cameras`, options),
  /** A camera's settings, sent to it; the machine it is at and whether something in front of it alerts, kept. */
  saveCameraSettings: (factoryId: string, boardId: string, body: CamSettingsBody) =>
    request<{ settings: CamSettings; machine_id: string | null; view_alert: boolean; measure?: CamMeasure; cfg_version: number }>(
      `/v1/factories/${encodeURIComponent(factoryId)}/cameras/${encodeURIComponent(boardId)}/settings`,
      { method: 'PUT', body: JSON.stringify(body) },
    ),
  /**
   * Set a measuring camera's scale: the thing under it now is `lengthMm` long (its longer side, by tape). The server
   * works its lens constant out from the newest picture's outline and the distance; every size after is in millimetres.
   */
  calibrateCamera: (factoryId: string, boardId: string, lengthMm: number) =>
    request<{ measure: CamMeasure; last_measurement: CamMeasurement | null }>(
      `/v1/factories/${encodeURIComponent(factoryId)}/cameras/${encodeURIComponent(boardId)}/calibrate`,
      { method: 'POST', body: JSON.stringify({ length_mm: lengthMm }) },
    ),
  /**
   * A camera's white balance: set now from the white sheet under it (the server gives it gains, asks for pictures
   * and corrects them until the sheet is white), or with `auto` back to the camera's own.
   */
  setCameraWhite: (factoryId: string, boardId: string, auto = false) =>
    request<{ white: CamWhite; cfg_version: number }>(
      `/v1/factories/${encodeURIComponent(factoryId)}/cameras/${encodeURIComponent(boardId)}/white`,
      { method: 'POST', body: JSON.stringify(auto ? { auto: true } : {}) },
    ),
  /** Ask a camera for a picture now (it uploads one within seconds). */
  snapCamera: (factoryId: string, boardId: string) =>
    request<{ snap: number; cfg_version: number }>(
      `/v1/factories/${encodeURIComponent(factoryId)}/cameras/${encodeURIComponent(boardId)}/snap`,
      { method: 'POST', body: JSON.stringify({}) },
    ),
  /** A camera's events (something in front of it, clear again), newest first, with their pictures. */
  /** The WhatsApp alerts of the trucks a lidar monitor sees: as a machine's of its stops. */
  truckAlerts: (factoryId: string, boardId: string, options?: ApiRequestOptions) =>
    request<import('./whatsapp-alerts').WhatsAppAlerts>(`/v1/factories/${encodeURIComponent(factoryId)}/cameras/${encodeURIComponent(boardId)}/whatsapp-alerts`, options),
  setTruckAlerts: (factoryId: string, boardId: string, form: import('./whatsapp-alerts').AlertsForm) =>
    request<import('./whatsapp-alerts').WhatsAppAlerts>(
      `/v1/factories/${encodeURIComponent(factoryId)}/cameras/${encodeURIComponent(boardId)}/whatsapp-alerts`, { method: 'PUT', body: JSON.stringify(form) },
    ),
  cameraEvents: (factoryId: string, boardId: string, params?: { limit?: number }, options?: ApiRequestOptions) =>
    request<{ events: CameraEvent[] }>(
      `/v1/factories/${encodeURIComponent(factoryId)}/cameras/${encodeURIComponent(boardId)}/events${qs(params)}`, options,
    ),

  /** A gangsaw's blocks (lib/blocks.ts): its queue, and what it has produced, the latest first, a page at a time. */
  machineBlocks: (factoryId: string, machineId: string, params?: { limit?: number; offset?: number }, options?: ApiRequestOptions) =>
    request<BlocksResponse>(
      `/v1/factories/${encodeURIComponent(factoryId)}/machines/${encodeURIComponent(machineId)}/blocks${qs(params)}`, options,
    ),
  /** Add a block by hand: one no camera told of, or one more of a trolley that passed. */
  addBlock: (factoryId: string, machineId: string, block: NewBlock) =>
    request<{ block: Block }>(
      `/v1/factories/${encodeURIComponent(factoryId)}/machines/${encodeURIComponent(machineId)}/blocks`, { method: 'POST', body: JSON.stringify(block) },
    ),
  /** Set a machine's WhatsApp alerts (lib/whatsapp-alerts.ts): on or off and who gets them, both as they are to be. */
  setMachineAlerts: (factoryId: string, machineId: string, form: import('./whatsapp-alerts').AlertsForm) =>
    request<import('./whatsapp-alerts').WhatsAppAlerts>(
      `/v1/factories/${encodeURIComponent(factoryId)}/machines/${encodeURIComponent(machineId)}/whatsapp-alerts`, { method: 'PUT', body: JSON.stringify(form) },
    ),
  /** Change a block: that it is produced and since when, its size typed in by hand, deleted or put back. */
  changeBlock: (factoryId: string, machineId: string, block: Pick<Block, 'camera_id' | 'number' | 'n'>, change: BlockChange) =>
    request<{ block: Block }>(
      `/v1/factories/${encodeURIComponent(factoryId)}/machines/${encodeURIComponent(machineId)}/blocks/${encodeURIComponent(block.camera_id)}/${block.number}${(block.n ?? 1) > 1 ? `/${block.n}` : ''}`,
      { method: 'PUT', body: JSON.stringify(change) },
    ),

  /** Real boards with their state (staff); see AdminBoard. */
  adminBoards: (options?: ApiRequestOptions) =>
    request<{ broker: 'ok' | 'unreachable' | 'unavailable'; logins: BrokerLogins | null; boards: AdminBoard[] }>(
      '/v1/admin/boards', options,
    ),

  /** Firmware releases uploaded for remote updates (staff). */
  adminFirmware: (options?: ApiRequestOptions) => request<{ releases: FirmwareRelease[] }>('/v1/admin/firmware', options),

  /** Super admin: upload a signed release (the image as base64, with its .sig.json). */
  adminFirmwareUpload: (body: ReleaseSignature & { image_base64: string; notes?: string }, options?: ApiRequestOptions) =>
    request<{ release: FirmwareRelease }>('/v1/admin/firmware', { method: 'POST', body: JSON.stringify(body), ...options }),

  adminFirmwareDelete: (target: string, version: string, options?: ApiRequestOptions) =>
    request<{ ok: boolean }>(`/v1/admin/firmware/${encodeURIComponent(target)}/${encodeURIComponent(version)}`, {
      method: 'DELETE', ...options,
    }),

  /** Super admin: offer a board a firmware update (null withdraws the offer). */
  adminBoardUpdate: (boardId: string, version: string | null, options?: ApiRequestOptions) =>
    request<{ ok: boolean; version: string | null }>(`/v1/admin/boards/${encodeURIComponent(boardId)}/update`, {
      method: 'POST', body: JSON.stringify({ version }), ...options,
    }),

  /** Super admin: restrict the shared fleet MQTT login to new boards, or open it again. */
  adminSharedLogin: (restricted: boolean, options?: ApiRequestOptions) =>
    request<{ ok: boolean; restricted: boolean; cut_off: string[] }>('/v1/admin/mqtt/shared-login', {
      method: 'POST', body: JSON.stringify({ restricted }), ...options,
    }),

  /** Super admin: send a board its settings (retained on its config topic). */
  adminBoardSettings: (boardId: string, settings: BoardSettings, options?: ApiRequestOptions) =>
    request<{ board: unknown }>(`/v1/admin/boards/${encodeURIComponent(boardId)}/settings`, {
      method: 'PUT', body: JSON.stringify({ settings }), ...options,
    }),

  /**
   * Super admin: claim a new board, or move one — factory, settings and its own login at once; the
   * server picks its line (the one its machines are on, else the factory's first).
   * A rescue box: its factory alone (it gets the factory's signed WiFi list and a PIN).
   */
  /** The kinds of machine a board can be put on (query-api machine-kinds.js). */
  adminMachineKinds: (options?: ApiRequestOptions) => request<{ kinds: MachineKind[] }>('/v1/admin/machine-kinds', options),

  adminBoardClaim: (
    boardId: string,
    // `machine`: the one it is put on (null: on none yet); left out for what is on none (a camera, a rescue box, the gate's
    // terminal). `use`: what a camera is for (lib/camera-use.ts)
    body: { factory_id: string; settings?: BoardSettings; machine?: ClaimMachine; use?: import('./camera-use').CameraUse | null },
    options?: ApiRequestOptions,
  ) =>
    request<{ ok: boolean; cfg_version: number; factory_id: string; line_id: string; machine?: { machine_id: string; name: string; created: boolean } }>(
      `/v1/admin/boards/${encodeURIComponent(boardId)}/claim`,
      { method: 'POST', body: JSON.stringify(body), ...options },
    ),

  /** Super admin: give a board its own MQTT login (sent to it once, with its settings). */
  adminBoardLogin: (boardId: string, options?: ApiRequestOptions) =>
    request<{ ok: boolean; cfg_version: number }>(`/v1/admin/boards/${encodeURIComponent(boardId)}/login`, {
      method: 'POST', body: '{}', ...options,
    }),

  adminDevices: (
    params?: PaginationParams & {
      factory_id?: string;
      line_id?: string;
      machine_id?: string;
      stale_minutes?: number;
      stale_only?: string | boolean;
      fresh_only?: string | boolean;
      q?: string;
    },
    options?: ApiRequestOptions,
  ) =>
    request<{
      devices: Array<{
        device_id: string;
        factory_id: string;
        line_id: string;
        device_type: string;
        last_seen_at: string | null;
        is_stale: boolean;
        /** Latest heartbeat and its summary (firmware, queue, battery clock, 24 V); null if none yet. */
        last_beat_at?: string | null;
        beat?: BoardBeat | null;
        machines?: Array<{
          machine_id: string;
          name: string;
          line_id: string;
          factory_id: string;
        }>;
      }>;
      total: number;
      limit: number;
      offset: number;
      stale_threshold_minutes?: number;
    }>(`/v1/admin/devices${qs(params)}`, options),

  readingsRecent: (
    factoryId: string,
    params?: { device_id?: string; limit?: number },
    options?: ApiRequestOptions,
  ) =>
    request<{
      factory_id: string;
      limit: number;
      devices: Array<{
        device_id: string;
        line_id: string;
        device_type: string;
        last_seen_at: string | null;
        current: Array<{
          state?: string;
          amps?: number | null;
          amps_min?: number | null;
          amps_max?: number | null;
          occurred_at: string;
          metadata?: Record<string, unknown>;
        }>;
        cycle: Array<{
          count?: number;
          rotations?: number | null;
          running?: boolean | null;
          window_s?: number | null;
          occurred_at: string;
          metadata?: Record<string, unknown>;
        }>;
      }>;
    }>(`/v1/factories/${factoryId}/readings/recent${qs(params)}`, options),

  readingsRange: (
    factoryId: string,
    params: { device_id: string; from: string; to: string; limit?: number },
    options?: ApiRequestOptions,
  ) =>
    request<{
      factory_id: string;
      device: { device_id: string; line_id: string; device_type: string; last_seen_at: string | null };
      from: string;
      to: string;
      limit: number;
      current: Array<{
        state?: string;
        amps?: number | null;
        amps_min?: number | null;
        amps_max?: number | null;
        occurred_at: string;
        metadata?: Record<string, unknown>;
      }>;
      cycle: Array<{
        count?: number;
        rotations?: number | null;
        running?: boolean | null;
        window_s?: number | null;
        occurred_at: string;
        metadata?: Record<string, unknown>;
      }>;
    }>(`/v1/factories/${factoryId}/readings/range${qs(params)}`, options),

  adminAudit: (
    params?: PaginationParams & { action?: string; actor?: string; from?: string; to?: string },
    options?: ApiRequestOptions,
  ) =>
    request<{ entries: unknown[]; total: number; limit: number; offset: number }>(
      `/v1/admin/audit${qs(params)}`,
      options,
    ),

  createStaff: (
    body: { username: string; password: string; role: 'internal_admin' | 'internal_viewer'; email?: string },
    options?: ApiRequestOptions,
  ) =>
    request<import('./auth-types').AuthUser>('/v1/admin/staff', {
      method: 'POST',
      body: JSON.stringify(body),
      ...options,
    }),

  createFactoryAdmin: (
    factoryId: string,
    body: { username: string; password: string; email?: string },
    options?: ApiRequestOptions,
  ) =>
    request<import('./auth-types').AuthUser & {
      /** The welcome email (sign-in details) when an email was given; null when not. */
      welcome_email: { email: string; sent: boolean; error?: string } | null;
    }>(`/v1/admin/factories/${factoryId}/admins`, {
      method: 'POST',
      body: JSON.stringify(body),
      ...options,
    }),

  adminResetPassword: (userId: string, password: string, options?: ApiRequestOptions) =>
    request<import('./auth-types').AuthUser>(`/v1/admin/users/${userId}/password`, {
      method: 'POST',
      body: JSON.stringify({ password }),
      ...options,
    }),

  /** The devices the signed-in account is on (the devices page), and signing one, or all others, out. */
  myDevices: (options?: ApiRequestOptions) =>
    request<{ devices: import('./auth-types').SignedInDevice[] }>('/v1/auth/devices', options),

  signOutDevice: (device: string, options?: ApiRequestOptions) =>
    request<{ ok: true; current: boolean }>(`/v1/auth/devices/${encodeURIComponent(device)}`, { method: 'DELETE', ...options }),

  signOutOtherDevices: (options?: ApiRequestOptions) =>
    request<{ ok: true; signed_out: number }>('/v1/auth/devices/sign-out-others', { method: 'POST', body: '{}', ...options }),

  adminUpdateUser: (
    userId: string,
    body: { status?: import('./auth-types').UserStatus; role?: import('./auth-types').Role; phone?: string | null },
    options?: ApiRequestOptions,
  ) =>
    request<import('./auth-types').AuthUser>(`/v1/admin/users/${userId}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
      ...options,
    }),
};

export { ApiError };
