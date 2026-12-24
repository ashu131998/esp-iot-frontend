/**
 * The Cameras page rendered with sample data (server render): the sentence, each camera with its last picture, Watch
 * live for everyone, a picture now and its settings for admins, something in front of it now, what it saw with the
 * pictures; the settings pop-up; the empty states; Hindi.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { cameraEventsQueryKey, camerasQueryKey, type Camera, type CameraEvent, type CamerasResponse } from '@/lib/cameras';
import { FactoryRefsProvider } from '@/lib/factory-refs-context';
import { LocaleProvider } from '@/lib/i18n/context';
import { hi } from '@/lib/i18n/messages/hi';

const auth = { canWriteFactory: true, isInternalStaff: false };
vi.mock('@/lib/auth-context', () => ({ useAuth: () => auth }));

const { CamerasOverview, refreshCameras } = await import('@/components/factory/cameras-dashboard');
const { CameraSettingsForm, ScaleForm } = await import('@/components/factory/camera-settings');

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

describe('the Cameras page', () => {
  it('the sentence, the camera by its machine and line, its last picture, Watch live, a picture now and its settings', () => {
    const html = render(<CamerasOverview factoryId={F} />, seed());
    for (const text of ['The camera is on', 'Camera at Loom 3', 'Press shop · Online', 'Watch live', 'Take a picture', 'Settings',
      `/api/v1/factories/${F}/cameras/${CAM}/pictures/42`, 'Routine picture', 'What it saw · Camera at Loom 3']) {
      expect(html).toContain(text);
    }
    expect(html).not.toMatch(/[Bb]ottle/);
    expect(html).toContain('Alert pictures are kept 3 months');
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

  it('a worker watches live but asks for no picture and changes nothing', () => {
    auth.canWriteFactory = false;
    try {
      const html = render(<CamerasOverview factoryId={F} />, seed());
      expect(html).toContain('Watch live');
      expect(html).not.toContain('Take a picture');
      expect(html).not.toContain('>Settings<');
    } finally {
      auth.canWriteFactory = true;
    }
  });

  it('something in front of it now: said at the top and on the camera; its alert switched off: said too', () => {
    const html = render(<CamerasOverview factoryId={F} />, seed([{ ...camera, view: 'blocked', view_alert: false }]));
    expect(html).toContain('Something is in front of 1 camera');
    expect(html).toContain('Camera at Loom 3: check that nobody is blocking it.');
    expect(html).toContain('Something is in front of the camera right now.');
    expect(html).toContain('Its alert is switched off: what it sees is only listed below.');
  });

  it('no camera yet; an offline camera with no picture; a camera module fault', () => {
    expect(render(<CamerasOverview factoryId={F} />, seed([]))).toContain('No camera yet');
    const off = render(<CamerasOverview factoryId={F} />, seed([{ ...camera, online: false, last_picture: null, machine_name: null }]));
    expect(off).toContain('1 camera is offline');
    expect(off).toContain(`Camera ${CAM}: check its power and WiFi.`);
    expect(off).toContain('No picture yet.');
    expect(render(<CamerasOverview factoryId={F} />, seed([{ ...camera, camera: 'init failed' }]))).toContain('The camera module reports a fault: init failed.');
  });

  it('in Hindi', () => {
    const html = render(<CamerasOverview factoryId={F} />, seed(), hi);
    expect(html).toContain(hi['Watch live']);
    expect(html).toContain(hi['The camera is on']);
    expect(html).toContain(`aria-label="${hi.Refresh}"`);
  });

  it('a Refresh button beside the sentence (the page has no date bar, so no countdown); it fetches this factory\'s cameras and what each saw again', () => {
    const html = render(<CamerasOverview factoryId={F} />, seed());
    expect(html).toMatch(/<button[^>]*aria-label="Refresh"[^>]*>/);
    expect(html.indexOf('aria-label="Refresh"')).toBeLessThan(html.indexOf('Camera at Loom 3'));   // at the top
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    seed()(client);
    client.setQueryData(camerasQueryKey('other-mill'), { cameras: [] });
    refreshCameras(client, F);
    expect(client.getQueryState(camerasQueryKey(F))?.isInvalidated).toBe(true);
    expect(client.getQueryState(cameraEventsQueryKey(F, CAM))?.isInvalidated).toBe(true);
    expect(client.getQueryState(camerasQueryKey('other-mill'))?.isInvalidated).toBe(false);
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
    const html = render(<CamerasOverview factoryId={F} />, seed([measuring]));
    expect(html).toContain('viewBox="0 0 640 480"');
    expect(html).toContain('<polygon points="28,54.5 571.1,27.2 571,412.6 56.5,432.7"');
    expect(html).toContain('aria-label="The outline of what was measured"');
    expect(html).toContain('18.6 cm × 13.4 cm');
    expect(html).toContain('Length × width · Distance 15.0 cm, as typed in Settings');
    expect(html).toMatch(/class="text-xl font-semibold text-foreground">18\.6 cm × 13\.4 cm</);
  });

  it('a camera that does not measure: no outline, no cross, no size line', () => {
    const html = render(<CamerasOverview factoryId={F} />, seed());
    expect(html).not.toContain('<svg viewBox="0 0 640 480"');
    expect(html).not.toContain('<polygon');
    expect(html).not.toMatch(/Length × width|Not measured|has not been measured/);
  });

  it('a picture with no outline: a cross at the middle (where the thing must lie), no shape, and why in a sentence', () => {
    const cut = { ...box, corners: null, length_px: null, width_px: null, length_mm: null, width_mm: null, problem: 'not_in_view' };
    const html = render(<CamerasOverview factoryId={F} />, seed([{ ...measuring, last_measurement: cut }]));
    expect(html).toContain('aria-label="The middle of the picture"');
    expect(html).not.toContain('<polygon');
    expect(html).toContain('Not measured: it is not wholly in the picture. All four sides must be inside it.');
  });

  it('a newer picture not measured yet: the older picture\'s outline is not drawn on it, and it says so', () => {
    const html = render(<CamerasOverview factoryId={F} />, seed([{ ...measuring, last_picture: { ...picture, id: 681 } }]));
    expect(html).not.toContain('<polygon');
    expect(html).toContain('This picture has not been measured yet.');
    expect(html).not.toContain('18.6 cm');
  });

  it('a small copy sent ahead (a camera with large pictures): shown at once, said to be one, the older outline not drawn on it', () => {
    const small = { ...picture, id: 690, width: 800, height: 600, preview: true };
    const html = render(<CamerasOverview factoryId={F} />, seed([{ ...measuring, last_picture: small }]));
    expect(html).toContain(`/cameras/${CAM}/pictures/690`);
    expect(html).toContain('Small copy: the full-size picture is on its way');
    expect(html).toContain('It is measured when the full-size picture arrives, in a few seconds.');
    expect(html).not.toContain('<polygon');
    expect(html).not.toContain('18.6 cm');
  });

  it('an outline with no scale yet: drawn, and what is still to set', () => {
    const html = render(<CamerasOverview factoryId={F} />, seed([{ ...measuring, last_measurement: { ...box, length_mm: null, width_mm: null } }]));
    expect(html).toContain('<polygon');
    expect(html).toContain('Outline found. Set the scale once in Settings, from one thing whose length you know, to get its size.');
  });

  it('a worker sees the outline and the size too', () => {
    auth.canWriteFactory = false;
    try {
      const html = render(<CamerasOverview factoryId={F} />, seed([measuring]));
      expect(html).toContain('18.6 cm × 13.4 cm');
      expect(html).toContain('<polygon');
    } finally {
      auth.canWriteFactory = true;
    }
  });

  it('in Hindi: the words under the picture', () => {
    const html = render(<CamerasOverview factoryId={F} />, seed([measuring]), hi);
    expect(html).toContain('18.6 cm × 13.4 cm');
    expect(html).toContain(hi['Length × width']);
    expect(html).toContain(hi['Distance {distance}, as typed in Settings'].replace('{distance}', '15.0 cm'));
  });

  it('its settings: measuring off by default, with nothing more to fill; on: what it measures, the two distances in centimetres', () => {
    const off = render(<CameraSettingsForm factoryId={F} camera={camera} onClose={() => {}} />);
    expect(off).toContain('Measure what lies under it');
    expect(off).not.toContain('What it measures');
    expect(off).not.toContain('The scale');
    const on = render(<CameraSettingsForm factoryId={F} camera={{ ...measuring, measure: { ...measure, thing: 'stone', distance_mm: 3412, mount_mm: 5000 } }} onClose={() => {}} />);
    expect(on).toContain('What it measures');
    expect(on).toMatch(/<option value="stone" selected="">Stone: a block or slab of one material<\/option>/);
    expect(on).toContain('Anything: a box, a thing of several colours');
    expect(on).toContain('Distance from the camera to the top of the thing (cm)');
    expect(on).toMatch(/<input[^>]*value="341\.2"/);
    expect(on).toMatch(/<input[^>]*value="500"/);
    expect(on).toContain('Optional: with it, the height of the thing is given too.');
  });

  it('the scale: when it was set; ready to be set from the newest picture; or what to do first', () => {
    const ready = render(<ScaleForm factoryId={F} camera={measuring} />);
    expect(ready).toContain('The scale');
    expect(ready).toMatch(/Set on .*24 Dec.* Set it again if the camera or its lens is changed\./);
    expect(ready).toContain('Longer side of what lies under it now (cm)');
    expect(ready).not.toContain('First save the distance');
    const never = render(<ScaleForm factoryId={F} camera={{ ...measuring, measure: { ...measure, lens: null, calibrated_at: null } }} />);
    expect(never).toContain('Not set yet: sizes show in centimetres once it is. It is set once.');
    const notReady = render(<ScaleForm factoryId={F} camera={{ ...measuring, last_measurement: { ...box, corners: null, problem: 'no_four_sides' } }} />);
    expect(notReady).toContain('First save the distance, put a thing whose length you know under the middle, and take a picture: its outline must show on the picture.');
    expect(notReady).toMatch(/<input[^>]*disabled=""/);
    expect(notReady).toMatch(/<button[^>]*disabled=""[^>]*>Set the scale<\/button>/);
  });
});
