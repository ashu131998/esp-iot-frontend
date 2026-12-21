/**
 * An address the phone hands the app (a tapped notification, a link in WhatsApp or an email, the launcher): the app's
 * page for it (lib/links.ts pageOfLink), else the home screen.
 */
import { pageOfLink } from '~/lib/links';

export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  try {
    return pageOfLink(path) ?? '/';
  } catch {
    return '/';
  }
}
