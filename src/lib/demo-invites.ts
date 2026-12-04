/**
 * Demo invites (the staff console's /internal/demo-invites; query-api admin/demo-invite-routes.js): our staff invite
 * a prospect, a factory's owner or manager, into the demo factory (factory-01, Demo Textile Mill) as one of its
 * admins, with an email that sells the service (the app's address, the Android download, what FloorBeat does).
 * The types the API answers with, and the page's pure rules.
 */

/** Where an invited account stands now. */
export type DemoInviteState = 'signed_in' | 'waiting' | 'disabled' | 'removed';

export interface DemoInvite {
  user_id: string;
  name: string;
  company: string | null;
  phone: string | null;
  email: string | null;
  invited_at: string;
  invited_by: string | null;
  last_sent_at: string;
  last_sent_by: string | null;
  sent_count: number;
  /** Whether the last email went (Resend took it). */
  email_sent: boolean;
  email_error: string | null;
  last_login_at: string | null;
  state: DemoInviteState;
}

export interface DemoInvitesResponse {
  factory_id: string;
  /** null: the demo factory does not exist (onboard it, or set DEMO_FACTORY_ID on the API). */
  factory: { factory_id: string; name: string | null } | null;
  invites: DemoInvite[];
}

export interface DemoInviteForm {
  name: string;
  email: string;
  company: string;
  phone: string;
  note: string;
}

export interface DemoInviteSendResult {
  invite: DemoInvite | null;
  email: { email: string; sent: boolean; error?: string };
  resent: boolean;
}

export interface DemoInvitePreview {
  subject: string;
  html: string;
  text: string;
}

/** The longest each field may be (the API's DEMO_INVITE_LIMITS). */
export const DEMO_INVITE_LIMITS = { name: 80, email: 128, company: 120, phone: 32, note: 600 } as const;

export const EMPTY_FORM: DemoInviteForm = { name: '', email: '', company: '', phone: '', note: '' };

/** The form for sending someone their invite again: who they are as last sent, a fresh note. */
export function formFor(invite: DemoInvite): DemoInviteForm {
  return { name: invite.name ?? '', email: invite.email ?? '', company: invite.company ?? '', phone: invite.phone ?? '', note: '' };
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** What must be fixed before sending (the API checks the same, and more): the first problem, or null. */
export function formProblem(form: DemoInviteForm): string | null {
  if (!form.name.trim()) return 'Their name is needed: the email greets them by it.';
  if (!form.email.trim()) return 'Their email is needed: they sign in with it.';
  if (!EMAIL_RE.test(form.email.trim())) return `"${form.email.trim()}" is not a valid email.`;
  if (form.phone.trim() && !/^\+?[\d\s()-]{6,32}$/.test(form.phone.trim())) return `"${form.phone.trim()}" is not a phone number.`;
  for (const [field, max] of Object.entries(DEMO_INVITE_LIMITS) as Array<[keyof DemoInviteForm, number]>) {
    if (form[field].trim().length > max) return `${field[0].toUpperCase()}${field.slice(1)} is too long: at most ${max} characters.`;
  }
  return null;
}

/** Words and a tone for where an invite stands. */
export const STATE_WORDS: Record<DemoInviteState, { label: string; tone: 'good' | 'warn' | 'bad' | 'idle' }> = {
  signed_in: { label: 'Signed in', tone: 'good' },
  waiting: { label: 'Not signed in yet', tone: 'warn' },
  disabled: { label: 'Account disabled', tone: 'idle' },
  removed: { label: 'Account deleted', tone: 'idle' },
};

/** The page's three numbers: invited, signed in, not yet. */
export function inviteCounts(invites: DemoInvite[]): { invited: number; signedIn: number; waiting: number } {
  return {
    invited: invites.length,
    signedIn: invites.filter((i) => i.state === 'signed_in').length,
    waiting: invites.filter((i) => i.state === 'waiting').length,
  };
}

/** Whether an invite may be sent again from the list: its account is still there. */
export function canSendAgain(invite: DemoInvite): boolean {
  return invite.state !== 'removed' && Boolean(invite.email);
}
