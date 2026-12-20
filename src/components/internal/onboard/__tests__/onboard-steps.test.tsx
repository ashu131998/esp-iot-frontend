/**
 * The onboarding wizard's steps rendered with sample drafts (server render, so it runs without a
 * browser or a backend): each shows what a staff member fills in, and the review never shows a
 * password.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { FactoryIdHint } from '@/components/internal/onboard/factory-id-hint';
import type { AdminBoard } from '@/lib/board-status';
import type { DisplayPage } from '@/lib/display';
import {
  emptySetupDraft, newBoard, newContact, newLine, newMachine, newWifi, newWorker, setAdminEmail, type SetupDraft,
} from '@/lib/onboarding';

vi.mock('next/link', () => ({
  default: ({ href, children, className }: { href: string; children: ReactNode; className?: string }) => <a href={href} className={className}>{children}</a>,
}));

const { LookStep } = await import('@/components/internal/onboard/look-step');
const { SubscriptionStep } = await import('@/components/internal/onboard/subscription-step');
const { LinesStep } = await import('@/components/internal/onboard/lines-step');
const { WifiStep } = await import('@/components/internal/onboard/wifi-step');
const { BoardsStep } = await import('@/components/internal/onboard/boards-step');
const { WorkersEditor } = await import('@/components/internal/onboard/workers-editor');
const { ReportsStep } = await import('@/components/internal/onboard/reports-step');
const { ReviewStep } = await import('@/components/internal/onboard/review-step');
const { CompanyStep } = await import('@/components/internal/onboard/company-step');
const { PlantsStep } = await import('@/components/internal/onboard/plants-step');
const { OnboardDone } = await import('@/components/internal/onboard/onboard-done');

const noop = () => {};
function render(node: ReactNode, catalog?: DisplayPage[], boards?: Partial<AdminBoard>[]) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  if (catalog) client.setQueryData(['display-catalog'], { pages: catalog });
  if (boards) client.setQueryData(['admin-boards'], { broker: 'ok', logins: null, boards });
  // React marks the joins between adjacent text pieces with <!-- -->: read the text as one.
  return renderToString(<QueryClientProvider client={client}>{node}</QueryClientProvider>).replaceAll('<!-- -->', '');
}

function filled(): SetupDraft {
  const d = emptySetupDraft('2026-11-03');
  d.company = { mode: 'existing', company_id: 'shree-group', name: 'Shree Group' };
  d.plants = [{ ...d.plants[0], factory_id: 'shree-mills', name: 'Shree Mills', location: 'Surat', idEdited: true }];
  d.referred_by = 'Patel Looms';
  d.admins = [{ ...setAdminEmail(d.admins[0], 'owner@shree.in'), password: 'AdminPass123' }];
  const line = newLine('line-1', 'Weaving A');
  d.lines = [line];
  d.machines = [newMachine(line.key, 'Machine #1'), newMachine(line.key, 'Machine #2')];
  d.wifi = [{ ...newWifi(), ssid: 'Shree-Office', pass: 'WifiSecret99' }, { ...newWifi(), ssid: 'Shree-Floor', pass: '' }];
  d.boards = [{ ...newBoard('revb-311d80'), channels: { I1: d.machines[0].key, P1: d.machines[0].key } }, newBoard('rescue-a1b2c3', true)];
  d.workers = [{ ...newWorker(), name: 'Ravi', email: 'ravi@shree.in', password: 'WorkerPass1' }, { ...newWorker(), name: 'Sita' }];
  d.subscription = { ...d.subscription, enabled: true, ends_on: '2027-11-02', plan: 'Standard', machines: '40', monthly_amount: '24000' };
  d.reports = { ...d.reports, emails: 'owner@shree.in', owner_contacts: [{ ...newContact(), name: 'Mr Shah', phone: '+919876543210' }], value_per_loom_hour: '350' };
  return d;
}

describe('the factory ID hint', () => {
  it('the address it becomes, the characters allowed, and that it is for good', () => {
    const html = renderToString(<FactoryIdHint id="shree-mills" />).replaceAll('<!-- -->', '');
    expect(html).toContain('shree-mills.floorbeat.in');
    expect(html).toContain('Only lowercase letters (a–z), digits (0–9) and hyphens (-)');
    expect(html).toContain('no spaces, no &quot;_&quot;, no capital letters');
    expect(html).toContain('It cannot be changed later.');
    expect(renderToString(<FactoryIdHint id="  " />).replaceAll('<!-- -->', '')).toContain('….floorbeat.in');   // nothing typed yet
  });
});

describe('wizard steps', () => {
  it('Look: logo, colour, and the pages with their default switches', () => {
    const pages: DisplayPage[] = [
      { key: 'overview', label: 'Overview', fixed: true, default: true, sections: [{ key: 'overview.cards', label: 'Summary cards', default: true }] },
      { key: 'vibration', label: 'Vibration', fixed: false, default: false, sections: [] },
    ];
    const html = render(<LookStep value={{ accent_color: '', logo: null, features: {} }} onChange={noop} tried={false} />, pages);
    expect(html).toContain('Brand colour');
    expect(html).toContain('Choose a file');
    expect(html).toContain('Overview');
    expect(html).toContain('always on');
    expect(html).toContain('Summary cards');
    expect(html).toContain('Vibration');
  });

  it('Subscription: off by default; on, the dates and quick lengths', () => {
    expect(render(<SubscriptionStep value={emptySetupDraft('2026-11-03').subscription} onChange={noop} tried={false} />)).not.toContain('Ends on');
    const html = render(<SubscriptionStep value={filled().subscription} onChange={noop} tried={false} />);
    expect(html).toContain('Ends on (included)');
    expect(html).toContain('1 year');
    expect(html).toContain('3 Nov 2026 – 2 Nov 2027');
  });

  it('Lines & machines: the lines, a run of machines, the machine table', () => {
    const d = filled();
    const html = render(<LinesStep lines={d.lines} machines={d.machines} onChange={noop} tried={false} />);
    expect(html).toContain('Weaving A');
    expect(html).toContain('Add machines in one go');
    expect(html).toContain('Machines (2)');
    expect(html).toContain('Machine #1');
    expect(html).toMatch(/Add 10 machines/);   // Machine #3 … #12: #1 and #2 are there already
  });

  it('WiFi: names shown, passwords hidden', () => {
    const html = render(<WifiStep value={filled().wifi} onChange={noop} tried={false} />);
    expect(html).toContain('Shree-Office');
    expect(html).toContain('type="password"');
    expect(html).toContain('Up to 8');
  });

  it('Boards: the ones waiting, and each picked one with what its sensors measure (no line to pick)', () => {
    const d = filled();
    const waiting: Partial<AdminBoard>[] = [
      { board_id: 'revb-311d80', factory_id: 'unclaimed', line_id: 'new', online: true, beat: { fw: '2.7.0', st: 'pass' } },
      { board_id: 'revb-9f0e1d', factory_id: 'unclaimed', line_id: 'new', online: false, beat: { fw: '2.7.0' } },
      { board_id: 'rescue-a1b2c3', factory_id: 'unclaimed', line_id: 'new', online: true, kind: 'rescue', beat: { hw: 'rescue' } },
      { board_id: 'revb-304ad0', factory_id: 'demo-mill', line_id: 'line-1', online: true, beat: null },
    ];
    const html = render(<BoardsStep value={d.boards} lines={d.lines} machines={d.machines} onChange={noop} canClaim />, undefined, waiting);
    expect(html).toContain('Waiting to be claimed');
    for (const text of ['revb-9f0e1d', 'Online', 'Not connected', 'fw 2.7.0', 'Pass', 'Rescue box', 'Weaving A', 'I1 · current (CT)', 'P2 · proximity', 'Not used', 'Machine #2']) {
      expect(html).toContain(text);
    }
    expect(html).not.toContain('revb-304ad0');   // in a factory already
    expect(html.match(/>Added</g)).toHaveLength(2);
    expect(html).toContain('Goes to the factory alone');
    expect(html).not.toContain('Pick a line');   // the server puts each board on its machines' line
    expect(html).not.toContain('aria-label="Line of');
    const none = render(<BoardsStep value={[]} lines={d.lines} machines={d.machines} onChange={noop} canClaim />, undefined, []);
    expect(none).toContain('None waiting');
  });

  it('Boards: anyone but a super admin is pointed to the Boards page', () => {
    const d = filled();
    const html = render(<BoardsStep value={[]} lines={d.lines} machines={d.machines} onChange={noop} canClaim={false} />);
    expect(html).toContain('Only a super admin can claim boards');
    expect(html).not.toContain('Waiting to be claimed');
  });

  it('Workers and Reports', () => {
    const d = filled();
    const workers = render(<WorkersEditor value={d.workers} onChange={noop} tried={false} />);
    expect(workers).toContain('Workers (optional)');
    expect(workers).toContain('Email (app login)');
    const reports = render(<ReportsStep value={{ ...d.reports, emails: '' }} onChange={noop} adminEmails={['owner@shree.in']} tried={false} />);
    expect(reports).toContain('Add the admins&#x27; emails');
    expect(reports).toContain('Results figures');
  });

  it('Company: a new one by name, or one of the companies with its factories', () => {
    const companies = [
      { company_id: 'shree-group', name: 'Shree Group', factories: [{ factory_id: 'shree-surat', name: 'Shree Surat' }, { factory_id: 'shree-pune', name: null }] },
      { company_id: 'patel', name: 'Patel Mills', factories: [] },
    ];
    const fresh = render(<CompanyStep value={{ mode: 'new', company_id: '', name: '' }} onChange={noop} companies={companies} tried={false} />);
    expect(fresh).toContain('Company name');
    expect(fresh).toContain('Existing company (2)');
    expect(fresh).not.toContain('Enter the company name');   // not before a Next
    const taken = render(<CompanyStep value={{ mode: 'new', company_id: '', name: 'shree group' }} onChange={noop} companies={companies} tried={false} />);
    expect(taken).toContain('Shree Group is already a company: pick it from the list');   // said at once
    const pick = render(<CompanyStep value={{ mode: 'existing', company_id: 'patel', name: 'Patel Mills' }} onChange={noop} companies={companies} tried />);
    expect(pick).toContain('2 factories: Shree Surat, shree-pune');
    expect(pick).toContain('No factories yet');
    expect(pick).toMatch(/aria-checked="true"[^>]*>(<[^>]+>)*Patel Mills/);
    const none = render(<CompanyStep value={{ mode: 'new', company_id: '', name: '' }} onChange={noop} companies={[]} tried={false} />);
    expect(none).toMatch(/<button[^>]*disabled=""[^>]*>Existing company \(0\)/);
  });

  it('Review: every step summed up, no password anywhere', () => {
    const html = render(<ReviewStep d={filled()} onEdit={noop} />);
    expect(html).toContain('Shree Group');
    expect(html).toContain(' · a plant added to it');
    expect(html).toContain('The admins of Shree Group sign in here too');
    for (const text of ['Shree Mills', 'shree-mills', 'Patel Looms', '3 Nov 2026 – 2 Nov 2027', 'Weaving A', '2 machines', 'Shree-Office', '(open)', 'revb-311d80', 'I1 Machine #1, P1 Machine #1', 'owner@shree.in', '2 workers, 1 with the alert app', 'Mobile alerts on']) {
      expect(html).toContain(text);
    }
    expect(html).toMatch(/rescue-a1b2c3<\/span><span[^>]*> · rescue box/);
    for (const secret of ['AdminPass123', 'WifiSecret99', 'WorkerPass1']) expect(html).not.toContain(secret);
  });

  it('Done: what was made, and app logins that were not', () => {
    const html = render(<OnboardDone
      onAnother={noop}
      result={{
        factory: { factory_id: 'shree-mills', name: 'Shree Mills' } as never,
        admins: [],
        emails: [{ username: 'owner@shree.in', email: 'owner@shree.in', sent: true }],
        lines: 1, machines: 2, wifi: 2,
        workers: [{ worker_id: 'w1', name: 'Ravi', app_login: 'failed: AlertOps down' }, { worker_id: 'w2', name: 'Sita', app_login: 'none' }],
        dashboard_url: 'https://app.floorbeat.in/f/shree-mills',
        request: { company: { name: 'Shree Group' }, factory: { factory_id: 'shree-mills', name: 'Shree Mills', location: '' }, plants: [{ factory_id: 'shree-mills', name: 'Shree Mills', location: '' }], shifts: [], admins: [] },
      }}
    />);
    expect(html).toContain('Shree Mills is set up');
    expect(html).not.toContain('Company:');   // an older answer without one
    expect(html).toContain('Also created: 1 line, 2 machines, 2 WiFi networks, 2 workers.');
    expect(html).toContain('Ravi: failed: AlertOps down');
    expect(html).not.toContain('Sita: none');
    expect(html).toContain('Claim its boards');
  });

  it('Done: a factory of a company without new admins says its admins sign in there', () => {
    const html = render(<OnboardDone
      onAnother={noop}
      result={{
        company: { company_id: 'shree-group', name: 'Shree Group' },
        factory: { factory_id: 'shree-pune', name: 'Shree Pune' } as never,
        admins: [], emails: [], lines: 0, machines: 0, wifi: 0, workers: [],
        dashboard_url: 'https://shree-pune.floorbeat.in/',
        request: { company: { company_id: 'shree-group' }, factory: { factory_id: 'shree-pune', name: 'Shree Pune', location: '' }, plants: [{ factory_id: 'shree-pune', name: 'Shree Pune', location: '' }], shifts: [], admins: [] },
      }}
    />);
    expect(html).toContain('No new admin: the admins of Shree Group sign in here too.');
    expect(html).not.toContain('Welcome email sent');
  });

  it('Done: each board claimed or not, and where to claim the rest', () => {
    const html = render(<OnboardDone
      onAnother={noop}
      result={{
        factory: { factory_id: 'shree-mills', name: 'Shree Mills' } as never,
        admins: [],
        emails: [{ username: 'owner@shree.in', email: 'owner@shree.in', sent: true }],
        company: { company_id: 'shree-group', name: 'Shree Group' },
        lines: 1, machines: 2, wifi: 0, workers: [],
        boards: [
          { board_id: 'revb-311d80', rescue: false, line_id: 'line-1', channels: 2, claim: 'claimed' },
          { board_id: 'revb-9f0e1d', rescue: false, line_id: 'line-1', channels: 1, claim: 'failed: EMQX 503' },
          { board_id: 'rescue-a1b2c3', rescue: true, line_id: 'rescue', channels: 0, claim: 'claimed' },
        ],
        dashboard_url: 'https://app.floorbeat.in/f/shree-mills',
        request: { company: { name: 'Shree Group' }, factory: { factory_id: 'shree-mills', name: 'Shree Mills', location: '' }, plants: [{ factory_id: 'shree-mills', name: 'Shree Mills', location: '' }], shifts: [], admins: [] },
      }}
    />);
    expect(html).toContain('Also created: 1 line, 2 machines, 2 boards claimed.');
    expect(html).toContain('Company: <span class="font-medium text-foreground">Shree Group</span>');
    expect(html).toMatch(/revb-311d80<\/span><span[^>]*> · 2 sensors matched/);   // no line shown: nobody picked one
    expect(html).toContain('Claim those on the Boards page, to this factory:');
    expect(html).toContain('Not claimed: EMQX 503');
    expect(html).toMatch(/rescue-a1b2c3<\/span><span[^>]*> · rescue box/);
    expect(html).toContain('Claim those on the Boards page');
    expect(html).toContain('Its boards');
  });
});

describe('a client with several plants on the form (2026-12-20)', () => {
  const plant = (name: string, id: string, location = '') => ({ key: `k-${id}`, factory_id: id, name, location, idEdited: true });
  const KISHANGARH = plant('Kishangarh', 'inani-kishangarh', 'Kishangarh');
  const MAKRANA = plant('Makrana', 'inani-makrana', 'Makrana');

  it('the Plants step with one plant: its name, location and ID, and a way to add another; nothing to remove', () => {
    const html = render(<PlantsStep plants={[KISHANGARH]} referredBy="" companyName="Inani Marbles" takenIds={[]} tried={false} onChange={noop} />);
    expect(html).toContain('>Plants<');
    for (const label of ['Plant name', 'Location', 'Plant ID', 'Referred by (partner, optional)']) expect(html).toContain(label);
    expect(html).toContain('value="inani-kishangarh"');
    expect(html).toContain('+ Add another plant');
    expect(html).not.toContain('>Remove<');
    expect(html).not.toContain('>Plant 1<');   // one plant is not numbered
  });

  it('with several: each numbered and removable, and what the next steps will ask is said; problems show once Next was tried', () => {
    const html = render(<PlantsStep plants={[KISHANGARH, MAKRANA]} referredBy="Patel Looms" companyName="Inani Marbles" takenIds={[]} tried={false} onChange={noop} />);
    expect(html).toContain('>Plant 1<');
    expect(html).toContain('>Plant 2<');
    expect(html.match(/>Remove</g)).toHaveLength(2);
    expect(html).toContain('the next steps ask each line, board and worker for its plant');
    expect(html).toContain('value="Patel Looms"');
    const clash = render(<PlantsStep plants={[KISHANGARH, { ...MAKRANA, factory_id: 'inani-kishangarh' }]} referredBy="" companyName="Inani Marbles" takenIds={[]} tried onChange={noop} />);
    expect(clash).toContain('Same ID as another plant');
    const taken = render(<PlantsStep plants={[KISHANGARH]} referredBy="" companyName="Inani Marbles" takenIds={['inani-kishangarh']} tried onChange={noop} />);
    expect(taken).toContain('A factory with this ID already exists');
  });

  it('lines and workers are asked for their plant only when there are several', () => {
    const line = newLine('cutting', 'Cutting', MAKRANA.key);
    const many = render(<LinesStep lines={[line]} machines={[]} plants={[KISHANGARH, MAKRANA]} onChange={noop} tried={false} />);
    expect(many).toContain('data-plant-pick');
    expect(many).toMatch(/<option value="k-inani-makrana" selected="">Makrana<\/option>/);
    expect(render(<LinesStep lines={[line]} machines={[]} plants={[KISHANGARH]} onChange={noop} tried={false} />)).not.toContain('data-plant-pick');
    expect(render(<LinesStep lines={[line]} machines={[]} onChange={noop} tried={false} />)).not.toContain('data-plant-pick');

    const worker = { ...newWorker(), name: 'Ravi' };
    const asked = render(<WorkersEditor value={[worker]} plants={[KISHANGARH, MAKRANA]} onChange={noop} tried={false} />);
    expect(asked).toContain('data-plant-pick');
    expect(asked).toMatch(/<option value="k-inani-kishangarh" selected="">Kishangarh<\/option>/);   // none picked: the first
    expect(render(<WorkersEditor value={[worker]} plants={[KISHANGARH]} onChange={noop} tried={false} />)).not.toContain('data-plant-pick');
  });

  it('Review lists every plant; Done names them all', () => {
    const d = filled();
    d.plants = [KISHANGARH, MAKRANA];
    const review = render(<ReviewStep d={d} onEdit={noop} />);
    expect(review).toContain('Plants (2)');
    expect(review).toContain('inani-kishangarh');
    expect(review).toContain('inani-makrana');
    const one = render(<ReviewStep d={filled()} onEdit={noop} />);
    expect(one).toContain('>Plant<');
    expect(one).not.toContain('Plants (');

    const done = render(<OnboardDone
      onAnother={noop}
      result={{
        company: { company_id: 'inani', name: 'Inani Marbles' },
        factory: { factory_id: 'inani-kishangarh', name: 'Kishangarh' } as never,
        plants: [{ factory_id: 'inani-kishangarh', name: 'Kishangarh', dashboard_url: 'https://dashboard.floorbeat.in' }, { factory_id: 'inani-makrana', name: 'Makrana', dashboard_url: 'https://dashboard.floorbeat.in' }],
        admins: [], emails: [{ username: 'owner@inani.in', email: 'owner@inani.in', sent: true }], lines: 2, machines: 3, wifi: 0, workers: [],
        dashboard_url: 'https://dashboard.floorbeat.in',
        request: { company: { name: 'Inani Marbles' }, factory: { factory_id: 'inani-kishangarh', name: 'Kishangarh', location: '' }, plants: [{ factory_id: 'inani-kishangarh', name: 'Kishangarh', location: '' }, { factory_id: 'inani-makrana', name: 'Makrana', location: '' }], shifts: [], admins: [] },
      }}
    />);
    expect(done).toContain('Inani Marbles: 2 plants are set up');
    expect(done).toContain('data-plants');
    expect(done).toContain('inani-makrana');
    expect(done).toContain('Set up another client or plant');
  });
});
