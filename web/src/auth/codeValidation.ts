/**
 * Sign-in code rules.
 *
 * The server accepts exactly two shapes: a 6-digit authenticator code, or a
 * 10-character hexadecimal recovery code minted at enrolment. Anything else is
 * rejected here so a typo does not count against the sign-in rate limit.
 */
export function normaliseSignInCode(raw: string): string {
  return raw.trim().toUpperCase();
}

export function isValidSignInCode(raw: string): boolean {
  const code = normaliseSignInCode(raw);
  return /^\d{6}$/.test(code) || /^[0-9A-F]{10}$/.test(code);
}

export const CODE_HELP =
  'Enter the 6-digit code from your authenticator app, or one of the 10-character recovery codes you saved.';
/** Only allow a same-site relative path as the post sign-in destination. */
export function safeNext(raw: string | null): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return '/dashboard';
  return raw;
}
