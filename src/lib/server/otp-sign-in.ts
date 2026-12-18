import 'server-only';

import { internalApiFetch } from '@/lib/internal-api-fetch';
import { OTP_OFF, otpFromAnswer, type OtpSignIn } from '@/lib/otp-sign-in';

/** The API is next to this server: an answer slower than this leaves the page with email and password. */
const ASK_MS = 1500;

/** Whether the sign-in page being drawn starts with a mobile number (lib/otp-sign-in.ts). */
export async function otpSignIn(): Promise<OtpSignIn> {
  try {
    const res = await internalApiFetch('/v1/auth/otp', { timeoutMs: ASK_MS });
    if (!res.ok) return OTP_OFF;
    return otpFromAnswer(await res.json());
  } catch {
    return OTP_OFF;
  }
}
