import { describe, expect, it } from 'vitest';

import {
  SETUP_STEPS, adminLoginsOf, adminRows, boardProblems, buildSetupRequest, bulkMachines, companyAdminsOf, companyProblems, emailList, emptySetupDraft, emptyAdmin, isBlankAdmin, lineProblems, lookProblems,
  machineProblems, newBoard, newContact, newLine, newMachine, newPlant, newWifi, newWorker, plantProblems, reportsProblems, reviveSetupDraft, setAdminEmail,
  setupStepsOk, stepOfSection, suggestPlantId, wifiProblems, workerProblems, type SetupDraft,
} from '@/lib/onboarding';
import { draftBody, draftProblems } from '@/lib/subscriptions';

/** A draft with just what is required: the company, the factory and one admin. */
function minimal(): SetupDraft {
  const d = emptySetupDraft('2026-11-03');
  d.company = { mode: 'new', company_id: '', name: 'Shree Group' };
  d.plants = [{ ...d.plants[0], factory_id: 'shree-mills', name: 'Shree Mills', location: 'Surat', idEdited: true }];
  d.admins = [{ ...setAdminEmail(d.admins[0], 'owner@shree.in'), password: 'password1' }];
  return d;
}

describe('the steps', () => {
  it('in order, and server problems map to their step', () => {
    expect(SETUP_STEPS.map((s) => s.key)).toEqual(['company', 'plants', 'look', 'subscription', 'shifts', 'lines', 'wifi', 'boards', 'people', 'reports', 'review']);
    expect(stepOfSection('company')).toBe(0);
    expect(stepOfSection('lines')).toBe(5);
    expect(stepOfSection('boards')).toBe(7);
    expect(stepOfSection('people')).toBe(8);
    expect(stepOfSection('unknown')).toBe(0);
  });

  it('only the company, the factory and an admin are required: every other step is fine left empty', () => {
    const ok = setupStepsOk(minimal(), [], draftProblems);
    expect(ok.every(Boolean)).toBe(true);
    const empty = emptySetupDraft('2026-11-03');
    const steps = setupStepsOk(empty, [], draftProblems);
    expect(steps[stepOfSection('company')]).toBe(false);
    expect(steps[stepOfSection('factory')]).toBe(false);
    expect(steps[stepOfSection('people')]).toBe(false);   // one admin needed
  });
});

describe('the company (the first step)', () => {
  const companies = [
    { company_id: 'shree-group', name: 'Shree Group', factories: [{ factory_id: 'shree-surat', name: 'Shree Surat' }] },
    { company_id: 'patel', name: 'Patel Mills', factories: [] },
  ];

  it('a new one needs a name of its own (case and spacing aside), at most 120 characters', () => {
    expect(companyProblems({ mode: 'new', company_id: '', name: 'New Mills' }, companies)).toEqual({});
    expect(companyProblems({ mode: 'new', company_id: '', name: '   ' }, companies)).toEqual({ company: 'Enter the company name' });
    expect(companyProblems({ mode: 'new', company_id: '', name: ' shree   group ' }, companies))
      .toEqual({ company: 'Shree Group is already a company: pick it from the list' });
    expect(companyProblems({ mode: 'new', company_id: '', name: 'x'.repeat(121) }, companies)).toEqual({ company: 'At most 120 characters' });
  });

  it('an existing one must be picked, and still be there (while the list loads, the server checks)', () => {
    expect(companyProblems({ mode: 'existing', company_id: 'patel', name: 'Patel Mills' }, companies)).toEqual({});
    expect(companyProblems({ mode: 'existing', company_id: '', name: '' }, companies)).toEqual({ company: 'Pick the company' });
    expect(companyProblems({ mode: 'existing', company_id: 'gone', name: 'Gone' }, companies))
      .toEqual({ company: 'That company no longer exists: pick another' });
    expect(companyProblems({ mode: 'existing', company_id: 'gone', name: 'Gone' }, [])).toEqual({});
  });

  it('a factory of a company with admins: they cover it, a new admin is optional (an empty row is none)', () => {
    const withAdmins = [{ ...companies[0], admins: [{ username: 'boss', email: 'boss@shree.in' }] }, companies[1]];
    const d = minimal();
    const blank = emptyAdmin('k2');
    expect(isBlankAdmin(blank)).toBe(true);
    expect(isBlankAdmin(d.admins[0])).toBe(false);
    const existing = { ...d, company: { mode: 'existing' as const, company_id: 'shree-group', name: 'Shree Group' }, admins: [blank] };
    expect(companyAdminsOf(existing.company, withAdmins)).toEqual([{ username: 'boss', email: 'boss@shree.in' }]);
    expect(adminRows(existing, withAdmins)).toEqual([]);
    expect(setupStepsOk(existing, [], draftProblems, withAdmins)[stepOfSection('people')]).toBe(true);
    expect(buildSetupRequest(existing, draftBody).admins).toEqual([]);
    // A company without admins, or a new one: the row is needed.
    expect(setupStepsOk({ ...existing, company: { ...existing.company, company_id: 'patel' } }, [], draftProblems, withAdmins)[stepOfSection('people')]).toBe(false);
    expect(setupStepsOk({ ...existing, company: { mode: 'new', company_id: '', name: 'New Co' } }, [], draftProblems, withAdmins)[stepOfSection('people')]).toBe(false);
    // A row someone started is checked as before.
    const started = { ...existing, admins: [{ ...blank, email: 'half@' }] };
    expect(setupStepsOk(started, [], draftProblems, withAdmins)[stepOfSection('people')]).toBe(false);
  });

  it('the step follows it; to the API: the picked company\'s id, or the new name tidied', () => {
    const d = minimal();
    expect(setupStepsOk({ ...d, company: { mode: 'new', company_id: '', name: 'shree group' } }, [], draftProblems, companies)[0]).toBe(false);
    expect(buildSetupRequest(d, draftBody).company).toEqual({ name: 'Shree Group' });
    expect(buildSetupRequest({ ...d, company: { mode: 'new', company_id: '', name: '  New   Mills ' } }, draftBody).company).toEqual({ name: 'New Mills' });
    expect(buildSetupRequest({ ...d, company: { mode: 'existing', company_id: 'patel', name: 'Patel Mills' } }, draftBody).company).toEqual({ company_id: 'patel' });
  });
});

describe('lines and machines', () => {
  it('a run of machines: names in order, skipping ones already there', () => {
    const line = newLine('line-1', 'Weaving');
    const made = bulkMachines({ prefix: 'Loom #', from: 1, to: 4, line_key: line.key, type: 'rapier', target_units_per_hour: '12' }, [newMachine(line.key, 'Loom #2')]);
    expect(made.map((m) => m.name)).toEqual(['Loom #1', 'Loom #3', 'Loom #4']);
    expect(made[0]).toMatchObject({ line_key: line.key, type: 'rapier', target_units_per_hour: '12' });
    expect(bulkMachines({ prefix: 'L', from: 5, to: 1, line_key: line.key })).toEqual([]);
  });

  it('a label each; line IDs valid and distinct; never "rescue"', () => {
    expect(lineProblems([newLine('line-1', 'Weaving A'), newLine('Line-1', 'Weaving B'), newLine('rescue', 'Rescue'), newLine('a b', 'Odd')])).toEqual([
      {}, { line_id: 'Same ID as another line' }, { line_id: '"rescue" is kept for the rescue box' }, { line_id: 'Letters, digits, - and _ only' },
    ]);
    expect(lineProblems([newLine('line-1'), newLine('line-2', 'x'.repeat(81))])).toEqual([{ name: 'Enter its label' }, { name: 'At most 80 characters' }]);
  });

  it('machines: a name, a line, sensible numbers', () => {
    const line = newLine('line-1');
    const ok = newMachine(line.key, 'Loom #1');
    expect(machineProblems([ok, { ...newMachine('gone', 'Loom #1') }, { ...newMachine(line.key, 'X'), voltage_v: '0' }], [line])).toEqual([
      {}, { name: 'Same name as another machine', line_key: 'Pick a line' }, { numbers: 'Targets and voltage must be numbers above 0' },
    ]);
  });
});

describe('look, WiFi, workers, reports', () => {
  it('look: a real colour; a small PNG, JPEG or WebP', () => {
    expect(lookProblems({ accent_color: '#2563EB', logo: null, features: {} })).toEqual({});
    expect(lookProblems({ accent_color: 'blue', logo: { type: 'image/gif', data: '', name: 'x.gif', size: 10 }, features: {} }))
      .toEqual({ accent_color: 'A colour like #2563eb', logo: 'A PNG, JPEG or WebP image' });
    expect(lookProblems({ accent_color: '', logo: { type: 'image/png', data: '', name: 'x.png', size: 300_000 }, features: {} }).logo).toBe('At most 200 KB');
  });

  it('WiFi: a name of 1–32 bytes, a password of 8–63 or none (open), each network once', () => {
    expect(wifiProblems([{ ...newWifi(), ssid: 'Office', pass: 'secret123' }, { ...newWifi(), ssid: 'Floor', pass: '' }, { ...newWifi(), ssid: 'Office', pass: 'short' }]))
      .toEqual([{}, {}, { ssid: 'Listed twice', pass: '8–63 plain characters, or empty for an open network' }]);
    expect(wifiProblems([newWifi()])[0].ssid).toBe('The network name, 1–32 characters');
  });

  it('workers: a name; an app login needs an email and 8+ characters', () => {
    expect(workerProblems([{ ...newWorker(), name: 'Ravi' }])).toEqual([{}]);
    expect(workerProblems([{ ...newWorker(), name: '', password: 'password1', phone: 'abc' }]))
      .toEqual([{ name: 'Enter a name', password: 'An app login needs an email too', phone: 'Not a phone number' }]);
    expect(workerProblems([{ ...newWorker(), name: 'A', email: 'a@b.in', password: 'short' }])[0].password).toBe('At least 8 characters');
  });

  it('workers: an app login is never an admin\'s sign-in (this form\'s or the company\'s); an email alone may be', () => {
    const d = minimal();
    d.workers = [{ ...newWorker(), name: 'Ravi', email: 'Owner@Shree.in', password: 'password2' }];
    expect(workerProblems(d.workers, adminLoginsOf(d))[0].email).toBe('Signs in as an admin already: use another email for the app login, or none');
    expect(setupStepsOk(d)[SETUP_STEPS.findIndex((s) => s.key === 'people')]).toBe(false);
    expect(workerProblems([{ ...d.workers[0], password: '' }], adminLoginsOf(d))).toEqual([{}]);

    // a plant of an existing company: its admins too
    const companies = [{ company_id: 'grp', name: 'Group', factories: [], admins: [{ username: 'boss', email: 'boss@grp.in' }] }];
    const plant = { ...minimal(), company: { mode: 'existing' as const, company_id: 'grp', name: 'Group' } };
    expect(adminLoginsOf(plant, companies)).toEqual(expect.arrayContaining(['boss', 'boss@grp.in', 'owner@shree.in']));
    expect(workerProblems([{ ...newWorker(), name: 'B', email: 'boss@grp.in', password: 'password2' }], adminLoginsOf(plant, companies))[0].email)
      .toMatch(/admin already/);
  });

  it('reports: emails, owners\' phones and amounts checked', () => {
    const r = emptySetupDraft('2026-11-03').reports;
    expect(reportsProblems({ ...r, emails: 'owner@shree.in, nope', owner_contacts: [{ ...newContact(), phone: '12' }], setup_fee: 'lots' })).toEqual({
      emails: 'Not an email: nope', contacts: 'Not a phone number: 12', money: 'Amounts must be numbers',
    });
    expect(emailList(' A@b.in, a@b.in\nc@d.in ;')).toEqual(['a@b.in', 'c@d.in']);
  });
});

describe('boards', () => {
  function withMachines() {
    const d = minimal();
    const line = newLine('line-1', 'Weaving A');
    d.lines = [line];
    d.machines = [newMachine(line.key, 'Loom #1'), newMachine(line.key, 'Loom #2')];
    return { d, line, loom1: d.machines[0].key, loom2: d.machines[1].key };
  }

  it('a board needs no line (the server picks it); a machine may have several sensors of a kind', () => {
    const { d, loom1, loom2 } = withMachines();
    const ok = { ...newBoard('revb-311d80'), channels: { I1: loom1, P1: loom1, I2: loom2 } };
    expect(boardProblems([ok, newBoard('rescue-a1b2c3', true)], d.machines)).toEqual([{}, {}]);
    expect(boardProblems([newBoard('revb-9f0e1d')], d.machines)).toEqual([{}]);   // nothing matched yet: fine too
    // Two motors on one machine, or two counting points: fine, on one board or across boards.
    expect(boardProblems([{ ...ok, channels: { I1: loom1, I3: loom1 } }], d.machines)).toEqual([{}]);
    const other = { ...newBoard('revb-304ad0'), channels: { P2: loom1 } };
    expect(boardProblems([ok, other], d.machines)).toEqual([{}, {}]);
    const removed = { ...ok, channels: { I4: 'removed-machine' } };
    expect(boardProblems([removed], d.machines)[0].channels).toBe('I4: its machine was removed; pick another');
    expect(setupStepsOk({ ...d, boards: [ok] }, [], draftProblems)[stepOfSection('boards')]).toBe(true);
    expect(setupStepsOk({ ...d, boards: [removed] }, [], draftProblems)[stepOfSection('boards')]).toBe(false);
  });

  it('to the API: machines by name, slots in order, no line (the server puts it on its machines\' line); a rescue box alone', () => {
    const { d, loom1, loom2 } = withMachines();
    d.boards = [
      { ...newBoard('revb-311d80'), channels: { I2: loom2, I1: loom1, P1: loom1 } },
      newBoard('revb-304ad0'),
      newBoard('rescue-a1b2c3', true),
    ];
    expect(buildSetupRequest(d, draftBody).boards).toEqual([
      {
        board_id: 'revb-311d80',
        channels: [{ slot: 'I1', machine: 'Loom #1' }, { slot: 'I2', machine: 'Loom #2' }, { slot: 'P1', machine: 'Loom #1' }],
      },
      { board_id: 'revb-304ad0' },
      { board_id: 'rescue-a1b2c3' },
    ]);
    expect(buildSetupRequest(minimal(), draftBody).boards).toBeUndefined();
  });
});

describe('buildSetupRequest: what goes to the API', () => {
  it('just the required parts (and the alert defaults) when nothing else was filled in', () => {
    const req = buildSetupRequest(minimal(), draftBody);
    expect(Object.keys(req).sort()).toEqual(['admins', 'alerts', 'company', 'factory', 'plants', 'shifts']);
    expect(req.plants).toEqual([{ factory_id: 'shree-mills', name: 'Shree Mills', location: 'Surat' }]);
    expect(req.factory).toEqual({ factory_id: 'shree-mills', name: 'Shree Mills', location: 'Surat' });
    expect(req.alerts).toEqual({ mobile_enabled: true, notify_owner_on_down: true, owner_contacts: [] });
  });

  it('everything filled in, cleaned, machines on their lines\' IDs', () => {
    const d = minimal();
    const line = newLine('line-1', ' Weaving  A ');
    d.look = { accent_color: '#0D9488', logo: { type: 'image/png', data: 'iVBOR', name: 'logo.png', size: 5 }, features: { energy: false } };
    d.subscription = { ...d.subscription, enabled: true, ends_on: '2027-11-02', plan: 'Standard', machines: '40' };
    d.lines = [line];
    d.machines = [{ ...newMachine(line.key, 'Loom #1'), target_units_per_hour: '12', type: ' rapier ' }];
    d.wifi = [{ ...newWifi(), ssid: ' Office ', pass: 'secret123' }];
    d.workers = [{ ...newWorker(), name: 'Ravi', phone: '+91 98765 43210', email: 'Ravi@Shree.in', password: 'password2' }];
    d.reports = { ...d.reports, emails: 'owner@shree.in', value_per_loom_hour: '350', monthly_email: false, owner_contacts: [{ ...newContact(), name: 'Mr Shah', phone: '+919876543210' }] };
    const req = buildSetupRequest(d, draftBody);
    expect(req.look).toEqual({ accent_color: '#0d9488', logo: { type: 'image/png', data: 'iVBOR' }, features: { energy: false } });
    expect(req.subscription).toMatchObject({ starts_on: '2026-11-03', ends_on: '2027-11-02', plan: 'Standard', machines: 40 });
    expect(req.lines).toEqual([{ line_id: 'line-1', name: 'Weaving A' }]);
    expect(req.machines).toEqual([{ line_id: 'line-1', name: 'Loom #1', type: 'rapier', target_units_per_hour: 12 }]);
    expect(req.wifi).toEqual([{ ssid: 'Office', pass: 'secret123' }]);
    expect(req.workers).toEqual([{ name: 'Ravi', role: 'Machine Operator', phone: '+91 98765 43210', email: 'ravi@shree.in', password: 'password2' }]);
    expect(req.reports).toEqual({ enabled: true, recipient_emails: ['owner@shree.in'] });
    expect(req.alerts?.owner_contacts).toEqual([{ name: 'Mr Shah', phone: '+919876543210' }]);
    expect(req.results).toEqual({ monthly_email: false, value_per_loom_hour: 350 });
  });
});

describe('a client with several plants (2026-12-20)', () => {
  const two = () => {
    const d = minimal();
    d.plants = [
      { ...newPlant('Kishangarh', 'inani-kishangarh'), location: 'Kishangarh' },
      { ...newPlant('Makrana', 'inani-makrana'), location: 'Makrana' },
    ];
    return d;
  };

  it('a plant\'s ID is suggested from the company and the plant; a plant named like the company keeps its own', () => {
    expect(suggestPlantId('Inani Marbles', 'Kishangarh')).toBe('inani-marbles-kishangarh');
    expect(suggestPlantId('Inani Marbles', 'Inani Marbles')).toBe('inani-marbles');
    expect(suggestPlantId('Inani Marbles', 'Inani Marbles Unit 2')).toBe('inani-marbles-unit-2');
    expect(suggestPlantId('', 'Makrana')).toBe('makrana');
    expect(suggestPlantId('Inani Marbles', '')).toBe('inani-marbles');
  });

  it('each plant needs a name and an ID of its own: none taken, no two the same', () => {
    expect(plantProblems(two().plants)).toEqual([{}, {}]);
    const same = two();
    same.plants[1].factory_id = 'Inani-Kishangarh';
    expect(plantProblems(same.plants)[1].factory_id).toBe('Same ID as another plant');
    expect(plantProblems(two().plants, ['inani-makrana'])[1].factory_id).toBe('A factory with this ID already exists');
    expect(plantProblems([newPlant()])[0]).toMatchObject({ name: 'Enter the plant name', factory_id: 'Enter a plant ID' });
    const d = two();
    d.plants[1].name = '';
    expect(setupStepsOk(d, [], draftProblems)[stepOfSection('plants')]).toBe(false);
    expect(setupStepsOk(two(), [], draftProblems)[stepOfSection('plants')]).toBe(true);
  });

  it('the request names every plant; each line, worker and board says its plant, and with one plant none does', () => {
    const d = two();
    const [kishangarh, makrana] = d.plants;
    const cutting = newLine('cutting', 'Cutting', kishangarh.key);
    const polishing = newLine('polishing', 'Polishing', makrana.key);
    d.lines = [cutting, polishing];
    d.machines = [newMachine(cutting.key, 'Cutter 1'), newMachine(polishing.key, 'Polisher 1')];
    d.workers = [{ ...newWorker(makrana.key), name: 'Ravi' }, { ...newWorker(), name: 'Sita' }];
    d.boards = [{ ...newBoard('revb-aaaaaa', false, makrana.key), channels: { I1: d.machines[1].key } }];
    const req = buildSetupRequest(d, draftBody);
    expect(req.plants).toEqual([
      { factory_id: 'inani-kishangarh', name: 'Kishangarh', location: 'Kishangarh' },
      { factory_id: 'inani-makrana', name: 'Makrana', location: 'Makrana' },
    ]);
    expect(req.factory).toMatchObject({ factory_id: 'inani-kishangarh' });   // the first, for a server from before
    expect(req.lines?.map((l) => [l.line_id, l.plant])).toEqual([['cutting', 'inani-kishangarh'], ['polishing', 'inani-makrana']]);
    expect(req.workers?.map((w) => [w.name, w.plant])).toEqual([['Ravi', 'inani-makrana'], ['Sita', 'inani-kishangarh']]);   // none picked: the first
    expect(req.boards?.[0]).toMatchObject({ board_id: 'revb-aaaaaa', plant: 'inani-makrana' });

    const one = minimal();
    one.lines = [newLine('line-1', 'Line 1')];
    one.workers = [{ ...newWorker(), name: 'Ravi' }];
    const single = buildSetupRequest(one, draftBody);
    expect(single.lines?.[0]).not.toHaveProperty('plant');
    expect(single.workers?.[0]).not.toHaveProperty('plant');
  });

  it('a board is at one plant: a machine of another plant is refused there', () => {
    const d = two();
    const [kishangarh, makrana] = d.plants;
    const cutting = newLine('cutting', 'Cutting', kishangarh.key);
    const polishing = newLine('polishing', 'Polishing', makrana.key);
    const machines = [newMachine(cutting.key, 'Cutter 1'), newMachine(polishing.key, 'Polisher 1')];
    const board = { ...newBoard('revb-aaaaaa', false, makrana.key), channels: { I1: machines[0].key } };
    expect(boardProblems([board], machines, [cutting, polishing], d.plants)[0].channels).toContain('another plant');
    expect(boardProblems([{ ...board, channels: { I1: machines[1].key } }], machines, [cutting, polishing], d.plants)[0]).toEqual({});
  });

  it('a draft kept by the form before the Plants step: its one factory is the first plant, the rest as kept', () => {
    const fresh = emptySetupDraft('2026-12-20');
    const old = { step: 3, idEdited: true, factory: { factory_id: 'shree-mills', name: 'Shree Mills', location: 'Surat', referred_by: 'Patel Looms' }, company: { mode: 'new', company_id: '', name: 'Shree Group' }, lines: [newLine('line-1', 'Line 1')] };
    const revived = reviveSetupDraft(old, fresh);
    expect(revived.plants).toHaveLength(1);
    expect(revived.plants[0]).toMatchObject({ factory_id: 'shree-mills', name: 'Shree Mills', location: 'Surat', idEdited: true });
    expect(revived.referred_by).toBe('Patel Looms');
    expect(revived.step).toBe(3);
    expect(revived.lines).toHaveLength(1);
    expect(revived.company.name).toBe('Shree Group');
    // today's drafts come back as they are; nothing kept: a fresh one
    const now = { ...fresh, plants: [newPlant('Makrana', 'inani-makrana')], referred_by: '' };
    expect(reviveSetupDraft(now, fresh).plants[0]).toMatchObject({ name: 'Makrana', factory_id: 'inani-makrana' });
    expect(reviveSetupDraft(null, fresh)).toBe(fresh);
  });
});
