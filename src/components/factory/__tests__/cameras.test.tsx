/**
 * The Lidar monitoring page (called Cameras until 2026-12-29) rendered with sample data (server render): the sentence,
 * a row a monitor with Watch live for everyone and its settings for admins, what it saw with the pictures; the
 * monitor's pop-up (its live view, its last picture, a picture now); adding one; the settings pop-up with a monitor
 * above a gate; the empty states; Hindi.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import type { AdminBoard } from '@/lib/board-status';
import { cameraEventsQueryKey, camerasQueryKey, type Camera, type CameraEvent, type CamerasResponse } from '@/lib/cameras';
import { FactoryRefsProvider } from '@/lib/factory-refs-context';
import { LocaleProvider } from '@/lib/i18n/context';
import { hi } from '@/lib/i18n/messages/hi';

const auth = { canWriteFactory: true, isInternalStaff: false, isSuperAdmin: false };
vi.mock('@/lib/auth-context', () => ({ useAuth: () => auth }));

const { CamerasOverview, EventRow, MonitorPanel, listsWhatItSaw, monitorTone, refreshCameras } = await import('@/components/factory/cameras-dashboard');
const { AddMonitorForm, ON_AIR_MS, newMonitors, onAir, pickedMonitor } = await import('@/components/factory/add-monitor');
const { CameraSettingsForm, ScaleForm, WhiteForm, WHITE_REFRESH_MS } = await import('@/components/factory/camera-settings');

const F = 'mill-01';
const CAM = 'cam-a1b2c3';
const camera: Camera = {
  board_id: CAM, line_id: 'line-2', machine_id: 'm1', machine_name: 'Loom 3', online: true, last_beat_at: '2026-11-20T10:00:05.000Z',
  camera: 'ok', view: 'clear', fw: '2.9.6-cam', cfg_version: 5000, view_alert: true,
  settings: { exposure: -1, gain: -1, flip: false, mirror: false, pic_every_s: 600, snap: 2 },
  last_picture: { id: 42, kind: 'periodic', slot: null, state: null, ev: null, taken_at: '2026-11-20T09:58:00.000Z', width: 640, height: 480, bytes: 41000 },
};
const events: CameraEvent[] = [
  { id: 's12', slot: 'V', state: 'truck', prev: null, ev: 90, occurred_at: '2026-11-20T09:59:00.000Z', picture_id: 44 },
  { id: 's11', slot: 'V', state: 'hand', prev: null, ev: 89, occurred_at: '2026-11-20T09:58:30.000Z', picture_id: 43 },
  { id: 9, slot: 'V', state: 'ok', prev: 'blocked', ev: null, occurred_at: '2026-11-20T09:57:10.000Z', picture_id: null },
  { id: 8, slot: 'V', state: 'blocked', prev: 'ok', ev: 77, occurred_at: '2026-11-20T09:57:00.000Z', picture_id: 41 },
];
const refs = {
  machines: [{ machine_id: 'm1', name: 'Loom 3', line_id: 'line-2' }, { machine_id: 'm2', name: 'Loom 10', line_id: 'line-2' }],
  lines: [{ factory_id: F, line_id: 'line-2', name: 'Press shop' }],
  minDate: null, maxDate: null, shifts: [], display: {},
} as never;

function render(node: ReactNode, seed: (client: QueryClient) => void = () => {}, messages: Record<string, string> | null = null) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  seed(client);
  return renderToString(
    <QueryClientProvider client={client}>
      <LocaleProvider locale={messages ? 'hi' : 'en'} messages={messages}>
        <FactoryRefsProvider value={refs}>{node}</FactoryRefsProvider>
      </LocaleProvider>
    </QueryClientProvider>,
  ).replaceAll('<!-- -->', '');
}
const seed = (cameras: Camera[] = [camera]) => (c: QueryClient) => {
  c.setQueryData<CamerasResponse>(camerasQueryKey(F), { cameras });
  c.setQueryData(cameraEventsQueryKey(F, CAM), { events });
};

describe('the Lidar monitoring page', () => {
  it('the sentence, then a row a monitor: by its machine and line, Watch live and its settings; no picture on the page itself', () => {
    const html = render(<CamerasOverview factoryId={F} />, seed());
    for (const text of ['The lidar monitor is on', 'Lidar monitor at Loom 3', 'Press shop · Online', 'Watch live', 'Settings',
      'What it saw · Lidar monitor at Loom 3']) {
      expect(html).toContain(text);
    }
    expect(html).toMatch(/Lidar monitors<span[^>]*> · 1<\/span>/);
    expect(html).not.toMatch(/[Bb]ottle/);
    expect(html).not.toMatch(/Camera at|Cameras/);   // the owner, 2026-12-29: the name is Lidar monitoring
    // the owner: "no need to showing full page camera, instead a modal for live monitoring"
    expect(html).not.toContain(`/cameras/${CAM}/pictures/42`);
    expect(html).not.toContain('Take a picture');
    expect(html).toContain('Alert pictures are kept 3 months');
  });

  it('several monitors: a row each, in the server\'s order, counted', () => {
    const second: Camera = { ...camera, board_id: 'cam-d4e5f6', machine_id: 'm2', machine_name: 'Loom 10', online: false };
    const html = render(<CamerasOverview factoryId={F} />, seed([camera, second]));
    expect(html).toMatch(/Lidar monitors<span[^>]*> · 2<\/span>/);
    const rows = html.slice(html.indexOf('Lidar monitors<'));   // the sentence above names the one that is off
    expect(rows.indexOf('Lidar monitor at Loom 3')).toBeLessThan(rows.indexOf('Lidar monitor at Loom 10'));
    expect(rows.indexOf('Lidar monitor at Loom 3')).toBeGreaterThan(0);
    expect(html).toContain('1 lidar monitor is offline');
    expect(html.match(/aria-label="Watch live"/g)).toHaveLength(2);
  });

  it('a row\'s dot: green when all is well, amber when it is off or its camera reports a fault, red with something in front of it', () => {
    expect(monitorTone(camera)).toBe('good');
    expect(monitorTone({ ...camera, online: false })).toBe('warn');
    expect(monitorTone({ ...camera, online: false, view: 'blocked' })).toBe('warn');   // off: what it last said is old
    expect(monitorTone({ ...camera, view: 'blocked' })).toBe('bad');
    expect(monitorTone({ ...camera, camera: 'init failed' })).toBe('warn');
    expect(monitorTone({ ...camera, camera: null })).toBe('good');
  });

  it('what it saw: a truck the model found, and a hand from before 2026-12-24 (still listed), with their pictures; firmware 2.9.6\'s something in front of it, clear again', () => {
    const html = render(<CamerasOverview factoryId={F} />, seed());
    expect(html).toContain('A truck');
    expect(html).toContain('A hand in front of the camera');
    expect(html).toContain(`/cameras/${CAM}/pictures/44`);
    expect(html).toContain(`/cameras/${CAM}/pictures/43`);
    expect(html.indexOf('A truck')).toBeLessThan(html.indexOf('A hand in front of the camera'));   // newest first
    expect(html).toContain('Something in front of the camera');
    expect(html).toContain('The view is clear again');
    expect(html).toContain(`/cameras/${CAM}/pictures/41`);
  });

  it('a monitor above a gate with its alert off lists no trucks: its blocks are on its machine\'s page; with the alert on, or not above a gate, it does', () => {
    const gate = { on: true, thing: 'stone' as const, distance_mm: null, mount_mm: 4900, lens: 0.835, calibrated_at: null, gate: { line: 0.5, wall: 'right' as const } };
    expect(listsWhatItSaw({ measure: gate, view_alert: false })).toBe(false);
    expect(listsWhatItSaw({ measure: gate, view_alert: true })).toBe(true);
    expect(listsWhatItSaw({ measure: { ...gate, gate: null }, view_alert: false })).toBe(true);
    expect(listsWhatItSaw({ measure: { ...gate, on: false }, view_alert: false })).toBe(true);   // not measuring: the gate setting does nothing
    expect(listsWhatItSaw({ view_alert: false })).toBe(true);
    const html = render(<CamerasOverview factoryId={F} />, seed([{ ...camera, measure: gate, view_alert: false }]));
    expect(html).toContain('Lidar monitor at Loom 3');
    expect(html).not.toContain('What it saw');
  });

  it('a worker watches live but changes nothing', () => {
    auth.canWriteFactory = false;
    try {
      const html = render(<CamerasOverview factoryId={F} />, seed());
      expect(html).toContain('Watch live');
      expect(html).not.toContain('>Settings<');
      expect(html).not.toContain('aria-label="Settings"');
    } finally {
      auth.canWriteFactory = true;
    }
  });

  it('something in front of it now: said at the top', () => {
    const html = render(<CamerasOverview factoryId={F} />, seed([{ ...camera, view: 'blocked', view_alert: false }]));
    expect(html).toContain('Something is in front of 1 lidar monitor');
    expect(html).toContain('Lidar monitor at Loom 3: check that nobody is blocking it.');
  });

  it('no monitor yet: said, with no list; an offline one, by its own id', () => {
    const none = render(<CamerasOverview factoryId={F} />, seed([]));
    expect(none).toContain('No lidar monitor yet');
    expect(none).toContain('Once a lidar monitor is added to this factory, it shows here.');
    expect(none).not.toContain('Lidar monitors<');
    const off = render(<CamerasOverview factoryId={F} />, seed([{ ...camera, online: false, last_picture: null, machine_name: null }]));
    expect(off).toContain('1 lidar monitor is offline');
    expect(off).toContain(`Lidar monitor ${CAM}: check its power and WiFi.`);
    expect(off).toMatch(/Press shop · Offline since /);
  });

  it('in Hindi', () => {
    const html = render(<CamerasOverview factoryId={F} />, seed(), hi);
    expect(html).toContain(hi['Watch live']);
    expect(html).toContain(hi['The lidar monitor is on']);
    expect(html).toContain(hi['Lidar monitors']);
    expect(html).toContain(hi['Lidar monitor at {machine}'].replace('{machine}', 'Loom 3'));
    expect(html).toContain(`aria-label="${hi.Refresh}"`);
  });

  it('a Refresh button beside the sentence (the page has no date bar, so no countdown); it fetches this factory\'s monitors and what each saw again', () => {
    const html = render(<CamerasOverview factoryId={F} />, seed());
    expect(html).toMatch(/<button[^>]*aria-label="Refresh"[^>]*>/);
    expect(html.indexOf('aria-label="Refresh"')).toBeLessThan(html.indexOf('Lidar monitor at Loom 3'));   // at the top
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    seed()(client);
    client.setQueryData(camerasQueryKey('other-mill'), { cameras: [] });
    refreshCameras(client, F);
    expect(client.getQueryState(camerasQueryKey(F))?.isInvalidated).toBe(true);
    expect(client.getQueryState(cameraEventsQueryKey(F, CAM))?.isInvalidated).toBe(true);
    expect(client.getQueryState(camerasQueryKey('other-mill'))?.isInvalidated).toBe(false);
  });
});

describe('a truck in the list of what it saw', () => {
  const row = (entry: CameraEvent['entry'], messages: Record<string, string> | null = null) => render(
    <EventRow factoryId={F} boardId={CAM} event={{ ...events[0], entry }} />, undefined, messages,
  ).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  const RJ = { number: 'RJ14 GA 1234', size: '10', stone: 'Makrana White', blocks: 3, by: 'Ravi', at: '2026-11-20T10:07:00.000Z' };

  it('says what its workers said of it, and who and when', () => {
    expect(row(RJ)).toBe('A truck 20 Nov, 03:29 pm RJ14 GA 1234 · 10 wheels · Makrana White · 3 blocks Ravi · 20 Nov, 03:37 pm');
    expect(row({ ...RJ, size: 'trailer', stone: null, blocks: 0, by: null })).toBe('A truck 20 Nov, 03:29 pm RJ14 GA 1234 · Trailer · 0 blocks');
    expect(row({ ...RJ, blocks: 1 })).toContain('· 1 block Ravi');
    expect(row(RJ, hi)).toContain('RJ14 GA 1234 · 10 चक्का · Makrana White · 3 ब्लॉक');
  });

  it('nothing more when nobody has, or from a server that does not say', () => {
    for (const none of [null, undefined]) expect(row(none)).toBe('A truck 20 Nov, 03:29 pm');
  });
});

describe('a lidar monitor\'s pop-up (live monitoring)', () => {
  const liveSeed = (c: QueryClient) => {
    c.setQueryData(['live-start', F, CAM, 0], { stream: 'https://api.example/live/abc', session_s: 300 });
    c.setQueryData(['live-status', F, CAM], { fps: 2 });
  };

  it('on: its live view, then its last picture with what kind it is, and a picture now', () => {
    const html = render(<MonitorPanel factoryId={F} camera={camera} />, liveSeed);
    expect(html).toContain('src="https://api.example/live/abc"');
    expect(html).toContain('Live · 2 a second');
    expect(html).toContain('Last picture');
    expect(html).toContain(`/api/v1/factories/${F}/cameras/${CAM}/pictures/42`);
    expect(html).toContain('Routine picture');
    expect(html).toContain('Take a picture');
    expect(html.indexOf('Live · 2 a second')).toBeLessThan(html.indexOf('Last picture'));   // live first
  });

  it('off: no live view is started; why, and the last picture it sent; a picture cannot be asked for', () => {
    const html = render(<MonitorPanel factoryId={F} camera={{ ...camera, online: false }} />, liveSeed);
    expect(html).not.toContain('https://api.example/live/abc');
    expect(html).toMatch(/It is off since .*: no live view until it is back\. Check its power and WiFi\./);
    expect(html).toContain(`/cameras/${CAM}/pictures/42`);
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>.*Take a picture<\/button>/);
    const never = render(<MonitorPanel factoryId={F} camera={{ ...camera, online: false, last_beat_at: null, last_picture: null }} />, liveSeed);
    expect(never).toContain('It has never been heard from: no live view yet. Check its power and WiFi.');
    expect(never).toContain('No picture yet.');
  });

  it('something in front of it now, a camera module fault, its alert switched off: each said', () => {
    const html = render(<MonitorPanel factoryId={F} camera={{ ...camera, view: 'blocked', view_alert: false, camera: 'init failed' }} />, liveSeed);
    expect(html).toContain('Something is in front of the camera right now.');
    expect(html).toContain('The camera module reports a fault: init failed.');
    expect(html).toContain('Its alert is switched off: what it sees is only listed below.');
  });

  it('a worker watches and sees the last picture, but asks for none', () => {
    auth.canWriteFactory = false;
    try {
      const html = render(<MonitorPanel factoryId={F} camera={{ ...camera, view_alert: false }} />, liveSeed);
      expect(html).toContain('Live · 2 a second');
      expect(html).toContain(`/cameras/${CAM}/pictures/42`);
      expect(html).not.toContain('Take a picture');
      expect(html).not.toContain('Its alert is switched off');
    } finally {
      auth.canWriteFactory = true;
    }
  });

  it('what the laser read with the last picture stands under it, in inches; no reading: nothing said', () => {
    const read = render(<MonitorPanel factoryId={F} camera={{ ...camera, last_picture: { ...camera.last_picture!, distance_mm: 3637 } }} />, liveSeed);
    expect(read).toContain('Routine picture');
    expect(read).toContain('The laser read 143.2 in');
    expect(render(<MonitorPanel factoryId={F} camera={camera} />, liveSeed)).not.toContain('The laser read');
    expect(render(<MonitorPanel factoryId={F} camera={{ ...camera, last_picture: { ...camera.last_picture!, distance_mm: null } }} />, liveSeed)).not.toContain('The laser read');
  });

  it('above a gate: no outline or cross on the picture, and one sentence says what it does, with the laser\'s reading', () => {
    const gate = { on: true, thing: 'stone' as const, distance_mm: null, mount_mm: 4900, lens: 0.835, calibrated_at: '2026-12-24T07:00:00.000Z', gate: { line: 0.5, wall: 'right' as const } };
    const html = render(<MonitorPanel factoryId={F} camera={{ ...camera, measure: gate, view_alert: false, last_picture: { ...camera.last_picture!, distance_mm: 4900 } }} />, liveSeed);
    expect(html).toContain('Each trolley that rolls under it is counted and measured. Its blocks are on its machine&#x27;s page.');
    expect(html.match(/The laser read 192\.9 in/g)).toHaveLength(1);   // once, under the sentence
    expect(html).not.toContain('viewBox="0 0 640 480"');
    expect(html).not.toContain('has not been measured');
    expect(html).not.toContain('Its alert is switched off');   // nothing is listed below for it
  });
});

describe('adding a lidar monitor (our super admin)', () => {
  const board = (over: Partial<AdminBoard>): AdminBoard => ({
    board_id: 'cam-111111', factory_id: 'unclaimed', line_id: 'line-1', onboarded_at: null, kind: 'cam', last_beat_at: null, beat: null,
    settings: null, cfg_version: null, settings_sent_at: null, ...over,
  } as AdminBoard);
  const boards = [
    board({ board_id: 'cam-111111', last_beat_at: '2026-12-29T10:00:00.000Z' }),
    board({ board_id: 'cam-222222', last_beat_at: '2026-12-29T11:00:00.000Z' }),
    board({ board_id: 'cam-333333', factory_id: 'mill-02' }),                              // somebody's already
    board({ board_id: 'revb-444444', kind: 'board' }),                                     // a new board, but no camera
    board({ board_id: 'revb-555555', kind: undefined, beat: { hw: 'cam' } as never }),     // says it is one in its heartbeats
  ];
  const seedBoards = (list: AdminBoard[]) => (c: QueryClient) => c.setQueryData(['admin-boards'], { broker: 'ok', logins: null, boards: list });

  it('the Add button is our super admin\'s alone', () => {
    expect(render(<CamerasOverview factoryId={F} />, seed())).not.toContain('Add a lidar monitor');
    auth.isSuperAdmin = true;
    try {
      const html = render(<CamerasOverview factoryId={F} />, seed());
      expect(html).toMatch(/<button[^>]*aria-label="Add a lidar monitor"[^>]*>/);
      expect(render(<CamerasOverview factoryId={F} />, seed([]))).toContain('aria-label="Add a lidar monitor"');   // the first one too
    } finally {
      auth.isSuperAdmin = false;
    }
  });

  it('the new monitors waiting: camera boards in no factory yet, the one heard from last first', () => {
    expect(newMonitors(boards).map((b) => b.board_id)).toEqual(['cam-222222', 'cam-111111', 'revb-555555']);
    expect(newMonitors([])).toEqual([]);
  });

  it('which one is added: the one picked while it still waits; the only one there is; else none', () => {
    const waiting = newMonitors(boards);
    expect(pickedMonitor(waiting, 'cam-111111')).toBe('cam-111111');
    expect(pickedMonitor(waiting, 'cam-999999')).toBe('');      // picked, then claimed by somebody else
    expect(pickedMonitor(waiting, '')).toBe('');                 // several: none until one is picked
    expect(pickedMonitor(waiting.slice(0, 1), '')).toBe('cam-222222');
    expect(pickedMonitor([], 'cam-111111')).toBe('');
  });

  it('on air: heard from within three minutes of when the list was fetched; never heard from: not', () => {
    const at = Date.parse('2026-12-29T11:00:00.000Z');
    expect(onAir({ last_beat_at: '2026-12-29T10:58:00.000Z' }, at)).toBe(true);
    expect(onAir({ last_beat_at: new Date(at - ON_AIR_MS).toISOString() }, at)).toBe(false);
    expect(onAir({ last_beat_at: null }, at)).toBe(false);
    const html = render(<AddMonitorForm factoryId={F} onClose={() => {}} />, seedBoards([board({ last_beat_at: new Date().toISOString() }), board({ board_id: 'cam-777777' })]));
    expect(html).toContain('Online');
    expect(html).toContain('Never heard from');
  });

  it('the form lists them to pick from; Add waits until one is picked', () => {
    const html = render(<AddMonitorForm factoryId={F} onClose={() => {}} />, seedBoards(boards));
    expect(html).toContain('Switch the new lidar monitor on and let it join the WiFi');
    for (const id of ['cam-111111', 'cam-222222', 'revb-555555']) expect(html).toContain(id);
    expect(html).not.toContain('cam-333333');
    expect(html).not.toContain('revb-444444');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Add<\/button>/);
  });

  it('one waiting: picked already, and Add waits until it is said what it is for; none waiting: said', () => {
    const one = render(<AddMonitorForm factoryId={F} onClose={() => {}} />, seedBoards(boards.slice(0, 1)));
    expect(one).toMatch(/<input type="radio" name="new-monitor" checked=""\/>/);
    expect([...one.matchAll(/<option value="([^"]*)"[^>]*>([^<]*)</g)].map((m) => [m[1], m[2]])).toEqual([['', 'Choose…'], ['trolley', 'Gangsaw trolley'], ['truck', 'Truck']]);
    expect(one).toMatch(/<button[^>]*disabled=""[^>]*>Add<\/button>/);
    const none = render(<AddMonitorForm factoryId={F} onClose={() => {}} />, seedBoards(boards.slice(2, 4)));
    expect(none).toContain('No new lidar monitor is waiting. This looks again every few seconds.');
    expect(none).not.toContain('What this camera is for');
    expect(none).toMatch(/<button[^>]*disabled=""[^>]*>Add<\/button>/);
  });
});

describe('what a monitor is for (the owner, 2026-12-31)', () => {
  const MEASURE = { on: true, thing: 'stone' as const, distance_mm: null, mount_mm: 4900, lens: 0.8, calibrated_at: '2026-12-24T07:00:00.000Z', gate: { line: 0.5, wall: 'right' as const } };
  const settings = (more: Partial<Camera>) => render(<CameraSettingsForm factoryId={F} camera={{ ...camera, measure: MEASURE, ...more }} onClose={() => {}} />);
  const chosen = (html: string) => /<select[^>]*aria-label="What this camera is for"[\s\S]*?<\/select>/.exec(html)?.[0].match(/<option value="([^"]*)" selected=""/)?.[1];

  it('its row says it; the list of what it saw is there for trucks, not for trolleys', () => {
    const page = (use: Camera['use']) => render(<CamerasOverview factoryId={F} />, seed([{ ...camera, use }]));
    expect(page('truck')).toContain('Truck · Press shop · Online');
    expect(page('truck')).toContain('What it saw');
    expect(page('trolley')).toContain('Gangsaw trolley · Press shop · Online');
    expect(page('trolley')).not.toContain('What it saw');
    expect(page(null)).toContain('>Press shop · Online');
  });

  it('its settings ask only what goes with it', () => {
    const truck = settings({ use: 'truck' });
    expect(chosen(truck)).toBe('truck');
    expect(truck).toContain('Alert when it sees a truck');
    for (const measuring of ['Measure what lies under it', 'It hangs above a gate', 'The scale']) expect(truck).not.toContain(measuring);
    const trolley = settings({ use: 'trolley' });
    expect(chosen(trolley)).toBe('trolley');
    expect(trolley).not.toContain('Alert when it sees a truck');
    for (const measuring of ['Measure what lies under it', 'It hangs above a gate', 'The scale']) expect(trolley).toContain(measuring);
    // nobody has said: everything, as before
    const both = settings({ use: null });
    expect(chosen(both)).toBe('');
    for (const asked of ['Alert when it sees a truck', 'Measure what lies under it']) expect(both).toContain(asked);
  });
});

describe('a camera\'s settings', () => {
  it('the alert switch (on), the machine it is at, how often a picture, how it is mounted', () => {
    const html = render(<CameraSettingsForm factoryId={F} camera={camera} onClose={() => {}} />);
    expect(html).toMatch(/<input type="checkbox" class="mt-1" checked=""\/>/);   // the alert, on
    expect(html).toContain('Alert when it sees a truck');
    expect(html).toContain('An AI model looks at its pictures of whatever moves: a truck at the gate.');
    expect(html).not.toMatch(/a truck or a hand|a hand in front of the camera/);   // the server no longer looks for a hand (2026-12-24)
    expect(html).toMatch(/<option value="m1" selected="">Loom 3<\/option>/);
    expect(html).toContain('Loom 10');
    expect(html).toMatch(/<option value="600" selected="">Every 10 minutes<\/option>/);
    expect(html).toContain('Only when something happens or I ask');
    expect(html).toContain('Upside down');
    expect(html).toContain('Mirrored');
  });

  it('switched off, an interval not among the choices: shown as they are', () => {
    const html = render(<CameraSettingsForm factoryId={F} camera={{ ...camera, view_alert: false, settings: { ...camera.settings, pic_every_s: 120 } }} onClose={() => {}} />);
    expect(html).toMatch(/<input type="checkbox" class="mt-1"\/>/);
    expect(html).toMatch(/<option value="120" selected="">Every 2 minutes<\/option>/);
  });
});

describe('a camera that measures what lies under it', () => {
  // the owner's box, 2026-12-24: 18.6 x 13.6 cm by tape
  const measure = { on: true, thing: 'any' as const, distance_mm: 150, mount_mm: null, lens: 0.667, calibrated_at: '2026-12-24T07:00:00.000Z' };
  const picture = { id: 680, kind: 'snap' as const, slot: null, state: null, ev: null, taken_at: '2026-12-24T06:43:21.000Z', width: 640, height: 480, bytes: 51639 };
  const box = {
    picture_id: 680, taken_at: '2026-12-24T06:43:21.000Z', width: 640, height: 480, corners: [[28, 54.5], [571.1, 27.2], [571, 412.6], [56.5, 432.7]] as [number, number][],
    length_px: 529.3, width_px: 382.3, fit: 0.828, problem: null, length_mm: 186, width_mm: 134, height_mm: null, distance_mm: 150, distance_from: 'setting' as const,
  };
  const measuring: Camera = { ...camera, measure, last_picture: picture, last_measurement: box };

  it('the thing outlined on its last picture, in the picture\'s own pixels, and its size under it, large', () => {
    const html = render(<MonitorPanel factoryId={F} camera={measuring} />, undefined);
    expect(html).toContain('viewBox="0 0 640 480"');
    expect(html).toContain('<polygon points="28,54.5 571.1,27.2 571,412.6 56.5,432.7"');
    expect(html).toContain('aria-label="The outline of what was measured"');
    expect(html).toContain('7.3 × 5.3 in');
    expect(html).toContain('Length × width · Distance 5.9 in, as typed in Settings');
    expect(html).toMatch(/class="text-xl font-semibold text-foreground">7\.3 × 5\.3 in</);
  });

  it('a camera that does not measure: no outline, no cross, no size line', () => {
    const html = render(<MonitorPanel factoryId={F} camera={camera} />);
    expect(html).not.toContain('<svg viewBox="0 0 640 480"');
    expect(html).not.toContain('<polygon');
    expect(html).not.toMatch(/Length × width|Not measured|has not been measured/);
  });

  it('a picture with no outline: a cross at the middle (where the thing must lie), no shape, and why in a sentence', () => {
    const cut = { ...box, corners: null, length_px: null, width_px: null, length_mm: null, width_mm: null, problem: 'not_in_view' };
    const html = render(<MonitorPanel factoryId={F} camera={{ ...measuring, last_measurement: cut }} />, undefined);
    expect(html).toContain('aria-label="The middle of the picture"');
    expect(html).not.toContain('<polygon');
    expect(html).toContain('Not measured: it is not wholly in the picture. All four sides must be inside it.');
  });

  it('a newer picture not measured yet: the older picture\'s outline is not drawn on it, and it says so', () => {
    const html = render(<MonitorPanel factoryId={F} camera={{ ...measuring, last_picture: { ...picture, id: 681 } }} />, undefined);
    expect(html).not.toContain('<polygon');
    expect(html).toContain('This picture has not been measured yet.');
    expect(html).not.toContain('7.3 × 5.3');
  });

  it('a small copy sent ahead (a camera with large pictures): shown at once, said to be one, the older outline not drawn on it', () => {
    const small = { ...picture, id: 690, width: 800, height: 600, preview: true };
    const html = render(<MonitorPanel factoryId={F} camera={{ ...measuring, last_picture: small }} />, undefined);
    expect(html).toContain(`/cameras/${CAM}/pictures/690`);
    expect(html).toContain('Small copy: the full-size picture is on its way');
    expect(html).toContain('It is measured when the full-size picture arrives, in a few seconds.');
    expect(html).not.toContain('<polygon');
    expect(html).not.toContain('7.3 × 5.3');
  });

  it('an outline with no scale yet: drawn, and what is still to set', () => {
    const html = render(<MonitorPanel factoryId={F} camera={{ ...measuring, last_measurement: { ...box, length_mm: null, width_mm: null } }} />, undefined);
    expect(html).toContain('<polygon');
    expect(html).toContain('Outline found. Set the scale once in Settings, from one thing whose length you know, to get its size.');
  });

  it('a worker sees the outline and the size too', () => {
    auth.canWriteFactory = false;
    try {
      const html = render(<MonitorPanel factoryId={F} camera={measuring} />, undefined);
      expect(html).toContain('7.3 × 5.3 in');
      expect(html).toContain('<polygon');
    } finally {
      auth.canWriteFactory = true;
    }
  });

  it('in Hindi: the words under the picture', () => {
    const html = render(<MonitorPanel factoryId={F} camera={measuring} />, undefined, hi);
    expect(html).toContain('7.3 × 5.3 इंच');
    expect(html).toContain(hi['Length × width']);
    expect(html).toContain(hi['Distance {distance}, as typed in Settings'].replace('{distance}', '5.9 इंच'));
  });

  it('its settings: measuring off by default, with nothing more to fill; on: what it measures, the two distances in inches', () => {
    const off = render(<CameraSettingsForm factoryId={F} camera={camera} onClose={() => {}} />);
    expect(off).toContain('Measure what lies under it');
    expect(off).not.toContain('What it measures');
    expect(off).not.toContain('The scale');
    const on = render(<CameraSettingsForm factoryId={F} camera={{ ...measuring, measure: { ...measure, thing: 'stone', distance_mm: 3412, mount_mm: 5000 } }} onClose={() => {}} />);
    expect(on).toContain('What it measures');
    expect(on).toMatch(/<option value="stone" selected="">Stone: a block or slab of one material<\/option>/);
    expect(on).toContain('Anything: a box, a thing of several colours');
    expect(on).toContain('Distance from the camera to the top of the thing (inches)');
    expect(on).toMatch(/<input[^>]*value="134\.3"/);
    expect(on).toMatch(/<input[^>]*value="196\.9"/);
    expect(on).toContain('Optional: with it, the height of the thing is given too.');
  });

  it('the scale: when it was set; ready to be set from the newest picture; or what to do first', () => {
    const ready = render(<ScaleForm factoryId={F} camera={measuring} />);
    expect(ready).toContain('The scale');
    expect(ready).toMatch(/Set on .*24 Dec.* Set it again if the camera or its lens is changed\./);
    expect(ready).toContain('Longer side of what lies under it now (inches)');
    expect(ready).not.toContain('First save the distance');
    const never = render(<ScaleForm factoryId={F} camera={{ ...measuring, measure: { ...measure, lens: null, calibrated_at: null } }} />);
    expect(never).toContain('Not set yet: sizes show in inches once it is. It is set once.');
    const notReady = render(<ScaleForm factoryId={F} camera={{ ...measuring, last_measurement: { ...box, corners: null, problem: 'no_four_sides' } }} />);
    expect(notReady).toContain('First save the distance, put a thing whose length you know under the middle, and take a picture: its outline must show on the picture.');
    expect(notReady).toMatch(/<input[^>]*disabled=""/);
    expect(notReady).toMatch(/<button[^>]*disabled=""[^>]*>Set the scale<\/button>/);
  });
});

describe('a monitor above a gate, in its settings (2026-12-29)', () => {
  const measure = { on: true, thing: 'stone' as const, distance_mm: null, mount_mm: null, lens: 0.835, calibrated_at: '2026-12-24T07:00:00.000Z', gate: null };
  const gate = { ...measure, mount_mm: 4900, gate: { line: 0.5, wall: 'left' as const } };
  const photo = { ...camera.last_picture!, distance_mm: 4877 };

  it('not measuring: nothing about a gate to fill', () => {
    const html = render(<CameraSettingsForm factoryId={F} camera={camera} onClose={() => {}} />);
    expect(html).not.toContain('It hangs above a gate');
  });

  it('measuring, not above a gate: the switch is there, off; no wall to choose; the height field keeps its words', () => {
    const html = render(<CameraSettingsForm factoryId={F} camera={{ ...camera, measure }} onClose={() => {}} />);
    expect(html).toContain('It hangs above a gate');
    expect(html).toContain('On the wall above a gate, looking straight down, with the trolley rolling under it.');
    expect(html).not.toContain('Where the wall is');
    expect(html).toContain('Height of the camera above what the thing stands on (inches)');
    expect(html).not.toContain('The laser&#x27;s reading of the empty trolley bed (inches)');
    expect(html).toContain('Optional: with it, the height of the thing is given too.');
  });

  it('above a gate: switched on, the wall\'s side as kept, and the laser\'s reading of the empty trolley bed in inches', () => {
    const html = render(<CameraSettingsForm factoryId={F} camera={{ ...camera, measure: gate }} onClose={() => {}} />);
    expect(html).toMatch(/<input type="checkbox" class="mt-1" checked=""\/><span><span class="font-medium">It hangs above a gate/);
    expect(html).toContain('Where the wall is');
    expect(html).toMatch(/<option value="left" selected="">On the left of the picture<\/option>/);
    expect(html).toContain('On the right of the picture');
    expect(html).toContain('The laser&#x27;s reading of the empty trolley bed (inches)');
    expect(html).not.toContain('Height of the camera above what the thing stands on (inches)');
    expect(html).toMatch(/<input[^>]*value="192\.9"/);
    expect(html).toContain('Roll an empty trolley under it, take a picture, and use what the laser read. The height of each block comes from it.');
    expect(html).not.toContain('Use the last picture');   // the last picture came with no reading
  });

  it('which way a trolley rolls in (2026-12-30): asked of a monitor above a gate only; towards the wall until said otherwise, and what is kept is shown', () => {
    const off = render(<CameraSettingsForm factoryId={F} camera={{ ...camera, measure }} onClose={() => {}} />);
    expect(off).not.toContain('Which way a trolley rolls in');
    // a gate set before this was asked: towards the wall
    const usual = render(<CameraSettingsForm factoryId={F} camera={{ ...camera, measure: gate }} onClose={() => {}} />);
    expect(usual).toContain('Which way a trolley rolls in, to the machine');
    expect(usual).toMatch(/<option value="wall" selected="">Towards the wall, and under it<\/option>/);
    expect(usual).toContain('Out from under the wall, away from it');
    expect(usual).toContain('A trolley rolling the other way is rolling out: that is cut marble, and it is not put in the queue.');
    const other = render(<CameraSettingsForm factoryId={F} camera={{ ...camera, measure: { ...gate, gate: { ...gate.gate, inwards: 'away' as const } } }} onClose={() => {}} />);
    expect(other).toMatch(/<option value="away" selected="">Out from under the wall, away from it<\/option>/);
    const hindi = render(<CameraSettingsForm factoryId={F} camera={{ ...camera, measure: gate }} onClose={() => {}} />, undefined, hi);
    expect(hindi).toContain(hi['Which way a trolley rolls in, to the machine']);
    expect(hindi).toContain(hi['Towards the wall, and under it']);
  });

  it('the last picture came with a laser reading: one tap takes it; already the same: nothing to take', () => {
    const html = render(<CameraSettingsForm factoryId={F} camera={{ ...camera, measure: gate, last_picture: photo }} onClose={() => {}} />);
    expect(html).toMatch(/<button(?![^>]*disabled="")[^>]*>Use the last picture&#x27;s reading: 192\.0 in<\/button>/);
    const same = render(<CameraSettingsForm factoryId={F} camera={{ ...camera, measure: gate, last_picture: { ...photo, distance_mm: 4900 } }} onClose={() => {}} />);
    expect(same).toMatch(/<button[^>]*disabled=""[^>]*>Use the last picture&#x27;s reading: 192\.9 in<\/button>/);
  });

  it('the scale above a gate: when it was set and how to set it again; not set: no trolley can be measured, said in amber', () => {
    const set = render(<ScaleForm factoryId={F} camera={{ ...camera, measure: gate }} />);
    expect(set).toMatch(/Set on .*24 Dec.* Set it again if the camera or its lens is changed\./);
    expect(set).toContain('To set it: switch &quot;It hangs above a gate&quot; off and save, set the scale from one thing whose length you know, then switch it on again.');
    expect(set).not.toContain('Longer side of what lies under it now (inches)');   // no single picture is outlined above a gate
    expect(set).not.toContain('Set the scale</button>');
    const never = render(<ScaleForm factoryId={F} camera={{ ...camera, measure: { ...gate, lens: null, calibrated_at: null } }} />);
    expect(never).toMatch(/class="text-xs text-amber-700">Not set yet: no trolley can be measured until it is\./);
  });

  it('in Hindi', () => {
    const html = render(<CameraSettingsForm factoryId={F} camera={{ ...camera, measure: gate }} onClose={() => {}} />, undefined, hi);
    expect(html).toContain(hi['It hangs above a gate']);
    expect(html).toContain(hi['Where the wall is']);
    expect(html).toContain(hi['On the left of the picture']);
  });
});

describe('a camera\'s white (its colours), in its settings', () => {
  const modern: Camera = { ...camera, fw: '2.12.0-cam-uxga' };
  const SHEET = 'Put a plain white sheet of paper under the middle of the picture, in the light the camera works in, then press Fix colours.';

  it('every camera\'s settings have it, whether it measures or not', () => {
    const html = render(<CameraSettingsForm factoryId={F} camera={modern} onClose={() => {}} />);
    expect(html).toContain('Colours of the pictures');
    expect(html).toContain(SHEET);
    expect(html).toMatch(/<button[^>]*>Fix colours<\/button>/);
  });

  it('automatic: what that means, Fix colours ready, nothing to go back to', () => {
    const html = render(<WhiteForm factoryId={F} camera={modern} />);
    expect(html).toContain('Automatic: the camera guesses the colour of the light for each picture, so pictures can come out green and differ from one to the next.');
    expect(html).toMatch(/<button(?![^>]*disabled="")[^>]*>Fix colours<\/button>/);
    expect(html).not.toContain('Back to automatic');
    // a server from before it says nothing of the white: the same
    expect(render(<WhiteForm factoryId={F} camera={{ ...modern, white: undefined }} />)).toContain('Automatic: the camera guesses');
  });

  it('being set: which picture of how many, the button waits, and the page asks again every two seconds', () => {
    const html = render(<WhiteForm factoryId={F} camera={{ ...modern, white: { state: 'setting', round: 2, rounds: 6, started_at: '2026-12-25T08:00:00.000Z' } }} />);
    expect(html).toContain('Fixing the colours: picture 2 of at most 6. Leave the white sheet under the camera.');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Fixing…<\/button>/);
    expect(html).not.toContain('Back to automatic');
    expect(WHITE_REFRESH_MS).toBe(2000);
  });

  it('set: since when, Fix colours again, and the way back to automatic', () => {
    const set: Camera = { ...modern, settings: { ...modern.settings, wb: [1500, 1024, 1300] }, white: { state: 'set', gains: [1500, 1024, 1300], off: 0.01, set_at: '2026-12-25T08:00:07.000Z' } };
    const html = render(<WhiteForm factoryId={F} camera={set} />);
    expect(html).toMatch(/Fixed on .*25 Dec.*: every picture now has true colours, the same in each\. Fix them again if the lamp is changed\./);
    expect(html).toMatch(/<button(?![^>]*disabled="")[^>]*>Fix colours<\/button>/);
    expect(html).toMatch(/<button[^>]*>Back to automatic<\/button>/);
  });

  it('not set: why, and what it is on now', () => {
    const dark = render(<WhiteForm factoryId={F} camera={{ ...modern, white: { state: 'failed', problem: 'too_dark', at: '2026-12-25T08:00:07.000Z', fixed: false } }} />);
    expect(dark).toContain('Not fixed: the white sheet came out too dark. Give it more light and try again. It is on automatic.');
    expect(dark).not.toContain('Back to automatic');
    const silent: Camera = { ...modern, settings: { ...modern.settings, wb: [1500, 1024, 1300] }, white: { state: 'failed', problem: 'no_answer', at: null, fixed: true } };
    const html = render(<WhiteForm factoryId={F} camera={silent} />);
    expect(html).toContain('Not fixed: the camera did not answer. See that it is on and try again. It is on the colours fixed before.');
    expect(html).toMatch(/<button[^>]*>Back to automatic<\/button>/);
  });

  it('a camera whose software is too old, or that is off: said, and Fix colours waits', () => {
    const old = render(<WhiteForm factoryId={F} camera={camera} />);   // 2.9.6
    expect(old).toContain('This camera&#x27;s software cannot fix its colours yet: update it first.');
    expect(old).toMatch(/<button[^>]*disabled=""[^>]*>Fix colours<\/button>/);
    const off = render(<WhiteForm factoryId={F} camera={{ ...modern, online: false }} />);
    expect(off).toContain('The camera is off: its colours can be fixed when it is on.');
    expect(off).toMatch(/<button[^>]*disabled=""[^>]*>Fix colours<\/button>/);
    expect(off).not.toContain('cannot fix its colours yet');
  });

  it('in Hindi', () => {
    const html = render(<WhiteForm factoryId={F} camera={modern} />, () => {}, hi);
    expect(html).toContain('तस्वीरों के रंग');
    expect(html).toContain('रंग ठीक करें');
    expect(html).toContain('अपने आप: कैमरा हर तस्वीर के लिए रोशनी का रंग अंदाज़े से तय करता है');
    expect(html).not.toContain('Fix colours');
  });
});
