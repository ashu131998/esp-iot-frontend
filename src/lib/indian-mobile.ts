/**
 * Indian mobile numbers, as the sign-in (a code on WhatsApp) and the Team page take them: the API's
 * own rule (query-api auth/otp.js indianMobile), so the page refuses what the API would refuse.
 */

/**
 * "+91" and the 10 digits of an Indian mobile number (the first 6–9), from how people type it
 * ("98765 43210", "+91-98765-43210", "098765 43210", "919876543210"); anything else null.
 */
export function indianMobile(typed: string | number | null | undefined): string | null {
  if (typed === null || typed === undefined) return null;
  const raw = String(typed).replace(/[\s\-().]/g, '');
  if (!/^\+?\d{10,13}$/.test(raw)) return null;
  let digits = raw.replace(/^\+/, '');
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  return /^[6-9]\d{9}$/.test(digits) ? `+91${digits}` : null;
}

/** A stored number as people read it: "+91 98765 43210" (anything else as it is). */
export function showMobile(mobile: string | null | undefined): string {
  const m = /^\+91(\d{5})(\d{5})$/.exec(String(mobile ?? ''));
  return m ? `+91 ${m[1]} ${m[2]}` : String(mobile ?? '');
}

/** A stored number for a 10-digit field that shows "+91" beside it: "98765 43210". */
export function localMobile(mobile: string | null | undefined): string {
  const m = /^\+91(\d{5})(\d{5})$/.exec(String(mobile ?? ''));
  return m ? `${m[1]} ${m[2]}` : '';
}

/** A typed code as the API takes it: its digits, at most 6 ("042 913" → "042913"). */
export function codeDigits(typed: string): string {
  return typed.replace(/\D/g, '').slice(0, 6);
}
