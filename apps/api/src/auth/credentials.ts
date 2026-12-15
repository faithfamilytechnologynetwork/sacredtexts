/**
 * The account rules that signup, password change and the operator's reset all apply, in one place so
 * the three can't drift apart.
 */

export const MIN_PASSWORD_LENGTH = 8;
// Cap password length: argon2 hashes the full input, so a caller submitting a multi-MB password would
// make the service do unbounded work. 1024 is far above any real password.
export const MAX_PASSWORD_LENGTH = 1024;

/** Why a new password is refused, or null when it is allowed. Length counts UTF-16 code units. */
export function passwordRuleError(password: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH || password.length > MAX_PASSWORD_LENGTH) {
    return `password must be between ${MIN_PASSWORD_LENGTH} and ${MAX_PASSWORD_LENGTH} characters`;
  }
  return null;
}

/** An email as stored and looked up (it is the login identifier): trimmed and lower-cased. */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}
