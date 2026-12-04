import { describe, expect, it } from 'vitest';

import {
  DEMO_INVITE_LIMITS, EMPTY_FORM, STATE_WORDS, canSendAgain, formFor, formProblem, inviteCounts, type DemoInvite,
} from '@/lib/demo-invites';
import { INTERNAL_NAV, visibleInternalNav } from '@/lib/internal-nav';

/** The staff console's Demo invites page (lib/demo-invites.ts): its form's checks, its numbers, its list's actions. */
const invite = (over: Partial<DemoInvite> = {}): DemoInvite => ({
  user_id: 'u1', name: 'Ramesh Kumar', company: 'Shree Textiles', phone: '+91 98290 12345', email: 'ramesh@x.in',
  invited_at: '2026-12-04T09:00:00.000Z', invited_by: 'asha', last_sent_at: '2026-12-04T09:00:00.000Z', last_sent_by: 'asha',
  sent_count: 1, email_sent: true, email_error: null, last_login_at: null, state: 'waiting', ...over,
});

describe('the form', () => {
  it('needs a name and a real email; a phone, when given, must look like one', () => {
    expect(formProblem(EMPTY_FORM)).toBe('Their name is needed: the email greets them by it.');
    expect(formProblem({ ...EMPTY_FORM, name: 'Ramesh' })).toBe('Their email is needed: they sign in with it.');
    expect(formProblem({ ...EMPTY_FORM, name: 'Ramesh', email: 'ramesh@' })).toBe('"ramesh@" is not a valid email.');
    expect(formProblem({ ...EMPTY_FORM, name: 'Ramesh', email: ' ramesh@x.in ' })).toBeNull();
    expect(formProblem({ ...EMPTY_FORM, name: 'R', email: 'r@x.in', phone: 'call me' })).toBe('"call me" is not a phone number.');
    expect(formProblem({ ...EMPTY_FORM, name: 'R', email: 'r@x.in', phone: '+91 (98290) 12-345' })).toBeNull();
  });

  it('nothing longer than the API takes', () => {
    expect(formProblem({ ...EMPTY_FORM, name: 'R', email: 'r@x.in', note: 'x'.repeat(DEMO_INVITE_LIMITS.note + 1) }))
      .toBe(`Note is too long: at most ${DEMO_INVITE_LIMITS.note} characters.`);
    expect(formProblem({ ...EMPTY_FORM, name: 'x'.repeat(DEMO_INVITE_LIMITS.name + 1), email: 'r@x.in' }))
      .toBe(`Name is too long: at most ${DEMO_INVITE_LIMITS.name} characters.`);
  });

  it('sending again starts from who they are as last sent, with a fresh note', () => {
    expect(formFor(invite())).toEqual({ name: 'Ramesh Kumar', email: 'ramesh@x.in', company: 'Shree Textiles', phone: '+91 98290 12345', note: '' });
    expect(formFor(invite({ company: null, phone: null }))).toMatchObject({ company: '', phone: '' });
  });
});

describe('the list', () => {
  it('counts the invited, the signed in, the not yet', () => {
    expect(inviteCounts([
      invite({ state: 'signed_in' }), invite({ state: 'waiting' }), invite({ state: 'waiting' }), invite({ state: 'removed' }),
    ])).toEqual({ invited: 4, signedIn: 1, waiting: 2 });
    expect(inviteCounts([])).toEqual({ invited: 0, signedIn: 0, waiting: 0 });
  });

  it('sends again only where the account is still there', () => {
    expect(canSendAgain(invite())).toBe(true);
    expect(canSendAgain(invite({ state: 'disabled' }))).toBe(true);   // sending again makes it active
    expect(canSendAgain(invite({ state: 'removed' }))).toBe(false);
    expect(canSendAgain(invite({ email: null }))).toBe(false);
  });

  it('words for every state', () => {
    expect(Object.keys(STATE_WORDS).sort()).toEqual(['disabled', 'removed', 'signed_in', 'waiting']);
    expect(STATE_WORDS.signed_in.tone).toBe('good');
  });
});

describe('the staff console\'s menu', () => {
  it('has Demo invites for every staff member (viewers see the list; sending is for those who may write)', () => {
    expect(INTERNAL_NAV.find((i) => i.href === '/internal/demo-invites')).toEqual({ href: '/internal/demo-invites', label: 'Demo invites' });
    for (const role of ['super_admin', 'internal_admin', 'internal_viewer']) {
      expect(visibleInternalNav({ role } as never).map((i) => i.href), role).toContain('/internal/demo-invites');
    }
  });
});
