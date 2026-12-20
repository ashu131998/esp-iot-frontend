'use client';

import { useState } from 'react';

import { AppLink } from '@/components/ui/app-link';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { signInDetailsText, signInLinks, type SetupRequest, type SetupResponse } from '@/lib/onboarding';

export type OnboardResult = SetupResponse & { request: SetupRequest };

/** After "Create": the welcome emails, what was set up, and what is left to do. */
export function OnboardDone({ result, onAnother }: { result: OnboardResult; onAnother: () => void }) {
  const [copied, setCopied] = useState<string | null>(null);
  const { factory, emails, dashboard_url: dashboardUrl, request, workers } = result;
  // every plant made in this go (a client with several, 2026-12-20); an older server names the one factory only
  const plants = result.plants ?? [];
  const boards = result.boards ?? [];
  // where the welcome email says to sign in: the copied details say the same
  const links = signInLinks(result, factory.factory_id);
  const failed = emails.filter((e) => !e.sent);
  const loginTrouble = workers.filter((w) => w.app_login.startsWith('failed') || w.app_login === 'not available on this server');
  const claimed = boards.filter((b) => b.claim === 'claimed').length;

  const copy = async (email: string) => {
    const a = request.admins.find((x) => x.email === email);
    if (!a) return;
    try {
      await navigator.clipboard.writeText(signInDetailsText(factory.name || factory.factory_id, a, links));
      setCopied(email);
    } catch {
      setCopied(null);
    }
  };

  const made = [
    result.lines > 0 && `${result.lines} line${result.lines === 1 ? '' : 's'}`,
    result.machines > 0 && `${result.machines} machine${result.machines === 1 ? '' : 's'}`,
    result.wifi > 0 && `${result.wifi} WiFi network${result.wifi === 1 ? '' : 's'}`,
    workers.length > 0 && `${workers.length} worker${workers.length === 1 ? '' : 's'}`,
    claimed > 0 && `${claimed} board${claimed === 1 ? '' : 's'} claimed`,
  ].filter(Boolean);

  return (
    <div className="mx-auto max-w-3xl">
      <Card className="p-6">
        <CardHeader
          title={plants.length > 1 ? `${result.company?.name ?? factory.name}: ${plants.length} plants are set up` : `${factory.name} is set up`}
          description={emails.length === 0
            ? `No new admin: the admins of ${result.company?.name ?? 'its company'} sign in here too.${made.length > 0 ? ` Also created: ${made.join(', ')}.` : ''}`
            : failed.length === 0
              ? `Welcome email sent to ${emails.length === 1 ? 'the admin' : `all ${emails.length} admins`}.${made.length > 0 ? ` Also created: ${made.join(', ')}.` : ''}`
              : `${failed.length} of ${emails.length} welcome emails did not go: copy those sign-in details and send them yourself.`}
        />
        {result.company && <p className="-mt-2 mb-4 text-sm text-muted">Company: <span className="font-medium text-foreground">{result.company.name}</span></p>}
        {plants.length > 1 && (
          <ul className="mb-4 divide-y rounded-lg border text-sm" data-plants>
            {plants.map((p) => (
              <li key={p.factory_id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2">
                <span><span className="font-medium">{p.name}</span> <span className="font-mono text-xs text-muted">{p.factory_id}</span></span>
                <AppLink href={`/internal/factories/${encodeURIComponent(p.factory_id)}`} className="text-xs text-primary hover:underline">Open in the console</AppLink>
              </li>
            ))}
          </ul>
        )}
        <ul className="divide-y rounded-lg border text-sm">
          {emails.map((e) => (
            <li key={e.email} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
              <div className="min-w-0">
                <div className="font-medium">{e.email}</div>
                {e.username.toLowerCase() !== e.email.toLowerCase() && <div className="text-xs text-muted">username {e.username}</div>}
                {!e.sent && <div className="text-xs text-red-600">Not sent: {e.error}</div>}
              </div>
              {e.sent
                ? <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">Email sent</span>
                : (
                  <Button type="button" size="sm" variant="secondary" onClick={() => copy(e.email)}>
                    {copied === e.email ? 'Copied' : 'Copy sign-in details'}
                  </Button>
                )}
            </li>
          ))}
        </ul>

        {loginTrouble.length > 0 && (
          <div className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
            <div className="font-medium">Alert app logins not made</div>
            <ul className="mt-1 list-disc pl-5">
              {loginTrouble.map((w) => <li key={w.worker_id}>{w.name}: {w.app_login}</li>)}
            </ul>
            <div className="mt-1 text-xs">The workers themselves were added; their app logins can be made later on the Scheduling page.</div>
          </div>
        )}
        {boards.length > 0 && (
          <>
            <h4 className="mt-6 text-sm font-semibold">Boards</h4>
            <ul className="mt-2 divide-y rounded-lg border text-sm">
              {boards.map((b) => (
                <li key={b.board_id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2">
                  <div className="min-w-0">
                    <span className="font-mono">{b.board_id}</span>
                    <span className="text-xs text-muted">
                      {b.rescue ? ' · rescue box' : ` · ${b.channels} sensor${b.channels === 1 ? '' : 's'} matched`}
                    </span>
                    {b.claim !== 'claimed' && <div className="text-xs text-red-600">Not claimed: {b.claim.replace(/^failed: /, '')}</div>}
                  </div>
                  {b.claim === 'claimed'
                    ? <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">Claimed</span>
                    : <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-700">Claim it again</span>}
                </li>
              ))}
            </ul>
            {claimed < boards.length && (
              <p className="mt-1 text-xs text-muted">
                Claim those on the Boards page, to this factory: their sensors are already matched to machines.
              </p>
            )}
          </>
        )}
        <p className="mt-2 text-xs text-muted">The form and its passwords are cleared from this device.</p>

        <h4 className="mt-6 text-sm font-semibold">Next steps</h4>
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          <AppLink href="/internal/boards" className="rounded-lg border p-3 text-sm hover:bg-slate-50">
            <div className="font-medium">{claimed > 0 ? 'Its boards' : 'Claim its boards'}</div>
            <div className="text-xs text-muted">{claimed > 0 ? 'See them report in, or claim more' : 'Then match their sensors to machines'}</div>
          </AppLink>
          <AppLink href={`/internal/factories/${encodeURIComponent(factory.factory_id)}`} className="rounded-lg border p-3 text-sm hover:bg-slate-50">
            <div className="font-medium">Factory setup</div>
            <div className="text-xs text-muted">Lines, machines, WiFi, subscription</div>
          </AppLink>
          <a href={dashboardUrl} target="_blank" rel="noreferrer" className="rounded-lg border p-3 text-sm hover:bg-slate-50">
            <div className="font-medium">Open their dashboard ↗</div>
            <div className="truncate font-mono text-xs text-muted">{dashboardUrl.replace(/^https?:\/\//, '')}</div>
          </a>
        </div>

        <div className="mt-6 border-t pt-4">
          <Button type="button" variant="secondary" onClick={onAnother}>Set up another client or plant</Button>
        </div>
      </Card>
    </div>
  );
}
