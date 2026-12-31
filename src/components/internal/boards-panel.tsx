'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { StatusBadge, StatusText } from '@/components/internal/board-status-cells';
import { LiveSheet } from '@/components/cam/live-view';
import { CameraUseField } from '@/components/factory/camera-use-field';
import { BoardWifiSheet } from '@/components/internal/board-wifi-sheet';
import { DeviceSensorsEditor } from '@/components/sensors/device-sensors-editor';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { Field, Input, Select } from '@/components/ui/input';
import { BoardMachineFields, useMachineKinds } from '@/components/internal/board-machine-fields';
import { FactoryPicker } from '@/components/internal/factory-picker';
import { Modal } from '@/components/ui/modal';
import { TableSkeleton } from '@/components/ui/page-skeletons';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { isSuperAdmin } from '@/lib/auth-types';
import {
  CHANNEL_SLOTS, KIND_LABEL, defaultBoardSettings, freeSlots, kindForSlot, newChannel, settingsProblems, terminalBoardSettings,
  type BoardChannel, type BoardSettings,
} from '@/lib/board-settings';
import {
  SHARED_CLIENT_KIND, batteryClock, boxWifi, firmware, isCamera, isRescueBox, isTerminal, loginStatus, onboarded, queue, restrictionPlan, serviceLoginStatus,
  selfTest, serviceName, supply, timeSource, wifi, type AdminBoard, type BrokerLogins,
} from '@/lib/board-status';
import { NO_PICK, boardsOnMachines, choiceProblem, claimMachine, machineChoice, type MachinePick, type PickFrom } from '@/lib/machine-kinds';
import { installsRemoteUpdates, targetLabel, boardTargetOf, updateStatus, versionsFor } from '@/lib/firmware';
import { cameraUseOf, cameraUseWord, type CameraUse } from '@/lib/camera-use';
import { englishTranslator } from '@/lib/i18n/translate';
import { formatDate } from '@/lib/utils';

const BOARDS_KEY = ['admin-boards'];
/** Where a new REV B reports until it is claimed (firmware 2.1+). */
const UNCLAIMED = 'unclaimed';

/** The settings form (channels and thresholds), shared by the Settings and Claim dialogs. */
function SettingsFields({ draft, setDraft, terminal = false }: {
  draft: BoardSettings;
  setDraft: (f: (d: BoardSettings) => BoardSettings) => void;
  /** An attendance terminal: it may have no sensor channel at all. */
  terminal?: boolean;
}) {
  const problems = settingsProblems(draft, { terminal });
  const setChannel = (i: number, patch: Partial<BoardChannel>) =>
    setDraft((d) => ({ ...d, channels: d.channels.map((c, j) => (j === i ? { ...c, ...patch } : c)) }));
  const removeChannel = (i: number) => setDraft((d) => ({ ...d, channels: d.channels.filter((_, j) => j !== i) }));
  const addChannel = (slot: string) => setDraft((d) => ({ ...d, channels: [...d.channels, newChannel(slot)] }));
  const free = freeSlots(draft);
  return (
    <>
      <Table className="border-0">
        <THead>
          <TR>
            <TH>Slot</TH><TH>Sensor</TH><TH>Name</TH><TH>Calibration / option</TH><TH />
          </TR>
        </THead>
        <TBody>
          {draft.channels.map((c, i) => (
            <TR key={`${c.slot}-${i}`}>
              <TD>
                <Select
                  value={c.slot}
                  onChange={(e) => setChannel(i, { ...newChannel(e.target.value), name: c.name === c.slot ? e.target.value : c.name })}
                >
                  {CHANNEL_SLOTS.filter((sl) => sl === c.slot || free.includes(sl)).map((sl) => (
                    <option key={sl} value={sl}>{sl}</option>
                  ))}
                </Select>
              </TD>
              <TD className="text-xs">{KIND_LABEL[kindForSlot(c.slot) ?? c.type]}</TD>
              <TD>
                <Input value={c.name} maxLength={23} onChange={(e) => setChannel(i, { name: e.target.value })} />
              </TD>
              <TD>
                {c.type === 'current' && (
                  <Input
                    type="number" step="0.1" value={c.cal ?? ''} title="CT turns / burden scale (30 for SCT-013-030)"
                    onChange={(e) => setChannel(i, { cal: Number(e.target.value) })}
                  />
                )}
                {c.type === 'proximity' && (
                  <Input
                    type="number" placeholder="debounce µs (10000)" value={c.debounce_us ?? ''}
                    title="One count per steel object, however long it stays. The sensor must be clear this long (µs) before the next one counts. Default 10000 (10 ms): up to 3,000 a minute. Firmware 2.3.2+"
                    onChange={(e) => setChannel(i, { debounce_us: e.target.value === '' ? undefined : Number(e.target.value) })}
                  />
                )}
                {c.type === 'ds18b20' && (
                  <Input
                    placeholder="sensor ROM (optional)" value={c.rom ?? ''}
                    onChange={(e) => setChannel(i, { rom: e.target.value || undefined })}
                  />
                )}
              </TD>
              <TD>
                <Button size="sm" variant="ghost" onClick={() => removeChannel(i)}>Remove</Button>
              </TD>
            </TR>
          ))}
        </TBody>
      </Table>
      {free.length > 0 && (
        <div className="mt-2 flex items-center gap-2">
          <Select value="" onChange={(e) => e.target.value && addChannel(e.target.value)}>
            <option value="">Add a channel…</option>
            {free.map((sl) => <option key={sl} value={sl}>{sl} · {KIND_LABEL[kindForSlot(sl) ?? 'current']}</option>)}
          </Select>
        </div>
      )}
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <Field label="Machine on above (A)">
          <Input
            type="number" step="0.01" value={draft.thresholds.on_amps}
            onChange={(e) => setDraft((d) => ({ ...d, thresholds: { ...d.thresholds, on_amps: Number(e.target.value) } }))}
          />
        </Field>
        <Field label="Samples to confirm a change">
          <Input
            type="number" value={draft.thresholds.confirm_samples}
            onChange={(e) => setDraft((d) => ({ ...d, thresholds: { ...d.thresholds, confirm_samples: Number(e.target.value) } }))}
          />
        </Field>
      </div>
      {problems.length > 0 && (
        <ul className="mt-3 list-disc pl-5 text-xs text-red-700">{problems.map((p) => <li key={p}>{p}</li>)}</ul>
      )}
    </>
  );
}

function DefaultsWarning() {
  return (
    <p className="mb-3 rounded-md bg-amber-50 p-2 text-xs text-amber-800">
      Never set from the dashboard: these are REV B defaults. Check each calibration against the CTs fitted
      (e.g. 15 for SCT-013-015) before sending — wrong values scale every reading.
    </p>
  );
}

/**
 * A board's sensors: the one editor of the Nodes page and the factory's Sensor mapping too (the owner,
 * 2026-11-27: "all three places should be consistent"): its channels, what they measure and which machine
 * each belongs to, in one list and one save; what changes on the board is sent to it with the save.
 */
function BoardSensorsDialog({ board, onClose }: { board: AdminBoard; onClose: () => void }) {
  const { user } = useAuth();
  return (
    <Modal
      open
      onClose={onClose}
      title={`Sensors · ${board.board_id}`}
      description="Its channels and the machine each one measures. What the board keeps (channels, names, calibration, on thresholds) is sent to it when you save; it gets it again each time it connects."
      className="max-w-5xl"
    >
      <DeviceSensorsEditor
        factoryId={board.factory_id ?? ''}
        deviceId={board.board_id}
        mode="admin"
        canWrite
        canHardware={isSuperAdmin(user)}
      />
    </Modal>
  );
}

/**
 * Claim a new board (or move one): its factory, the machine it is for and its settings; it gets its own login with
 * them. Nobody picks its line: the server puts it on its machine's (else the factory's first).
 */
function ClaimDialog({ board, boards, onClose }: { board: AdminBoard; boards: AdminBoard[]; onClose: () => void }) {
  if (isRescueBox(board)) return <ClaimBoxDialog box={board} onClose={onClose} />;
  return <ClaimBoardDialog board={board} boards={boards} onClose={onClose} />;
}

/**
 * Claim a rescue box (or move one): a factory alone. It gets the factory's WiFi list signed by the
 * server, its rescue WiFi, a PIN for its setup page and a login of its own.
 */
function ClaimBoxDialog({ box, onClose }: { box: AdminBoard; onClose: () => void }) {
  const queryClient = useQueryClient();
  const unclaimed = box.factory_id === UNCLAIMED;
  const [factoryId, setFactoryId] = useState(unclaimed ? '' : (box.factory_id ?? ''));
  const factoriesQuery = useQuery({ queryKey: ['admin-factories'], queryFn: ({ signal }) => api.adminFactories({ signal }) });
  const claim = useMutation({
    mutationFn: () => api.adminBoardClaim(box.board_id, { factory_id: factoryId }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: BOARDS_KEY });
      onClose();
    },
  });
  return (
    <Modal
      open
      onClose={onClose}
      title={`${unclaimed ? 'Claim' : 'Move'} rescue box · ${box.board_id}`}
      description="It serves every board of the factory: it gets the factory's WiFi list signed by the server, starts its own WiFi with the factory's rescue password, and gets a PIN for its setup page and a login of its own."
    >
      <FactoryPicker factories={factoriesQuery.data?.factories ?? []} value={factoryId} onChange={setFactoryId} skip={[UNCLAIMED]} />
      {!unclaimed && factoryId !== box.factory_id && (
        <p className="mt-3 text-xs text-amber-800">Moved to another factory, it gets that factory&apos;s WiFi and a new PIN.</p>
      )}
      {claim.isError && <p className="mt-3 text-xs text-red-700">{(claim.error as Error).message}</p>}
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button disabled={!factoryId || claim.isPending} onClick={() => claim.mutate()}>
          {claim.isPending ? 'Sending…' : unclaimed ? 'Claim box' : 'Move box'}
        </Button>
      </div>
    </Modal>
  );
}

export function ClaimBoardDialog({ board, boards, onClose }: { board: AdminBoard; boards: AdminBoard[]; onClose: () => void }) {
  const queryClient = useQueryClient();
  const unclaimed = board.factory_id === UNCLAIMED;
  const camera = isCamera(board);
  // an attendance terminal (a fingerprint sensor, no sensor channels): claimed with none unless it already has some
  const terminal = !camera && isTerminal(board);
  const [factoryId, setFactoryId] = useState(unclaimed ? '' : (board.factory_id ?? ''));
  // what a camera is for: a gangsaw's trolleys, or trucks (the owner, 2026-12-31)
  const [use, setUse] = useState<CameraUse | null>(() => cameraUseOf(board.settings));
  const [draft, setDraft] = useState<BoardSettings>(() => board.settings ?? (terminal ? terminalBoardSettings() : defaultBoardSettings()));
  const factoriesQuery = useQuery({ queryKey: ['admin-factories'], queryFn: ({ signal }) => api.adminFactories({ signal }) });
  // which machine it is for: asked of a board that measures one. A server from before the question knows no kinds, and
  // the board is claimed as it was then.
  const [pick, setPick] = useState<MachinePick>(NO_PICK);
  const kindsQuery = useMachineKinds(!camera && !terminal);
  const asks = !camera && !terminal && !kindsQuery.isError;
  const machinesQuery = useQuery({
    queryKey: ['factory-machines', factoryId],
    queryFn: ({ signal }) => api.machines(factoryId, undefined, { signal }),
    enabled: asks && Boolean(factoryId),
  });
  const from: PickFrom = {
    kinds: kindsQuery.data?.kinds ?? [],
    machines: machinesQuery.data?.machines ?? [],
    boardsOn: boardsOnMachines(boards, factoryId, board.board_id),
    inputs: camera ? [] : draft.channels,   // a camera's settings have no channels
    now: factoryId === board.factory_id ? board.machines ?? [] : [],
  };
  const choice = machineChoice(pick, from);
  const answered = !asks || (kindsQuery.isSuccess && machinesQuery.isSuccess && choiceProblem(choice, from) === null);
  const claim = useMutation({
    mutationFn: () => api.adminBoardClaim(board.board_id, { factory_id: factoryId, settings: draft, ...(asks ? { machine: claimMachine(choice) } : {}), ...(camera ? { use } : {}) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: BOARDS_KEY });
      queryClient.invalidateQueries({ queryKey: ['factory-machines', factoryId] });
      onClose();
    },
  });
  const ready = Boolean(factoryId) && (camera ? use !== null : settingsProblems(draft, { terminal }).length === 0) && answered;
  return (
    <Modal
      open
      onClose={onClose}
      title={`${unclaimed ? 'Claim' : 'Move'} · ${board.board_id}`}
      description={camera
        ? 'The camera gets its factory, what it is for and a login of its own, all at once. It shows on the factory\'s Lidar monitoring page.'
        : asks
          ? 'The board gets its factory, its machine, these settings and a login of its own (firmware 2.1+), all at once.'
          : 'The board gets its factory, these settings and a login of its own (firmware 2.1+), all at once.'}
      className="max-w-3xl"
    >
      <div className="mb-4 max-w-xl">
        <FactoryPicker
          factories={factoriesQuery.data?.factories ?? []}
          value={factoryId}
          onChange={(id) => {
            setFactoryId(id);
            setPick((p) => ({ ...NO_PICK, kind: p.kind }));   // another factory's machines; the kind stays as said
          }}
          skip={[UNCLAIMED]}
        />
      </div>
      {asks && factoryId && kindsQuery.isSuccess && machinesQuery.isSuccess && (
        <BoardMachineFields choice={choice} from={from} onPick={(patch) => setPick((p) => ({ ...p, ...patch }))} />
      )}
      {asks && factoryId && machinesQuery.isError && <p className="mb-4 text-xs text-red-700">Could not load the factory&apos;s machines. Close this and try again.</p>}
      {camera && <div className="mb-4 max-w-xl"><CameraUseField value={use} onChange={setUse} t={englishTranslator.t} /></div>}
      {camera ? (
        <p className="rounded-md bg-violet-50 p-3 text-xs text-violet-900">
          A camera has no sensor channels to set. After the claim, switch the Lidar monitoring page on for the factory (Pages &amp;
          branding): its live view, pictures and alerts are there.
        </p>
      ) : (
        <>
          {terminal ? (
            <p className="mb-3 rounded-md bg-violet-50 p-3 text-xs text-violet-900">
              An attendance terminal: its fingerprint sensor needs no sensor channel, so it can be claimed with none. After the
              claim, switch the Team app on for the factory (Pages &amp; branding). It can be moved to another factory only
              while it is online and has sent every punch it holds.
            </p>
          ) : (
            !board.settings && <DefaultsWarning />
          )}
          <SettingsFields draft={draft} setDraft={setDraft} terminal={terminal} />
        </>
      )}
      {claim.isError && <p className="mt-3 text-xs text-red-700">{(claim.error as Error).message}</p>}
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button disabled={!ready || claim.isPending} onClick={() => claim.mutate()}>
          {claim.isPending ? 'Sending…' : `${unclaimed ? 'Claim' : 'Move'} ${camera ? 'camera' : 'board'}`}
        </Button>
      </div>
    </Modal>
  );
}

function UpdateDialog({ board, onClose }: { board: AdminBoard; onClose: () => void }) {
  const queryClient = useQueryClient();
  const releasesQuery = useQuery({ queryKey: ['admin-firmware'], queryFn: ({ signal }) => api.adminFirmware({ signal }) });
  const choices = versionsFor(releasesQuery.data?.releases ?? [], board);
  const [version, setVersion] = useState('');
  const fw = board.beat?.fw;
  const capable = installsRemoteUpdates(fw);
  const target = boardTargetOf(board);
  const send = useMutation({
    mutationFn: (v: string | null) => api.adminBoardUpdate(board.board_id, v),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: BOARDS_KEY });
      onClose();
    },
  });
  return (
    <Modal open onClose={onClose} title={`Update · ${board.board_id}`}>
      <p className="mb-3 text-sm">
        It runs <span className="font-mono">{fw ?? 'unknown firmware'}</span>{target ? ` on ${targetLabel(target)}` : ''}.
        Offered now, it gets the update when it is online, checks the signature, installs it and restarts; if the new
        firmware does not prove healthy within 30 minutes it goes back to this one.
      </p>
      {!capable ? (
        <p className="rounded-md bg-amber-50 p-2 text-xs text-amber-900">
          This firmware cannot install updates from the dashboard: it needs 2.2 or later, put on once over the LAN.
        </p>
      ) : choices.length === 0 ? (
        <p className="text-xs text-muted">No other release uploaded for {target ? targetLabel(target) : 'its hardware'} (Firmware page).</p>
      ) : (
        <Field label="Version">
          <Select value={version} onChange={(e) => setVersion(e.target.value)}>
            <option value="">Choose…</option>
            {choices.map((r) => <option key={r.version} value={r.version}>{r.version}{r.notes ? ` — ${r.notes}` : ''}</option>)}
          </Select>
        </Field>
      )}
      {send.isError && <p className="mt-3 text-xs text-red-700">{(send.error as Error).message}</p>}
      <div className="mt-4 flex justify-end gap-2">
        {board.ota_version && (
          <Button variant="secondary" disabled={send.isPending} onClick={() => send.mutate(null)}>
            Withdraw {board.ota_version}
          </Button>
        )}
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button disabled={!capable || !version || send.isPending} onClick={() => send.mutate(version)}>
          {send.isPending ? 'Sending…' : 'Offer update'}
        </Button>
      </div>
    </Modal>
  );
}

function LoginConfirm({ board, onClose }: { board: AdminBoard; onClose: () => void }) {
  const queryClient = useQueryClient();
  const issue = useMutation({
    mutationFn: () => api.adminBoardLogin(board.board_id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: BOARDS_KEY });
      onClose();
    },
  });
  return (
    <Modal open onClose={onClose} title={`Own login · ${board.board_id}`}>
      <p className="text-sm">
        The board gets a login of its own that reaches only its own topics, sent to it once with its settings.
        It switches over by itself (firmware 2.1 and later); until then it keeps using the shared login.
        {board.own_login && ' It already has one: this replaces the password.'}
      </p>
      {issue.isError && <p className="mt-3 text-xs text-red-700">{(issue.error as Error).message}</p>}
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button disabled={issue.isPending} onClick={() => issue.mutate()}>
          {issue.isPending ? 'Sending…' : board.own_login ? 'Replace its login' : 'Give it its own login'}
        </Button>
      </div>
    </Modal>
  );
}

function SharedLoginConfirm({ logins, onClose }: { logins: BrokerLogins; onClose: () => void }) {
  const queryClient = useQueryClient();
  const restrict = !logins.shared.restricted;
  const plan = restrictionPlan(logins);
  const change = useMutation({
    mutationFn: () => api.adminSharedLogin(restrict),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: BOARDS_KEY });
      onClose();
    },
  });
  return (
    <Modal open onClose={onClose} title={restrict ? 'Restrict the shared login' : 'Open the shared login again'}>
      {restrict ? (
        <div className="space-y-3 text-sm">
          <p>
            The shared login ({logins.shared.username}) is in every firmware image. Restricted, it only lets a new board
            report as unclaimed and receive its claim; every other board needs its own login first.
          </p>
          {plan.blockedBy.length > 0 && (
            <p className="rounded-md bg-red-50 p-2 text-xs text-red-800">Not yet: {plan.blockedBy.join('; ')}. All data would stop.</p>
          )}
          {plan.cutOff.length > 0 ? (
            <div className="rounded-md bg-amber-50 p-2 text-xs text-amber-900">
              <p className="mb-1 font-medium">Cut off until they have their own login:</p>
              <ul className="list-inside list-disc font-mono">
                {plan.cutOff.map((c) => <li key={c.clientid}>{c.clientid}{c.ip ? ` (${c.ip})` : ''}</li>)}
              </ul>
              <p className="mt-1">Boards keep their data in flash meanwhile; open it again to let them back in.</p>
            </div>
          ) : (
            <p className="text-xs text-muted">Nothing connected now would be cut off.</p>
          )}
        </div>
      ) : (
        <p className="text-sm">
          Anyone holding the shared password can then reach every factory again. Use it to let a board that was cut off
          receive its own login.
        </p>
      )}
      {change.isError && <p className="mt-3 text-xs text-red-700">{(change.error as Error).message}</p>}
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button disabled={change.isPending || (restrict && plan.blockedBy.length > 0)} onClick={() => change.mutate()}>
          {change.isPending ? 'Saving…' : restrict ? 'Restrict it' : 'Open it'}
        </Button>
      </div>
    </Modal>
  );
}

/** The server's services and the shared fleet login on the broker. */
function BrokerLoginsCard({ logins, canChange }: { logins: BrokerLogins; canChange: boolean }) {
  const [confirming, setConfirming] = useState(false);
  const { shared } = logins;
  return (
    <Card className="p-6">
      <CardHeader
        title="Broker logins"
        description="Each board and server service gets a login of its own; the shared login is for new boards only once restricted"
        action={canChange && (
          <Button size="sm" variant={shared.restricted ? 'secondary' : 'primary'} onClick={() => setConfirming(true)}>
            {shared.restricted ? 'Open shared login' : 'Restrict shared login'}
          </Button>
        )}
      />
      <Table className="border-0">
        <THead>
          <TR><TH>Who</TH><TH>Login</TH><TH>Status</TH></TR>
        </THead>
        <TBody>
          {logins.services.map((s) => (
            <TR key={s.service}>
              <TD className="text-sm">{serviceName(s.service)}</TD>
              <TD className="font-mono text-xs">{s.username}</TD>
              <TD><StatusBadge cell={serviceLoginStatus(s)} /></TD>
            </TR>
          ))}
          <TR>
            <TD className="text-sm">Shared fleet login</TD>
            <TD className="font-mono text-xs">{shared.username}</TD>
            <TD>
              <StatusBadge cell={shared.restricted
                ? { label: 'New boards only', tone: 'good', detail: 'Only a new board reporting as unclaimed can use it' }
                : { label: 'Open', tone: 'warn', detail: 'Anyone holding the shared password (in every firmware image) reaches every factory' }}
              />
            </TD>
          </TR>
        </TBody>
      </Table>
      <div className="mt-3 text-xs">
        <p className="mb-1 font-medium">Connected with the shared login now:</p>
        {shared.clients.length === 0 ? <p className="text-muted">Nobody.</p> : (
          <ul className="space-y-0.5">
            {shared.clients.map((c) => (
              <li key={c.clientid}>
                <span className="font-mono">{c.clientid}</span>
                {c.ip && <span className="text-muted"> · {c.ip}</span>}
                <span className="text-muted"> · {SHARED_CLIENT_KIND[c.kind]}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      {confirming && <SharedLoginConfirm logins={logins} onClose={() => setConfirming(false)} />}
    </Card>
  );
}

export function BoardsPanel() {
  const { user } = useAuth();
  const canChange = isSuperAdmin(user);
  const [editing, setEditing] = useState<AdminBoard | null>(null);
  const [loginFor, setLoginFor] = useState<AdminBoard | null>(null);
  const [claiming, setClaiming] = useState<AdminBoard | null>(null);
  const [updating, setUpdating] = useState<AdminBoard | null>(null);
  const [wifiFor, setWifiFor] = useState<AdminBoard | null>(null);
  const [liveFor, setLiveFor] = useState<AdminBoard | null>(null);
  const boardsQuery = useQuery({
    queryKey: BOARDS_KEY,
    queryFn: ({ signal }) => api.adminBoards({ signal }),
    refetchInterval: 15_000,
  });
  const all = boardsQuery.data?.boards ?? [];
  const boards = all.filter((b) => !isRescueBox(b));
  const boxes = all.filter(isRescueBox);
  const broker = boardsQuery.data?.broker;
  const logins = boardsQuery.data?.logins ?? null;

  return (
    <div className="space-y-6 p-4 sm:p-6 lg:p-8">
      <Card className="p-6">
        <CardHeader
          title="Boards"
          description={canChange
            ? 'ESP32 boards: status, settings and their own logins'
            : 'ESP32 boards and their status (changes: super admin only)'}
        />
        {broker && broker !== 'ok' && (
          <p className="mb-3 rounded-md bg-amber-50 p-2 text-xs text-amber-800">
            {broker === 'unreachable'
              ? 'The MQTT broker is not answering: online and login columns are unknown, and nothing can be sent.'
              : 'Boards are not managed from this server (no broker here).'}
          </p>
        )}
        {boardsQuery.isError ? (
          <p className="text-sm text-red-600">{(boardsQuery.error as Error).message}</p>
        ) : boardsQuery.isPending ? (
          <TableSkeleton rows={4} cols={13} />
        ) : boards.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted">No boards have reported yet.</p>
        ) : (
          <Table className="border-0">
            <THead>
              <TR>
                <TH>Board</TH><TH>Where</TH><TH>Onboarded</TH><TH>Status</TH><TH>WiFi</TH><TH>Login</TH><TH>Firmware</TH><TH>Update</TH>
                <TH>Self-test</TH><TH>Battery clock</TH><TH>Time</TH><TH>Queue</TH><TH>24 V</TH><TH>Last heartbeat</TH><TH>Settings</TH>
                {canChange && <TH />}
              </TR>
            </THead>
            <TBody>
              {boards.map((b) => (
                <TR key={b.board_id}>
                  <TD className="whitespace-nowrap font-mono text-xs">
                    {b.board_id}
                    {isCamera(b) && <Badge className="ml-2 bg-violet-50 font-sans text-violet-700">Camera</Badge>}
                    {!isCamera(b) && isTerminal(b) && <Badge className="ml-2 bg-violet-50 font-sans text-violet-700">Attendance terminal</Badge>}
                  </TD>
                  <TD className="text-xs">
                    {b.factory_id === UNCLAIMED
                      ? <Badge className="bg-blue-50 text-blue-700">New — not claimed</Badge>
                      : `${b.factory_id ?? '—'} / ${b.line_id ?? '—'}`}
                    {isCamera(b) && cameraUseOf(b.settings) && (
                      <span className="block whitespace-nowrap font-medium text-foreground" data-board-use={cameraUseOf(b.settings)}>
                        {cameraUseWord(cameraUseOf(b.settings) as CameraUse, englishTranslator.t)}
                      </span>
                    )}
                    {(b.machines ?? []).map((m) => (
                      <span key={m.machine_id} className="block whitespace-nowrap font-medium text-foreground" data-board-on={m.machine_id}>
                        {m.name} <span className="font-normal text-muted">· {m.slots.join(', ')}</span>
                      </span>
                    ))}
                  </TD>
                  <TD className="whitespace-nowrap text-xs">{onboarded(b.onboarded_at)}</TD>
                  <TD>
                    {b.online === null ? <span className="text-xs text-muted">—</span> : (
                      <Badge className={b.online ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}>
                        {b.online ? 'Online' : 'Offline'}
                      </Badge>
                    )}
                  </TD>
                  <TD className="whitespace-nowrap"><StatusText cell={wifi(b.beat, b.online)} /></TD>
                  <TD><StatusBadge cell={loginStatus(b)} /></TD>
                  <TD className="font-mono text-xs">{firmware(b.beat)}</TD>
                  <TD><StatusText cell={updateStatus(b)} /></TD>
                  <TD className="whitespace-nowrap"><StatusBadge cell={selfTest(b.beat)} /></TD>
                  <TD><StatusBadge cell={batteryClock(b.beat)} /></TD>
                  <TD><StatusText cell={timeSource(b.beat)} /></TD>
                  <TD><StatusText cell={queue(b.beat)} /></TD>
                  <TD><StatusText cell={supply(b.beat)} /></TD>
                  <TD className="text-xs">{b.last_beat_at ? formatDate(b.last_beat_at) : '—'}</TD>
                  <TD className="text-xs">
                    {b.settings_sent_at ? `Sent ${formatDate(b.settings_sent_at)}` : <span className="text-muted">Not set from here</span>}
                  </TD>
                  {canChange && (
                    <TD>
                      <div className="flex gap-1">
                        <Button size="sm" variant={b.factory_id === UNCLAIMED ? 'primary' : 'secondary'} disabled={broker !== 'ok'} onClick={() => setClaiming(b)}>
                          {b.factory_id === UNCLAIMED ? 'Claim' : 'Move'}
                        </Button>
                        {isCamera(b)
                          ? (
                            <Button
                              size="sm" variant="secondary" disabled={broker !== 'ok' || b.factory_id === UNCLAIMED}
                              title="Its live view (firmware 2.9.5); its pictures and alerts are on the factory's Lidar monitoring page"
                              onClick={() => setLiveFor(b)}
                            >
                              Live
                            </Button>
                          )
                          // machine links save without the broker; what goes to the board is refused cleanly while it is down
                          : <Button size="sm" variant="secondary" disabled={b.factory_id === UNCLAIMED || !b.factory_id} onClick={() => setEditing(b)}>Sensors</Button>}
                        <Button
                          size="sm" variant="secondary" disabled={broker !== 'ok' || !b.settings}
                          title={b.settings ? undefined : 'Send its settings first'}
                          onClick={() => setLoginFor(b)}
                        >
                          Own login
                        </Button>
                        <Button
                          size="sm" variant="secondary" disabled={b.factory_id === UNCLAIMED}
                          title={b.factory_id === UNCLAIMED ? 'Claim it first' : 'Its own WiFi networks, on top of its factory\'s'}
                          onClick={() => setWifiFor(b)}
                        >
                          WiFi
                        </Button>
                        <Button size="sm" variant="secondary" disabled={broker !== 'ok' || b.factory_id === UNCLAIMED} onClick={() => setUpdating(b)}>
                          Update
                        </Button>
                      </div>
                    </TD>
                  )}
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </Card>
      <RescueBoxesCard
        boxes={boxes} broker={broker} canChange={canChange} loading={boardsQuery.isPending}
        onClaim={setClaiming} onLogin={setLoginFor} onUpdate={setUpdating}
      />
      {logins && <BrokerLoginsCard logins={logins} canChange={canChange} />}
      {editing && <BoardSensorsDialog board={editing} onClose={() => setEditing(null)} />}
      {loginFor && <LoginConfirm board={loginFor} onClose={() => setLoginFor(null)} />}
      {updating && <UpdateDialog board={updating} onClose={() => setUpdating(null)} />}
      {claiming && <ClaimDialog board={claiming} boards={all} onClose={() => setClaiming(null)} />}
      {wifiFor && <BoardWifiSheet board={wifiFor} onClose={() => setWifiFor(null)} />}
      {liveFor && <LiveSheet scope={null} boardId={liveFor.board_id} title={`Live · ${liveFor.board_id}`} onClose={() => setLiveFor(null)} />}
    </div>
  );
}

/**
 * Rescue boxes (firmware 2.5+): each placed in one factory, handing that factory's signed WiFi list to
 * any of its boards that cannot join a network. No sensors, so no settings: claim/move, own login,
 * update. Its PIN (for its setup page) only for the super admin; factory admins see it on their
 * WiFi page.
 */
function RescueBoxesCard({
  boxes, broker, canChange, loading, onClaim, onLogin, onUpdate,
}: {
  boxes: AdminBoard[];
  broker: 'ok' | 'unreachable' | 'unavailable' | undefined;
  canChange: boolean;
  loading: boolean;
  onClaim: (b: AdminBoard) => void;
  onLogin: (b: AdminBoard) => void;
  onUpdate: (b: AdminBoard) => void;
}) {
  return (
    <Card className="p-6">
      <CardHeader
        title="Rescue boxes"
        description="Each one serves every board of its factory: when the factory's WiFi changes before its list does, boards take the new list from a box. Flash a plain ESP32 DevKit with the rescue firmware, then claim it here into its factory."
      />
      {loading ? (
        <TableSkeleton rows={2} cols={8} />
      ) : boxes.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted">No rescue boxes yet. A new one shows up here once it is online.</p>
      ) : (
        <Table className="border-0">
          <THead>
            <TR>
              <TH>Box</TH><TH>Factory</TH><TH>Onboarded</TH><TH>Status</TH><TH>Network</TH><TH>Its WiFi</TH>
              <TH>Login</TH><TH>Firmware</TH><TH>Update</TH><TH>Last heartbeat</TH>{canChange && <TH>PIN</TH>}{canChange && <TH />}
            </TR>
          </THead>
          <TBody>
            {boxes.map((b) => (
              <TR key={b.board_id}>
                <TD className="font-mono text-xs">{b.board_id}</TD>
                <TD className="text-xs">
                  {b.factory_id === UNCLAIMED ? <Badge className="bg-blue-50 text-blue-700">New — not claimed</Badge> : (b.factory_id ?? '—')}
                </TD>
                <TD className="whitespace-nowrap text-xs">{onboarded(b.onboarded_at)}</TD>
                <TD>
                  {b.online === null ? <span className="text-xs text-muted">—</span> : (
                    <Badge className={b.online ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}>
                      {b.online ? 'Online' : 'Offline'}
                    </Badge>
                  )}
                </TD>
                <TD className="whitespace-nowrap"><StatusText cell={wifi(b.beat, b.online)} /></TD>
                <TD className="whitespace-nowrap"><StatusText cell={boxWifi(b.beat)} /></TD>
                <TD><StatusBadge cell={loginStatus(b)} /></TD>
                <TD className="font-mono text-xs">{firmware(b.beat)}</TD>
                <TD><StatusText cell={updateStatus(b)} /></TD>
                <TD className="text-xs">{b.last_beat_at ? formatDate(b.last_beat_at) : '—'}</TD>
                {canChange && <TD className="font-mono text-xs">{b.pin ?? '—'}</TD>}
                {canChange && (
                  <TD>
                    <div className="flex gap-1">
                      <Button size="sm" variant={b.factory_id === UNCLAIMED ? 'primary' : 'secondary'} disabled={broker !== 'ok'} onClick={() => onClaim(b)}>
                        {b.factory_id === UNCLAIMED ? 'Claim' : 'Move'}
                      </Button>
                      <Button size="sm" variant="secondary" disabled={broker !== 'ok' || b.factory_id === UNCLAIMED} onClick={() => onLogin(b)}>
                        Own login
                      </Button>
                      <Button size="sm" variant="secondary" disabled={broker !== 'ok' || b.factory_id === UNCLAIMED} onClick={() => onUpdate(b)}>
                        Update
                      </Button>
                    </div>
                  </TD>
                )}
              </TR>
            ))}
          </TBody>
        </Table>
      )}
    </Card>
  );
}
