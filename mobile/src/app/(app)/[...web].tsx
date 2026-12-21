/** Every page the app does not draw itself (lib/links.ts): the website's, in the web view, at its own address. */
import { useLocalSearchParams } from 'expo-router';

import { WebPage } from '~/components/web-page';

export default function WebRoute() {
  const { web, ...params } = useLocalSearchParams<{ web: string[] | string }>();
  const parts = Array.isArray(web) ? web : web ? [web] : [];
  const query = Object.entries(params)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(Array.isArray(v) ? v.join(',') : String(v))}`)
    .join('&');
  const path = `/${parts.map(encodeURIComponent).join('/')}${query ? `?${query}` : ''}`;
  return <WebPage key={path} path={path} />;
}
