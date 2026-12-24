'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

import type { AuthUser } from '@/lib/auth-types';
import { canManagePeople, canWriteFactoryDashboard, isInternalStaff } from '@/lib/internal-auth';
import { fetchWithSignal, isAbortError } from '@/lib/request-signal';
import { reloadForSessionOver, saysNobody } from '@/lib/session-over';

function getCsrfFromCookie(): string {
  if (typeof document === 'undefined') return '';
  const match = document.cookie.match(/(?:^|;\s*)esp_csrf=([^;]+)/);
  return match?.[1] ?? '';
}

async function fetchCsrf(signal?: AbortSignal): Promise<string> {
  const res = await fetchWithSignal('/api/auth/login', { credentials: 'same-origin', signal });
  const data = await res.json();
  return data.csrf ?? getCsrfFromCookie();
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  login: (body: Record<string, unknown>) => Promise<AuthUser>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  isSuperAdmin: boolean;
  isAdmin: boolean;
  isOperator: boolean;
  isEmployee: boolean;
  isInternalStaff: boolean;
  /** May change the factory's data: its admin, its operator, our super admin. */
  canWriteFactory: boolean;
  /** May add and delete workers and manage the factory's sign-ins: its admin, our super admin. Never its operator. */
  canManagePeople: boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * `initialUser`: who the server found signed in while it drew the page (lib/server/session-user.ts):
 * the user, or null for nobody. The page then knows from its first draw, and nothing is asked here.
 * Left undefined, the server could not tell, and the browser asks once, as it always did.
 */
export function AuthProvider({ children, initialUser }: { children: React.ReactNode; initialUser?: AuthUser | null }) {
  const known = initialUser !== undefined;
  const [user, setUser] = useState<AuthUser | null>(initialUser ?? null);
  const [loading, setLoading] = useState(!known);

  /** Asks who is signed in; true when the answer is, for certain, nobody (lib/session-over.ts). */
  const ask = useCallback(async (signal?: AbortSignal): Promise<boolean> => {
    try {
      const res = await fetchWithSignal('/api/auth/me', { credentials: 'same-origin', signal });
      if (!res.ok) {
        setUser(null);
        return false;
      }
      const data = await res.json();
      setUser(data.user ?? null);
      return saysNobody(res.status, data);
    } catch (error) {
      if (isAbortError(error)) return false;
      setUser(null);
      return false;
    }
  }, []);

  const refresh = useCallback(async (signal?: AbortSignal) => {
    await ask(signal);
  }, [ask]);

  useEffect(() => {
    if (known) return;
    const controller = new AbortController();
    ask(controller.signal)
      .then((nobody) => {
        // The page came with a session's cookies, and that session is over (signed out from another device):
        // loaded again, it shows the sign-in.
        if (nobody) reloadForSessionOver();
      })
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, [ask, known]);

  const login = useCallback(async (body: Record<string, unknown>) => {
    let csrf = getCsrfFromCookie();
    if (!csrf) csrf = await fetchCsrf();
    const res = await fetchWithSignal('/api/auth/login', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error ?? 'Login failed');
    setUser(data.user);
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    const csrf = getCsrfFromCookie();
    await fetchWithSignal('/api/auth/logout', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'X-CSRF-Token': csrf },
    });
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({
      user,
      loading,
      login,
      logout,
      refresh,
      isSuperAdmin: user?.role === 'super_admin',
      isAdmin: user?.role === 'admin',
      isOperator: user?.role === 'operator',
      isEmployee: user?.role === 'employee',
      isInternalStaff: isInternalStaff(user),
      canWriteFactory: canWriteFactoryDashboard(user),
      canManagePeople: canManagePeople(user),
    }),
    [user, loading, login, logout, refresh],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

export function getClientCsrf(): string {
  return getCsrfFromCookie();
}
