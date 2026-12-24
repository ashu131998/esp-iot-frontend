import type { AuthUser, Role } from '@/lib/auth-types';

export const STAFF_ROLES: Role[] = ['super_admin', 'internal_admin', 'internal_viewer'];

export function isStaffRole(role: string | undefined): boolean {
  return STAFF_ROLES.includes(role as Role);
}

export function isInternalStaff(user: Pick<AuthUser, 'role'> | null | undefined): boolean {
  return isStaffRole(user?.role);
}

export function isPlatformOwner(user: Pick<AuthUser, 'role'> | null | undefined): boolean {
  return user?.role === 'super_admin';
}

export function isInternalAdmin(user: Pick<AuthUser, 'role'> | null | undefined): boolean {
  return user?.role === 'internal_admin' || user?.role === 'super_admin';
}

/**
 * Factory dashboard mutations (config, shifts, attendance…): the factory's admin, its operator ("having access
 * similar to admin"), and our super admin; not our read-only staff, not a worker.
 */
export function canWriteFactoryDashboard(user: Pick<AuthUser, 'role'> | null | undefined): boolean {
  if (!user) return false;
  if (user.role === 'super_admin') return true;
  if (user.role === 'admin' || user.role === 'operator') return true;
  return false;
}

/**
 * What is the factory admin's alone, not its operator's (the owner, 2026-12-24: "addition deletion of worker is only
 * on admin hands, not operator also"): adding a worker, deleting one or marking them as left, and the factory's
 * sign-ins (the Team page). Our super admin may too.
 */
export function canManagePeople(user: Pick<AuthUser, 'role'> | null | undefined): boolean {
  return user?.role === 'admin' || user?.role === 'super_admin';
}

export function staffHomePath(): string {
  return '/internal';
}
