'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Send, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Field, Input, Textarea } from '@/components/ui/input';
import { Sheet } from '@/components/ui/sheet';
import { NumberTile, NumberTiles, TONE_DOT } from '@/components/ui/simple';
import { PHONE_HIDDEN, TBody, TD, TH, THead, TR, Table } from '@/components/ui/table';
import { TableSkeleton } from '@/components/ui/page-skeletons';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import {
  DEMO_INVITE_LIMITS, EMPTY_FORM, STATE_WORDS, canSendAgain, formFor, formProblem, inviteCounts,
  type DemoInvite, type DemoInviteForm, type DemoInviteSendResult,
} from '@/lib/demo-invites';
import { formatDateTime } from '@/lib/format';
import { isInternalAdmin } from '@/lib/internal-auth';
import { cn } from '@/lib/utils';

const LIST_KEY = ['admin-demo-invites'];

/** The form as it settles: the preview follows it once typing stops for a moment. */
function useSettled<T>(value: T, ms = 400): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}

const trimmed = (form: DemoInviteForm): DemoInviteForm => ({
  name: form.name.trim(), email: form.email.trim(), company: form.company.trim(), phone: form.phone.trim(), note: form.note.trim(),
});

/**
 * The staff console's Demo invites: who was invited into the demo factory and whether they have signed in, and a
 * New invite form (a sheet) with the email as it will go beside it. Only staff who may write send.
 */
export function DemoInvitesPanel() {
  const { user } = useAuth();
  const canSend = isInternalAdmin(user);
  const queryClient = useQueryClient();
  const list = useQuery({ queryKey: LIST_KEY, queryFn: ({ signal }) => api.adminDemoInvites({ signal }) });
  const [sheet, setSheet] = useState<{ form: DemoInviteForm; resend: boolean } | null>(null);
  const [notice, setNotice] = useState<{ good: boolean; text: string } | null>(null);

  const invites = list.data?.invites ?? [];
  const factory = list.data?.factory ?? null;
  const demoName = factory ? `${factory.name || factory.factory_id} (${factory.factory_id})` : (list.data?.factory_id ?? 'factory-01');
  const counts = inviteCounts(invites);

  const sent = (result: DemoInviteSendResult) => {
    setSheet(null);
    queryClient.invalidateQueries({ queryKey: LIST_KEY });
    setNotice(result.email.sent
      ? { good: true, text: `${result.resent ? 'Sent again' : 'Invite sent'} to ${result.email.email}: their email and a new password, the app's address and the Android download.` }
      : { good: false, text: `The account for ${result.email.email} is made, but the email did not go (${result.email.error ?? 'not sent'}). Send it again from the list.` });
  };

  if (list.isPending) return <TableSkeleton rows={5} cols={5} />;
  if (list.error) return <p className="text-sm text-red-600">Could not load the demo invites: {list.error.message}</p>;

  return (
    <div className="space-y-6">
      {!factory && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          The demo factory {list.data?.factory_id} does not exist: onboard it first (or set DEMO_FACTORY_ID on the API).
        </p>
      )}
      {notice && (
        <div
          role="status"
          className={cn(
            'flex items-start gap-3 rounded-lg border px-4 py-3 text-sm',
            notice.good ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-red-200 bg-red-50 text-red-900',
          )}
        >
          {notice.good ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <XCircle className="mt-0.5 h-4 w-4 shrink-0" />}
          <p className="min-w-0 flex-1">{notice.text}</p>
          <button type="button" className="text-xs underline" onClick={() => setNotice(null)}>Dismiss</button>
        </div>
      )}

      <NumberTiles>
        <NumberTile label="Invited" value={String(counts.invited)} />
        <NumberTile label="Signed in" value={String(counts.signedIn)} tone="good" />
        <NumberTile label="Not signed in yet" value={String(counts.waiting)} tone="warn" />
      </NumberTiles>

      <Card>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="font-semibold text-foreground">Invites to {demoName}</p>
            <p className="text-sm text-muted">Each one is an admin of the demo factory, signing in at the app with their email.</p>
          </div>
          {canSend && factory && (
            <Button onClick={() => setSheet({ form: EMPTY_FORM, resend: false })}>
              <Send className="mr-2 h-4 w-4" />
              New invite
            </Button>
          )}
        </div>

        {invites.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted">No one invited yet.</p>
        ) : (
          <>
            <div className="hidden sm:block">
              <Table>
                <THead>
                  <tr>
                    <TH>Who</TH>
                    <TH>Email</TH>
                    <TH className={PHONE_HIDDEN}>Invited</TH>
                    <TH className={PHONE_HIDDEN}>Last email</TH>
                    <TH>Signed in</TH>
                    {canSend && <TH><span className="sr-only">Actions</span></TH>}
                  </tr>
                </THead>
                <TBody>
                  {invites.map((i) => (
                    <TR key={i.user_id}>
                      <TD>
                        <p className="font-medium text-foreground">{i.name}</p>
                        {i.company && <p className="text-xs text-muted">{i.company}</p>}
                      </TD>
                      <TD>
                        <p className="break-all">{i.email ?? '—'}</p>
                        {i.phone && <p className="text-xs text-muted">{i.phone}</p>}
                      </TD>
                      <TD className={PHONE_HIDDEN}>
                        <p>{formatDateTime(i.invited_at)}</p>
                        {i.invited_by && <p className="text-xs text-muted">by {i.invited_by}</p>}
                      </TD>
                      <TD className={PHONE_HIDDEN}><LastEmail invite={i} /></TD>
                      <TD><SignedIn invite={i} /></TD>
                      {canSend && (
                        <TD className="text-right">
                          {canSendAgain(i) && (
                            <Button
                              size="sm"
                              variant="secondary"
                              className="whitespace-nowrap"
                              onClick={() => setSheet({ form: formFor(i), resend: true })}
                            >
                              Send again
                            </Button>
                          )}
                        </TD>
                      )}
                    </TR>
                  ))}
                </TBody>
              </Table>
            </div>
            {/* phones: one row each, its own Send again beside it */}
            <div className="-mx-4 divide-y divide-gray-100 border-t border-gray-100 sm:hidden">
              {invites.map((i) => (
                <div key={i.user_id} className="flex items-center gap-3 px-4 py-3">
                  <span className={cn('h-2.5 w-2.5 shrink-0 rounded-full', TONE_DOT[STATE_WORDS[i.state].tone])} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-foreground">
                      {i.name}
                      {i.company && <span className="ml-2 text-sm font-normal text-muted">{i.company}</span>}
                    </p>
                    <p className="truncate text-sm text-muted">{i.email ?? '—'}</p>
                    <p className={cn('text-xs', i.email_sent ? 'text-muted' : 'text-red-700')}>
                      {i.state === 'signed_in' && i.last_login_at ? `Signed in ${formatDateTime(i.last_login_at)}` : STATE_WORDS[i.state].label}
                      {' · '}
                      {i.email_sent ? (i.sent_count > 1 ? `${i.sent_count} emails` : 'one email') : 'last email not sent'}
                    </p>
                  </div>
                  {canSend && canSendAgain(i) && (
                    <Button
                      size="sm"
                      variant="secondary"
                      className="shrink-0 whitespace-nowrap"
                      aria-label={`Send ${i.name} (${i.email}) the invite again`}
                      onClick={() => setSheet({ form: formFor(i), resend: true })}
                    >
                      Send again
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
      </Card>

      {sheet && (
        <InviteSheet
          initial={sheet.form}
          resend={sheet.resend}
          demoName={demoName}
          onClose={() => setSheet(null)}
          onSent={sent}
        />
      )}
    </div>
  );
}

function LastEmail({ invite }: { invite: DemoInvite }) {
  return (
    <div>
      <p className={cn('flex items-center gap-1.5', invite.email_sent ? 'text-foreground' : 'text-red-700')}>
        {invite.email_sent ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> : <XCircle className="h-3.5 w-3.5" />}
        {invite.email_sent ? 'Sent' : 'Not sent'} {formatDateTime(invite.last_sent_at)}
      </p>
      <p className="text-xs text-muted">
        {invite.sent_count > 1 ? `${invite.sent_count} emails` : 'one email'}
        {invite.email_error ? ` · ${invite.email_error}` : ''}
      </p>
    </div>
  );
}

function SignedIn({ invite }: { invite: DemoInvite }) {
  const words = STATE_WORDS[invite.state];
  return (
    <p className="flex items-center gap-2">
      <span className={cn('h-2.5 w-2.5 shrink-0 rounded-full', TONE_DOT[words.tone])} />
      <span>
        {invite.state === 'signed_in' && invite.last_login_at ? `Last ${formatDateTime(invite.last_login_at)}` : words.label}
      </span>
    </p>
  );
}

/** The form for a new invite, or for sending one again, with the email as it will go. */
function InviteSheet({
  initial, resend, demoName, onClose, onSent,
}: {
  initial: DemoInviteForm;
  resend: boolean;
  demoName: string;
  onClose: () => void;
  onSent: (result: DemoInviteSendResult) => void;
}) {
  const [form, setForm] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [invitedBefore, setInvitedBefore] = useState<DemoInvite | null>(null);
  const settled = useSettled(form);
  const preview = useQuery({
    queryKey: ['admin-demo-invite-preview', settled],
    queryFn: ({ signal }) => api.adminPreviewDemoInvite(trimmed(settled), { signal }),
    placeholderData: keepPreviousData,
  });
  const send = useMutation({
    mutationFn: (again: boolean) => api.adminSendDemoInvite({ ...trimmed(form), resend: again }),
    onSuccess: onSent,
    onError: (err) => {
      const { status, body } = err as { status?: number; body?: { reason?: string; invite?: DemoInvite } | null };
      if (status === 409 && body?.reason === 'invited' && body.invite) {
        setInvitedBefore(body.invite);
        setError(null);
        return;
      }
      setError(err instanceof Error ? err.message : 'Could not send the invite');
    },
  });

  const problem = formProblem(form);
  const set = (key: keyof DemoInviteForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
    setInvitedBefore(null);
    setError(null);
  };
  const firstName = form.name.trim().split(/\s+/)[0] || 'them';

  return (
    <Sheet title={resend ? `Send ${firstName} the invite again` : 'New demo invite'} onClose={onClose} size="lg">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!problem && !send.isPending) send.mutate(resend);
          }}
        >
          <p className="text-sm text-muted">
            They become an admin of {demoName} and get an email with their password, the app&apos;s address, the Android
            download and what FloorBeat does.
          </p>
          <Field label="Name">
            <Input value={form.name} onChange={set('name')} maxLength={DEMO_INVITE_LIMITS.name} placeholder="Ramesh Kumar" autoFocus={!resend} />
          </Field>
          <Field label="Email">
            <Input
              type="email"
              value={form.email}
              onChange={set('email')}
              maxLength={DEMO_INVITE_LIMITS.email}
              placeholder="owner@their-factory.com"
              readOnly={resend}
              className={resend ? 'bg-slate-50 text-muted' : undefined}
            />
          </Field>
          <Field label="Company (optional)">
            <Input value={form.company} onChange={set('company')} maxLength={DEMO_INVITE_LIMITS.company} placeholder="Shree Textiles" />
          </Field>
          <Field label="Phone (optional, for us)">
            <Input type="tel" value={form.phone} onChange={set('phone')} maxLength={DEMO_INVITE_LIMITS.phone} placeholder="+91 98290 12345" />
          </Field>
          <Field label="A note from you (optional)">
            <Textarea
              value={form.note}
              onChange={set('note')}
              maxLength={DEMO_INVITE_LIMITS.note}
              rows={4}
              placeholder="Good to meet you at the expo. Here is the demo I showed you."
            />
            <p className="text-right text-xs text-muted">{form.note.length}/{DEMO_INVITE_LIMITS.note}</p>
          </Field>

          {resend && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
              A new password goes in the email: the old one stops working, and their devices are signed out.
            </p>
          )}
          {invitedBefore && (
            <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-3 text-sm text-amber-900">
              <p>
                {invitedBefore.email} was invited on {formatDateTime(invitedBefore.invited_at)}
                {invitedBefore.invited_by ? ` by ${invitedBefore.invited_by}` : ''}. Send it again with a new password?
              </p>
              <Button type="button" size="sm" disabled={send.isPending} onClick={() => send.mutate(true)}>
                {send.isPending ? 'Sending…' : 'Send again'}
              </Button>
            </div>
          )}
          {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
          {problem && (form.name || form.email) && <p className="text-sm text-muted">{problem}</p>}

          <div className="flex gap-2">
            <Button type="submit" disabled={Boolean(problem) || send.isPending || Boolean(invitedBefore)}>
              <Send className="mr-2 h-4 w-4" />
              {send.isPending ? 'Sending…' : resend ? 'Send again' : 'Send invite'}
            </Button>
            <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          </div>
        </form>

        <section aria-label="The email as it will go" className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">Preview</p>
          <p className="mt-1 truncate text-sm font-medium text-foreground">{preview.data?.subject ?? '…'}</p>
          {preview.error ? (
            <p className="mt-3 text-sm text-red-600">Could not show the preview: {preview.error.message}</p>
          ) : (
            <iframe
              title="Demo invite email preview"
              sandbox=""
              srcDoc={preview.data?.html ?? ''}
              className={cn('mt-3 h-[60dvh] w-full rounded-lg border bg-white lg:h-[70dvh]', preview.isFetching && 'opacity-70')}
            />
          )}
          <p className="mt-2 text-xs text-muted">The password shows once it is made, when the invite is sent.</p>
        </section>
      </div>
    </Sheet>
  );
}
