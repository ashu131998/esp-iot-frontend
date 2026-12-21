/**
 * One of the app's own pages opened as the website's, on purpose (/w/<page>): what the app does not draw itself yet
 * on a page it otherwise draws — the factory's alert settings for its admins, which the website keeps only on its Alerts
 * Settings (/inbox/settings) — in the web view. Its other links still lead to the app's own pages.
 */
import { useLocalSearchParams } from 'expo-router';

import { WebPage } from '~/components/web-page';

export default function ForcedWebRoute() {
  const { path } = useLocalSearchParams<{ path: string[] | string }>();
  const parts = Array.isArray(path) ? path : path ? [path] : [];
  const page = `/${parts.map(encodeURIComponent).join('/')}`;
  return <WebPage key={page} path={page} webOnly />;
}
