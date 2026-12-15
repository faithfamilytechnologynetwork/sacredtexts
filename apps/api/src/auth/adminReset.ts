import { eq } from 'drizzle-orm';
import type { AppDb } from '../db';
import { reviewers } from '../schema';
import { normalizeEmail, passwordRuleError } from './credentials';
import { hashPassword } from './password';

/**
 * The operator's password reset (issue #165), for a reviewer who has forgotten theirs: the service
 * sends no email, so there is no self-service reset. Sets the password of the reviewer with this
 * email, hashed by the service's own `hashPassword` so the argon2id parameters match signup's, under
 * signup's rules. Throws, changing nothing, when the password breaks a rule or no reviewer has the
 * email. The reviewer's sessions are left as they are. `src/resetPassword.ts` is the command.
 */
export async function adminResetPassword(db: AppDb, email: string, password: string): Promise<void> {
  const ruleError = passwordRuleError(password);
  if (ruleError) throw new Error(ruleError);
  const normalized = normalizeEmail(email);
  const updated = await db
    .update(reviewers)
    .set({ passwordHash: await hashPassword(password) })
    .where(eq(reviewers.email, normalized))
    .returning({ id: reviewers.id });
  if (updated.length === 0) throw new Error(`no reviewer has the email ${normalized}`);
}
