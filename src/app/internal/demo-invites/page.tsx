import { DemoInvitesPanel } from '@/components/internal/demo-invites-panel';
import { PageHeader } from '@/components/layout/page-header';

export const dynamic = 'force-dynamic';

/** Invite a prospect into the demo factory as its admin, with an email that sells the service (the owner, 2026-12-04). */
export default function InternalDemoInvitesPage() {
  return (
    <>
      <PageHeader
        title="Demo invites"
        description="Invite a factory's owner into the demo factory as its admin: an email with their sign-in, the app, the Android download and what FloorBeat does"
      />
      <div className="space-y-6 p-4 sm:p-6 lg:p-8">
        <DemoInvitesPanel />
      </div>
    </>
  );
}
