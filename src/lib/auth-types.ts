/** Shared auth types. Safe to import from both client and server code. */

export const ACCESS_COOKIE = 'esp_access';
export const REFRESH_COOKIE = 'esp_refresh';
export const CSRF_COOKIE = 'esp_csrf';
/** Non-secret "signed in, home is X" hint shared with the marketing site. */
export const SESSION_HINT_COOKIE = 'fb_home';

/**
 * Who a signed-in person is (the owner, 2026-12-24): super_admin the platform's owner, internal_* our staff,
 * admin a factory's owner, operator the factory's operator (what an admin does, except adding and deleting workers
 * and the factory's sign-ins), employee a worker with a sign-in.
 */
export type Role =
  | 'super_admin'
  | 'internal_admin'
  | 'internal_viewer'
  | 'admin'
  | 'operator'
  | 'employee';
export type UserStatus = 'active' | 'pending' | 'disabled';

export interface AuthUser {
  user_id: string;
  role: Role;
  /** The factory this session is at (a company's admin: any of its factories). */
  factory_id: string | null;
  /** Set for a company's admin: one account for every factory of that company. */
  company_id?: string | null;
  /** The factory the account was made at. */
  home_factory_id?: string | null;
  username: string;
  email: string | null;
  /** "+91…": signs in with a code sent on WhatsApp to it. */
  phone?: string | null;
  status: UserStatus;
  created_at?: string;
  last_login_at?: string | null;
}

/** A device this account is signed in on (GET /v1/auth/devices): the devices page. */
export interface SignedInDevice {
  device: string;
  /** "Chrome", "Safari", "FloorBeat app"…; null when its browser did not say. */
  browser: string | null;
  /** "Android", "iPhone", "Windows"…; null when its browser did not say. */
  os: string | null;
  signed_in_at: string | null;
  last_used_at: string | null;
  plants: string[];
  /** The device asking. */
  current: boolean;
}

export interface TokenResponse {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  user: AuthUser;
}

/**
 * Claims we expect inside the HS256 access token. The backend is authoritative;
 * the frontend only reads these for route protection (middleware) and UX.
 * Assumption to verify against the backend contract: the access token carries
 * `role` and `factory_id` claims, with `sub` (or `user_id`) as the user id.
 */
export interface AccessTokenClaims {
  sub?: string;
  user_id?: string;
  role: Role;
  factory_id: string | null;
  username?: string;
  status?: UserStatus;
  exp?: number;
  iat?: number;
}

/** A user as returned by the admin/factory management endpoints. */
export interface ManagedUser {
  user_id: string;
  username: string;
  email: string | null;
  role: Role;
  factory_id: string | null;
  status: UserStatus;
  created_at?: string | null;
}

export interface OnboardFactoryInput {
  factory_id: string;
  name: string;
  location?: string;
  admin_username: string;
  admin_password: string;
}

export function isSuperAdmin(user: Pick<AuthUser, 'role'> | null | undefined): boolean {
  return user?.role === 'super_admin';
}

export function canAccessFactory(
  user: Pick<AuthUser, 'role' | 'factory_id'> | null | undefined,
  factoryId: string,
): boolean {
  if (!user) return false;
  if (
    user.role === 'super_admin' ||
    user.role === 'internal_admin' ||
    user.role === 'internal_viewer'
  ) {
    return true;
  }
  return user.factory_id === factoryId;
}
