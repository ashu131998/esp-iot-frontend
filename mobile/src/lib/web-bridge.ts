/**
 * What the web view gives the website's pages, before they load: the same `window.FloorBeatAndroid` the 3.0.1 app gave
 * them (its Bridge.kt; the web side is src/lib/alerts-app/native.ts), answered by this app (screens/web-page.tsx), so the
 * pages behave inside 4.0.0 as they did inside 3.0.1; and a watch on the page's links: one to a page the app draws
 * itself (the home screen, the alerts…) is handed to the app instead of loading in the web view.
 *
 * Messages from the page: {"id", "call", …} (a bridge call), {"type": "navigate", "path"}, {"type": "back", "handled"},
 * {"type": "signed-out"} (the website answered that it has no session), {"type": "loaded"}, {"type": "ready"} (drawn,
 * nothing on screen still loading).
 */
import { isNativePage } from './links';

/** The script run in every page before its own (react-native-webview injectedJavaScriptBeforeContentLoaded). */
export function bridgeScript(nativePrefixes: { exact: string[]; prefixes: string[]; allow?: string[] }): string {
  return `(() => {
  if (window.__floorbeat) return;
  window.__floorbeat = true;
  const post = (m) => window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify(m));
  const listeners = [];
  window.FloorBeatAndroid = {
    postMessage: (message) => { try { const m = JSON.parse(message); m.type = 'bridge'; post(m); } catch (e) {} },
    addEventListener: (type, listener) => { if (type === 'message') listeners.push(listener); },
  };
  window.__floorbeatDeliver = (data) => { for (const l of listeners) { try { l({ data }); } catch (e) {} } };
  const exact = ${JSON.stringify(nativePrefixes.exact)};
  const prefixes = ${JSON.stringify(nativePrefixes.prefixes)};
  const allow = ${JSON.stringify(nativePrefixes.allow ?? [])};
  const own = (href) => {
    try {
      const u = new URL(href, location.href);
      if (u.origin !== location.origin) return null;
      const p = u.pathname.length > 1 ? u.pathname.replace(/\\/+$/, '') : u.pathname;
      if (allow.includes(p)) return null;
      if (exact.includes(p) || prefixes.some((x) => p.startsWith(x))) return p + u.search;
    } catch (e) {}
    return null;
  };
  // A tap on a link to a page the app draws itself: the app opens it (before the page's own handlers see the tap).
  window.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!a || a.target === '_blank') return;
    const path = own(a.getAttribute('href'));
    if (path === null) return;
    e.preventDefault();
    e.stopPropagation();
    post({ type: 'navigate', path });
  }, true);
  // A page that moves to one of those addresses by itself (a script's navigation): the app opens it instead.
  for (const name of ['pushState', 'replaceState']) {
    const original = history[name].bind(history);
    history[name] = function (state, title, url) {
      const path = url == null ? null : own(String(url));
      if (path !== null) { post({ type: 'navigate', path, replace: name === 'replaceState' }); return; }
      return original(state, title, url);
    };
  }
  // The back button: the page's own first (an open sheet, a menu), as in 3.0.1 (window.floorbeatBack).
  window.__floorbeatBack = () => {
    let handled = false;
    try { handled = typeof window.floorbeatBack === 'function' && window.floorbeatBack() === true; } catch (e) {}
    post({ type: 'back', handled });
  };
  // Ready: the page drawn and nothing of it still loading on screen (a skeleton block, a spinner, a busy region) for
  // 300 ms, or 6 s after its HTML came, whatever still loads. Until then the app's own skeleton covers it: one skeleton,
  // never the app's and then the page's own (the owner, 2026-12-21: "double skeleton", "loading at many places").
  const busy = () => {
    const vh = window.innerHeight;
    for (const el of document.querySelectorAll('.animate-pulse, .animate-spin, [aria-busy="true"]')) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0 || r.bottom < 0 || r.top > vh) continue;
      if (el.classList.contains('animate-pulse') && r.width * r.height < 600) continue;   // a live dot, not a block
      if (el.classList.contains('animate-spin') && el.closest('button')) continue;          // a button's own spinner
      return true;
    }
    return false;
  };
  let readySent = false;
  const watchReady = () => {
    const started = Date.now();
    let calm = 0;
    const tick = () => {
      if (readySent) return;
      const drawn = document.body && document.body.innerText.trim().length > 0;
      calm = drawn && !busy() ? calm + 1 : 0;
      if (calm >= 3 || Date.now() - started > 6000) {
        readySent = true;
        post({ type: 'ready' });
        return;
      }
      setTimeout(tick, 100);
    };
    tick();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watchReady);
  else watchReady();
  // Signed in? The website's own check; a page without a session is signed in again by the app.
  window.addEventListener('load', () => {
    post({ type: 'loaded' });
    fetch('/api/auth/me', { credentials: 'same-origin', headers: { Accept: 'application/json' } })
      .then((r) => { if (r.status === 401) post({ type: 'signed-out' }); })
      .catch(() => {});
  });
})(); true;`;
}

/** The pages the app draws itself, as the page script checks them (lib/links.ts isNativePage). */
export const NATIVE_PAGES = {
  exact: ['/', '/inbox', '/plants/alerts', '/plants/dashboard', '/plants/stock', '/plants/attendance',
    '/overall/alerts', '/overall/dashboard', '/overall/stock', '/overall/attendance'],
  prefixes: ['/inbox/'],
};

// The two lists must agree: a page the script hands over is one the app draws.
for (const p of NATIVE_PAGES.exact) if (!isNativePage(p)) throw new Error(`web-bridge: ${p} is not a native page`);

/** A reply to the page's bridge call, as 3.0.1's Bridge.kt sent it. */
export function deliverScript(message: unknown): string {
  return `window.__floorbeatDeliver && window.__floorbeatDeliver(${JSON.stringify(JSON.stringify(message))}); true;`;
}
