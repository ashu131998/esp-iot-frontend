'use client';

import { createContext, useCallback, useContext } from 'react';

import { teamHref } from '@/lib/attendance-app';

/**
 * Which factory the Team app's screens are for, and where they live (lib/attendance-app.ts): the factory the
 * person is signed in at, at /attendance; for our staff the factory they opened, at its long address.
 */
const TeamContext = createContext<{ factoryId: string; base: string } | null>(null);

export function TeamProvider({ factoryId, base, children }: { factoryId: string; base: string; children: React.ReactNode }) {
  return <TeamContext.Provider value={{ factoryId, base: base.replace(/\/+$/, '') }}>{children}</TeamContext.Provider>;
}

export function useTeam(): { factoryId: string; base: string } {
  const team = useContext(TeamContext);
  if (!team) throw new Error('useTeam must be used inside the Team app');
  return team;
}

/** A link inside the app: '/workers' → /attendance/workers (or the same under our staff's base). */
export function useTeamHref(): (to: string) => string {
  const { base } = useTeam();
  return useCallback((to: string) => teamHref(base, to), [base]);
}
