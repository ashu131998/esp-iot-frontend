/**
 * Whether a failed call is worth asking again (TanStack Query's retry): a refusal (4xx) gives the same
 * answer every time, so it is shown at once; a network or server fault is asked again, twice more. Any
 * error with an HTTP status counts (the website's ImsApiError, the phone app's own), so the website and
 * the phone app (mobile/) ask again by the same rule.
 */
export function retryImsCall(failures: number, error: unknown): boolean {
  const status = (error as { status?: unknown } | null)?.status;
  if (typeof status === 'number' && status >= 400 && status < 500) return false;
  return failures < 2;
}
