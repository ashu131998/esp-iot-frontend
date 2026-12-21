/**
 * The web view's own session: the pages the app does not draw itself are the website's (dashboard.floorbeat.in), which
 * signs in with its cookies. The app never shares its own tokens with them (the API rotates a refresh token on every
 * trade, so two holders would sign each other out). Instead, as a company's admin moves between plants on the website:
 * the app asks the API for a one-time pass for this account at this plant, on this same device (POST /v1/auth/switch),
 * and the web view opens the website's hand-off with it (/api/auth/handoff?token=…&next=<page>), which trades it for the
 * website's own session cookies and opens the page.
 */
import FloorBeatNative from '../../modules/floorbeat-native';
import { api } from './api';
import { APP_URL } from './config';
import { jwtClaims } from './jwt';
import { session } from './session';

/** The website's session cookie (src/lib/auth-types.ts REFRESH_COOKIE). */
const WEB_REFRESH = 'esp_refresh';

/** The web view's refresh token for the website, if it has one (to sign it out with the app). */
export function webRefreshToken(): string | null {
  let cookies = '';
  try {
    cookies = FloorBeatNative.cookies(APP_URL);
  } catch {
    return null;
  }
  const m = new RegExp(`(?:^|;\\s*)${WEB_REFRESH}=([^;]+)`).exec(cookies);
  return m ? decodeURIComponent(m[1]) : null;
}

/** The plant the web view's session is at (its refresh token says: query-api auth/tokens.js); null without one. */
export function webSessionPlant(): string | null {
  const plant = jwtClaims(webRefreshToken())?.factory_id;
  return typeof plant === 'string' && plant ? plant : null;
}

/**
 * Whether the web view has a session of its own at the plant the app is at. Else its next page goes through a
 * hand-off: the first one, and the first after the app moved to another plant (lib/plant-switch.ts), which gives the
 * web view that plant's session in place of the old one. Checked at every page, so the web view can never show
 * another plant than the app's, whatever happened in between.
 */
export function webSignedIn(): boolean {
  const plant = session.state.status === 'in' ? session.state.user.factory_id : null;
  return plant !== null && webSessionPlant() === plant;
}

/** The hand-off address that signs the web view in and opens `next` (a page of the app). */
export async function handoffUrl(next: string): Promise<string> {
  const plant = session.state.status === 'in' ? session.state.user.factory_id : null;
  if (!plant) throw new Error('Not signed in at a plant');
  const answer = await api<{ url?: string }>('/v1/auth/switch', { method: 'POST', body: { factory_id: plant } });
  const token = /[?&]token=([^&#]+)/.exec(answer.url ?? '')?.[1];
  if (!token) throw new Error('No pass in the answer');
  return `${APP_URL}/api/auth/handoff?token=${token}&next=${encodeURIComponent(next)}`;
}
