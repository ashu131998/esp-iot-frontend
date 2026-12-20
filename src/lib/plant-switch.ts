import { api } from '@/lib/api';

/**
 * Opens an app for a plant (a plant card, a plant's row of an Overall page). The plant the session is at opens at
 * once. Another plant of the company first moves the session there, as the plant switcher always did: a one-time pass
 * (POST /v1/auth/switch) traded at this same address (/api/auth/handoff, the same device, no password), which then
 * lands on the app (`href`). From then on every app is at that plant, exactly as it looks for a one-plant factory.
 *
 * `go`: how the page moves within the app when no switch is needed. Throws when the pass could not be had.
 */
export async function openPlant(plantId: string, href: string, { sessionPlant, go }: { sessionPlant: string; go: (href: string) => void }): Promise<void> {
  if (plantId === sessionPlant) {
    go(href);
    return;
  }
  const { url } = await api.authSwitch(plantId);
  window.location.assign(handoffHref(url, href));
}

/** The address that trades a pass (the `url` the server gave, at any host) here, and where it lands after. */
export function handoffHref(passUrl: string, next: string): string {
  const token = new URL(passUrl, 'https://floorbeat.in').searchParams.get('token') ?? '';
  return `/api/auth/handoff?token=${encodeURIComponent(token)}&next=${encodeURIComponent(next)}`;
}
