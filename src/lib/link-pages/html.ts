/**
 * The small web pages behind a WhatsApp message's button, at link.floorbeat.in (the owner, 2026-12-30: "in-app website in
 * whatsapp", "through link only", "no need of installing app in everyone's phone"). A worker opens one inside WhatsApp, on
 * whatever phone and connection they have, for half a minute. So it is not a page of the dashboard: one plain document of a
 * few kilobytes, with no script, no font to load, no sign-in and no cookie; what it asks is an ordinary form.
 *
 * Here: writing HTML with every value escaped (html), the document around a page (linkPage), and what is the same on all
 * of them. Pure; the routes under app/link answer with it.
 */
import type { Locale } from '@/lib/i18n/locale';

/** HTML to be put in a page as it is. Only html`` makes one, so nothing typed by somebody is ever taken for HTML. */
export class Html {
  constructor(readonly text: string) {}
}

export type Piece = Html | string | number | false | null | undefined | readonly Piece[];

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

function written(piece: Piece): string {
  if (piece === null || piece === undefined || piece === false) return '';
  if (piece instanceof Html) return piece.text;
  if (typeof piece === 'object') return piece.map(written).join('');
  return String(piece).replace(/[&<>"']/g, (c) => ESCAPES[c]);
}

/** html`<p>${name}</p>`: the values escaped, the HTML among them (and lists of it) as it is; nothing for null, undefined and false. */
export function html(parts: TemplateStringsArray, ...pieces: readonly Piece[]): Html {
  return new Html(parts.map((part, i) => part + (i < pieces.length ? written(pieces[i]) : '')).join(''));
}

/** The dashboard's colours and shapes (app/globals.css), by hand: these pages load none of its styles. */
const STYLE = `
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:#f8fafc;color:#0f172a;font:16px/1.5 system-ui,-apple-system,'Segoe UI',Roboto,'Noto Sans Devanagari','Noto Sans Gujarati','Nirmala UI',sans-serif}
html:lang(hi) body,html:lang(gu) body{line-height:1.65}
main{max-width:30rem;margin:0 auto;padding:16px 16px 40px;display:grid;gap:14px}
header{display:flex;align-items:center;gap:8px;padding:2px 4px;font-weight:600;font-size:15px}
section,form{background:#fff;border:1px solid #eef2f6;border-radius:16px;padding:20px;box-shadow:0 1px 2px rgba(15,23,42,.05)}
h1{margin:0;font-size:22px;line-height:1.3;overflow-wrap:anywhere}
h2,legend{margin:0;padding:0;font-size:17px;font-weight:600;line-height:1.35}
p{margin:0}
.muted{color:#64748b;font-size:14px;overflow-wrap:anywhere}
.state{display:inline-flex;align-items:center;gap:8px;margin-top:12px;font-weight:600}
.state::before{content:'';width:10px;height:10px;border-radius:50%;background:currentColor;flex:none}
.bad{color:#dc2626}.good{color:#047857}
dl{margin:12px 0 0;display:grid;gap:6px}
dl div{display:flex;justify-content:space-between;gap:16px}
dt{color:#64748b}dd{margin:0;text-align:right;font-weight:500}
fieldset{margin:0;padding:0;border:0;min-width:0;display:grid;gap:8px}
legend{margin-bottom:12px}
label{display:flex;align-items:center;gap:12px;min-height:52px;padding:10px 16px;border:1px solid #e2e8f0;border-radius:12px;font-weight:500}
label:has(input:checked){border-color:#2563eb;background:#eff6ff}
.ask{margin-top:18px}
.name{display:block;min-height:0;margin:0 0 8px;padding:0;border:0;font-size:15px;font-weight:600;line-height:1.35}
.two{grid-template-columns:1fr 1fr}.two .name,.two .wrong{grid-column:1/-1}
input[type=text],input[type=number]{display:block;width:100%;min-height:52px;padding:10px 16px;border:1px solid #cbd5e1;border-radius:12px;background:#fff;color:inherit;font:inherit}
input[type=text]:focus,input[type=number]:focus{outline:2px solid #2563eb;outline-offset:-1px}
.tip{margin-top:6px;color:#64748b;font-size:13px}
.wrong{margin-top:6px;color:#b45309;font-size:14px;font-weight:500}
.photo{display:block;width:100%;height:auto;margin-top:14px;border-radius:12px;background:#e2e8f0}
.quiet{display:block;margin-top:14px;padding:10px;color:#2563eb;font-weight:600;text-align:center;text-decoration:none}
input[type=radio]{width:20px;height:20px;margin:0;flex:none;accent-color:#2563eb}
button,.button{display:block;width:100%;min-height:52px;margin-top:16px;padding:12px 16px;border:0;border-radius:12px;background:#2563eb;color:#fff;font:inherit;font-weight:600;text-align:center;text-decoration:none}
button:active,.button:active{background:#1d4ed8}
.hint{margin-top:10px;text-align:center;font-size:13px;color:#64748b}
.done{display:flex;align-items:flex-start;gap:10px;font-size:18px;font-weight:600;color:#047857}
.done svg{flex:none;margin-top:2px}
.next{margin-top:10px}
`.replace(/\n/g, '');

const MARK = html`<svg width="28" height="28" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="16" fill="#0f172a"/><path d="M25.84 15.09A18 18 0 1 0 38.16 15.09" fill="none" stroke="#fff" stroke-width="5.5" stroke-linecap="round"/><path d="M7 32h18l3.5-6 7 12 3.5-6h18" fill="none" stroke="#f5561e" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

/** The green tick of something done. */
export const TICK = html`<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>`;

/** The whole document: FloorBeat's mark, then the page's own cards, in `locale`. */
export function linkPage({ title, locale, body }: { title: string; locale: Locale; body: Html }): string {
  return `<!doctype html>${html`<html lang="${locale}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex,nofollow"><meta name="format-detection" content="telephone=no"><title>${title}</title><link rel="icon" href="/icon.svg" type="image/svg+xml"><style>${new Html(STYLE)}</style></head><body><main><header>${MARK}FloorBeat</header>${body}</main></body></html>`.text}`;
}

/**
 * What goes with such a page: nobody keeps a copy (it changes, and its address is what opens it), no search engine lists
 * it, no other site is told its address, and it can run nothing and send its form nowhere else.
 */
export const LINK_PAGE_HEADERS: Readonly<Record<string, string>> = Object.freeze({
  'Content-Type': 'text/html; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex, nofollow',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
});

/** The page as an answer. */
export function pageAnswer(page: string, status = 200): Response {
  return new Response(page, { status, headers: { ...LINK_PAGE_HEADERS } });
}
