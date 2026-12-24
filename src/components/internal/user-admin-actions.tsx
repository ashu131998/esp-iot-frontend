'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/input';
import type { AuthUser, UserStatus } from '@/lib/auth-types';
import { useAuth } from '@/lib/auth-context';
import { api } from '@/lib/api';
import { indianMobile, localMobile } from '@/lib/indian-mobile';
import { isInternalAdmin, isPlatformOwner } from '@/lib/internal-auth';

export function UserAdminActions({ target }: { target: AuthUser }) {
  const { user: actor } = useAuth();
  const qc = useQueryClient();
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState(() => localMobile(target.phone));
  const [message, setMessage] = useState('');

  const owner = isPlatformOwner(actor);
  const internalAdmin = isInternalAdmin(actor);
  const isStaffAccount = !target.factory_id;
  const isFactoryEmployee = target.factory_id && target.role === 'employee';
  const isFactoryAccount =
    Boolean(target.factory_id) && (target.role === 'admin' || target.role === 'operator' || target.role === 'employee');

  const canResetPassword =
    target.user_id !== actor?.user_id &&
    ((owner && isStaffAccount && target.role !== 'super_admin') ||
      (internalAdmin && isFactoryAccount));

  const canSetStatus =
    (owner && target.user_id !== actor?.user_id) ||
    (internalAdmin && isFactoryEmployee && target.status !== 'pending');

  // The mobile number it signs in with (a code on WhatsApp): the owner or an internal admin, never their own.
  const canSetPhone = target.user_id !== actor?.user_id && (owner || internalAdmin);
  const typedPhone = indianMobile(phone);
  const phoneUnchanged = (typedPhone ?? null) === (target.phone ?? null);

  const resetPw = useMutation({
    mutationFn: () => api.adminResetPassword(target.user_id, password),
    onSuccess: () => {
      setMessage('Password updated.');
      setPassword('');
      qc.invalidateQueries({ queryKey: ['admin-users'] });
    },
    onError: (err: Error) => setMessage(err.message),
  });

  const patchStatus = useMutation({
    mutationFn: (status: UserStatus) => api.adminUpdateUser(target.user_id, { status }),
    onSuccess: () => {
      setMessage('Status updated.');
      qc.invalidateQueries({ queryKey: ['admin-users'] });
    },
    onError: (err: Error) => setMessage(err.message),
  });

  const patchPhone = useMutation({
    mutationFn: (next: string | null) => api.adminUpdateUser(target.user_id, { phone: next }),
    onSuccess: (_user, next) => {
      setMessage(next ? 'Mobile number saved.' : 'Mobile number removed.');
      qc.invalidateQueries({ queryKey: ['admin-users'] });
    },
    onError: (err: Error) => setMessage(err.message),
  });

  if (!canResetPassword && !canSetStatus && !canSetPhone) return null;

  return (
    <div className="flex flex-wrap items-end gap-2">
      {canSetStatus && (
        <Field label="Status">
          <Select
            value={target.status}
            disabled={patchStatus.isPending}
            onChange={(e) => patchStatus.mutate(e.target.value as UserStatus)}
          >
            <option value="active">active</option>
            <option value="disabled">disabled</option>
            {owner && <option value="pending">pending</option>}
          </Select>
        </Field>
      )}
      {canResetPassword && (
        <>
          <Field label="New password">
            <Input
              type="password"
              value={password}
              minLength={8}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="min 8 chars"
            />
          </Field>
          <Button
            size="sm"
            variant="secondary"
            disabled={resetPw.isPending || password.length < 8}
            onClick={() => resetPw.mutate()}
          >
            Reset password
          </Button>
        </>
      )}
      {canSetPhone && (
        <>
          <Field label="Mobile (+91, WhatsApp sign-in)">
            <Input
              type="tel"
              inputMode="numeric"
              value={phone}
              maxLength={16}
              placeholder="98765 43210"
              onChange={(e) => setPhone(e.target.value)}
            />
          </Field>
          <Button
            size="sm"
            variant="secondary"
            disabled={patchPhone.isPending || (phone.trim() !== '' && !typedPhone) || phoneUnchanged}
            onClick={() => patchPhone.mutate(typedPhone)}
          >
            {!phone.trim() && target.phone ? 'Remove mobile' : 'Save mobile'}
          </Button>
        </>
      )}
      {message && <span className="text-xs text-muted">{message}</span>}
    </div>
  );
}
