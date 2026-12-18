/**
 * Whether the sign-in page starts with a mobile number (a code on WhatsApp), from the API's
 * GET /v1/auth/otp: on once WhatsApp is connected; on stage also without it, the code then shown on
 * the page (`testMode`). Off when the API does not say so: the page asks for email and password.
 */
export interface OtpSignIn {
  available: boolean;
  testMode: boolean;
}

export const OTP_OFF: OtpSignIn = Object.freeze({ available: false, testMode: false });

/** The API's answer, read strictly: only `true` turns anything on. */
export function otpFromAnswer(answer: unknown): OtpSignIn {
  const a = (answer ?? {}) as { available?: unknown; test_mode?: unknown };
  return { available: a.available === true, testMode: a.available === true && a.test_mode === true };
}
