/**
 * A refusal from FloorBeat's API: its message, status and body. Its own file, free of the browser's session code,
 * so the phone app (mobile/, React Native) throws the same error and shares the words for it (sign-in-code.ts).
 */
export class AlertsApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public body: unknown = null,
  ) {
    super(message);
    this.name = 'AlertsApiError';
  }
}

/** The answer an alert already has, from the server's refusal of a second one (HTTP 409); null otherwise. */
export function answeredAlready(error: unknown): string | null {
  if (!(error instanceof AlertsApiError) || error.status !== 409) return null;
  const given = (error.body as { resolution?: unknown } | null)?.resolution;
  return typeof given === 'string' && given.trim() !== '' ? given : null;
}

/**
 * The reason a stop already has, from the server's refusal to change it (HTTP 409; the website's ApiError or this
 * one, both carry the status and the body): its English name, '' when the refusal does not say, null for any other
 * outcome.
 */
export function alreadyGiven(error: unknown): string | null {
  const e = error as { status?: unknown; body?: unknown } | null;
  if (!(e instanceof Error) || e.status !== 409) return null;
  const report = (e.body as { report?: { reason_label?: unknown } } | null)?.report;
  return typeof report?.reason_label === 'string' ? report.reason_label : '';
}
