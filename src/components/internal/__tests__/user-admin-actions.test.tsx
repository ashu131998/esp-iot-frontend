/**
 * The staff console's actions on an account (internal/user-admin-actions.tsx), rendered on the
 * server: the mobile number it signs in with (a WhatsApp code) is set by the owner or an internal
 * admin, never on their own account and never by view-only staff; the API's rule (PATCH
 * /v1/admin/users/:id) is the same.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import type { AuthUser } from '@/lib/auth-types';

const actor: { user: AuthUser | null } = { user: null };
vi.mock('@/lib/auth-context', () => ({ useAuth: () => actor }));

const { UserAdminActions } = await import('@/components/internal/user-admin-actions');

const owner: AuthUser = { user_id: 'u-owner', role: 'super_admin', factory_id: null, username: 'superadmin', email: null, status: 'active' };
const viewer: AuthUser = { ...owner, user_id: 'u-view', role: 'internal_viewer', username: 'viewer' };
const om: AuthUser = { user_id: 'u-om', role: 'admin', factory_id: 'inani', username: 'omprakashji', email: null, status: 'active' };

function render(node: ReactNode, as: AuthUser) {
  actor.user = as;
  return renderToString(<QueryClientProvider client={new QueryClient()}>{node}</QueryClientProvider>).replaceAll('<!-- -->', '');
}

describe('the mobile number in the staff console', () => {
  it('the owner sets a factory admin\'s number; nothing to save until one is typed', () => {
    const html = render(<UserAdminActions target={om} />, owner);
    expect(html).toContain('Mobile (+91, WhatsApp sign-in)');
    expect(html).toContain('type="tel"');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Save mobile<\/button>/);
  });

  it('an account with a number: it is in the field', () => {
    const html = render(<UserAdminActions target={{ ...om, phone: '+919829012345' }} />, owner);
    expect(html).toContain('value="98290 12345"');
  });

  it('never their own account; view-only staff get nothing', () => {
    expect(render(<UserAdminActions target={owner} />, owner)).not.toContain('Mobile (+91');
    expect(render(<UserAdminActions target={om} />, viewer)).toBe('');
  });
});
