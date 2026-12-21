/**
 * What a session token says about itself (a JWT's claims), read without checking its signature: the server checks
 * tokens; the app only looks, to know which plant a session is at (lib/web-session.ts). Pure: __tests__/jwt.test.ts.
 */
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/** base64url → its bytes as a string (one character per byte: enough for the ASCII claims the app reads). */
function decode(part: string): string | null {
  const clean = part.replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
  let out = '';
  let bits = 0;
  let value = 0;
  for (const ch of clean) {
    const index = ALPHABET.indexOf(ch);
    if (index < 0) return null;
    value = (value << 6) | index;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out += String.fromCharCode((value >> bits) & 0xff);
    }
  }
  return out;
}

/** The claims of a JWT; null for anything that is not one. */
export function jwtClaims(token: string | null | undefined): Record<string, unknown> | null {
  const parts = (token ?? '').split('.');
  if (parts.length !== 3) return null;
  const json = decode(parts[1]);
  if (json === null) return null;
  try {
    const claims: unknown = JSON.parse(json);
    return claims && typeof claims === 'object' && !Array.isArray(claims) ? (claims as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
