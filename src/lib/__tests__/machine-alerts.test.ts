/**
 * A machine's WhatsApp alerts as its page holds them (lib/machine-alerts.ts): the owner, 2026-12-30, "for all the machine
 * there is no requirement of enabling whatsapp alerts", "all machine as well as all workers".
 */
import { describe, expect, it } from 'vitest';

import { alertsChanged, alertsFormOf, nobodyChosen, toldCount, withWorker, workerGroups, type AlertWorker, type MachineAlerts } from '@/lib/machine-alerts';

const worker = (id: string, more: Partial<AlertWorker> = {}): AlertWorker => ({
  worker_id: id, name: id, department: null, shift: null, works_here: false, number_ok: true, chosen: false, ...more,
});
const alerts = (more: Partial<MachineAlerts> = {}): MachineAlerts => ({
  machine_id: 'cutter-1', machine: 'Cutter 1', available: true, on: true,
  workers: [worker('ravi', { works_here: true, chosen: true }), worker('sita', { chosen: true }), worker('amit')], ...more,
});

describe('the sheet\'s form', () => {
  it('starts as it is set: on or off, and those ticked', () => {
    expect(alertsFormOf(alerts())).toEqual({ on: true, workers: ['ravi', 'sita'] });
    expect(alertsFormOf(alerts({ on: false }))).toEqual({ on: false, workers: ['ravi', 'sita'] });
  });

  it('a tick changes that worker alone; ticked twice is ticked once', () => {
    const form = alertsFormOf(alerts());
    expect(withWorker(form, 'amit', true).workers).toEqual(['ravi', 'sita', 'amit']);
    expect(withWorker(form, 'ravi', true).workers.sort()).toEqual(['ravi', 'sita']);
    expect(withWorker(form, 'ravi', false)).toEqual({ on: true, workers: ['sita'] });
    expect(form.workers).toEqual(['ravi', 'sita']);
  });

  it('there is something to save only when something is different, whatever the order', () => {
    const set = alerts();
    expect(alertsChanged({ on: true, workers: ['sita', 'ravi'] }, set)).toBe(false);
    expect(alertsChanged({ on: false, workers: ['sita', 'ravi'] }, set)).toBe(true);
    expect(alertsChanged({ on: true, workers: ['sita'] }, set)).toBe(true);
    expect(alertsChanged({ on: true, workers: ['sita', 'amit'] }, set)).toBe(true);
  });

  it('on with nobody ticked cannot be saved; off with nobody can', () => {
    expect(nobodyChosen({ on: true, workers: [] })).toBe(true);
    expect(nobodyChosen({ on: true, workers: ['ravi'] })).toBe(false);
    expect(nobodyChosen({ on: false, workers: [] })).toBe(false);
  });
});

describe('what the page says', () => {
  it('how many are told: those ticked, and nobody while it is off', () => {
    expect(toldCount(alerts())).toBe(2);
    expect(toldCount(alerts({ on: false }))).toBe(0);
  });

  it('those who work on the machine first; headings only when there are both', () => {
    const both = workerGroups(alerts().workers);
    expect([both.here.map((w) => w.name), both.others.map((w) => w.name), both.named]).toEqual([['ravi'], ['sita', 'amit'], true]);
    expect(workerGroups([worker('amit')]).named).toBe(false);
    expect(workerGroups([worker('ravi', { works_here: true })]).named).toBe(false);
  });
});
