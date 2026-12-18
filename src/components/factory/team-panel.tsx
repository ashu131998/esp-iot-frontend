'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { ExportCsvButton } from '@/components/ui/export-csv-button';
import { LoadMore, ScrollTable } from '@/components/ui/load-more';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { useAuth } from '@/lib/auth-context';
import { api } from '@/lib/api';
import { useT } from '@/lib/i18n/context';
import { AddPersonButton, ManagePersonSheet } from '@/components/factory/team-accounts';
import { WorkerRoster } from '@/components/factory/worker-roster';
import { fetchAllPages } from '@/lib/fetch-all-pages';
import { useInfiniteList, type ListPage } from '@/lib/use-infinite-list';
import type { AuthUser } from '@/lib/auth-types';
import type { Worker } from '@/lib/types';
import { showMobile } from '@/lib/indian-mobile';

export function TeamPanel({
  factoryId,
  workers,
  pendingUsers,
  pendingTotal,
  firstUsers,
}: {
  factoryId: string;
  workers: Worker[];
  pendingUsers: AuthUser[];
  pendingTotal: number;
  /** The first users, rendered on the server; more load as the list scrolls (useInfiniteList). */
  firstUsers: ListPage<AuthUser>;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { canWriteFactory, user: me } = useAuth();
  const { t } = useT();
  const [managing, setManaging] = useState<AuthUser | null>(null);
  const { items: users, total, hasMore, more, loading } = useInfiniteList<AuthUser>({
    queryKey: ['factory-users-list', factoryId],
    first: firstUsers,
    fetchPage: ({ limit, offset, signal }) =>
      api.factoryUsers(factoryId, { limit, offset }, { signal }).then((r) => ({ items: r.users ?? [], total: r.total ?? 0 })),
  });

  const approve = useMutation({
    mutationFn: (userId: string) => api.approveUser(factoryId, userId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['factory-users-list', factoryId] });
      router.refresh();
    },
  });

  async function fetchPendingRows() {
    const allPending = await fetchAllPages(({ limit: pageLimit, offset }) =>
      api.factoryUsers(factoryId, { limit: pageLimit, offset, status: 'pending' }).then((r) => ({
        items: r.users,
        total: r.total,
      })),
    );
    return allPending.map((u) => [u.username, u.email, u.status]);
  }

  async function fetchAllUserRows() {
    const allUsers = await fetchAllPages(({ limit: pageLimit, offset }) =>
      api.factoryUsers(factoryId, { limit: pageLimit, offset }).then((r) => ({
        items: r.users,
        total: r.total,
      })),
    );
    return allUsers.map((u) => [u.username, u.phone ? showMobile(u.phone) : '', u.role, u.status]);
  }

  return (
    <div className="space-y-6 p-4 sm:p-6 lg:p-8">
      <WorkerRoster factoryId={factoryId} workers={workers} readOnly={!canWriteFactory} />

      <Card className="p-6">
        <CardHeader
          title={t('Pending approvals')}
          description={t('Employees awaiting access to this factory')}
          action={
            <ExportCsvButton
              filename="pending-approvals"
              headers={[t('Username'), t('Email'), t('Status')]}
              fetchRows={fetchPendingRows}
              rowCount={pendingTotal}
            />
          }
        />
        {pendingUsers.length === 0 ? (
          <p className="mt-4 text-sm text-muted">{t('No pending employee signups.')}</p>
        ) : (
          <Table className="mt-4">
            <THead>
              <TR>
                <TH>{t('Username')}</TH>
                <TH>{t('Email')}</TH>
                <TH>{t('Status')}</TH>
                {canWriteFactory && <TH />}
              </TR>
            </THead>
            <TBody>
              {pendingUsers.map((u) => (
                <TR key={u.user_id}>
                  <TD>{u.username}</TD>
                  <TD>{u.email ?? '—'}</TD>
                  <TD>
                    <Badge>{t(u.status)}</Badge>
                  </TD>
                  {canWriteFactory && (
                    <TD>
                      <Button
                        size="sm"
                        onClick={() => approve.mutate(u.user_id)}
                        disabled={approve.isPending}
                      >
                        {t('Approve')}
                      </Button>
                    </TD>
                  )}
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </Card>

      <Card className="p-6">
        <CardHeader
          title={t('All factory users')}
          description={canWriteFactory ? t('Admins can change everything on the dashboard; employees can only look. Accounts made at another factory of your company are managed there.') : undefined}
          action={
            <span className="flex flex-wrap items-center gap-2">
            {canWriteFactory && <AddPersonButton factoryId={factoryId} />}
            <ExportCsvButton
              filename="factory-users"
              headers={[t('Username'), t('Mobile number'), t('Role'), t('Status')]}
              fetchRows={fetchAllUserRows}
              rowCount={total}
            />
            </span>
          }
        />
        {users.length === 0 ? (
          <p className="mt-4 text-sm text-muted">{t('No users found.')}</p>
        ) : (
          <>
            <ScrollTable className="mt-4 border-0" rowCount={users.length}>
              <THead>
                <TR>
                  <TH>{t('Username')}</TH>
                  <TH>{t('Mobile number')}</TH>
                  <TH>{t('Role')}</TH>
                  <TH>{t('Status')}</TH>
                  {canWriteFactory && <TH />}
                </TR>
              </THead>
              <TBody>
                {users.map((u) => (
                  <TR key={u.user_id}>
                    <TD>
                      {u.username}
                      {/* A company's admin: one account for every factory of the company. */}
                      {u.company_id && <Badge className="ml-2 bg-indigo-50 text-indigo-700">{t('All factories')}</Badge>}
                    </TD>
                    <TD className="whitespace-nowrap">{u.phone ? showMobile(u.phone) : '—'}</TD>
                    <TD>{t(u.role)}</TD>
                    <TD>{t(u.status)}</TD>
                    {canWriteFactory && (
                      <TD className="text-right">
                        {u.factory_id !== factoryId ? (
                          <span className="text-xs text-muted">{t('Managed at its own factory')}</span>
                        ) : u.user_id === me?.user_id ? (
                          <span className="text-xs text-muted">{t('You')}</span>
                        ) : (
                          <Button type="button" size="sm" variant="secondary" onClick={() => setManaging(u)}>{t('Manage')}</Button>
                        )}
                      </TD>
                    )}
                  </TR>
                ))}
              </TBody>
            </ScrollTable>
            <LoadMore shown={users.length} total={total} hasMore={hasMore} onMore={more} loading={loading} />
          </>
        )}
      </Card>
      {managing && <ManagePersonSheet factoryId={factoryId} user={managing} onClose={() => setManaging(null)} />}
    </div>
  );
}
