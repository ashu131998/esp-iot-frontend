'use client';

import { useEffect } from 'react';

import { pageAddressOn } from '@/lib/alerts-app/open';
import { followTapsAnywhere } from '@/lib/alerts-app/push-client';
import { useNavigate } from '@/lib/navigation-context';

/**
 * On every page of the app (app/providers.tsx): a tapped notification's alert is opened, where the page does not follow
 * alerts itself (the home screen and the alerts' own pages do). The service worker cannot steer a page any more, since
 * none is under it (lib/alerts-app/push-client.ts SW_SCOPE): it brings the app to the front and says where to go.
 * Renders nothing.
 */
export function AlertTaps() {
  const navigate = useNavigate();
  useEffect(() => followTapsAnywhere((url) => navigate(pageAddressOn(url, window.location.hostname))), [navigate]);
  return null;
}
