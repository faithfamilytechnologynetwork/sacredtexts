import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { eq } from 'drizzle-orm';
import type { AppDb } from '../db';
import { reviewers } from '../schema';
import { requireAuth, requireJsonRequest } from '../middleware/auth';
import type { AppEnv } from '../middleware/auth';
import { clearAuthCookies } from '../auth/cookies';
import { MAX_PASSWORD_LENGTH, passwordRuleError } from '../auth/credentials';
import { hashPassword, verifyPassword } from '../auth/password';
import { AUTH_BODY_MAX_BYTES } from './auth';

export interface AccountConfig {
  /** Set Secure on cookies (must match how they were set, or the cross-site clear is rejected). */
  secureCookies: boolean;
}

/**
 * The signed-in reviewer's own account, behind requireAuth (+CSRF for every mutation).
 *
 * - `DELETE /` deletes it (Spec 92: a trivial deletion path is sufficient at test-tool scale). FK
 *   `ON DELETE cascade` removes the reviewer's sessions, drafts, and submissions.
 * - `POST /password` changes the password (issue #165). The current password must be given, so a
 *   session left open on a shared machine can't be used to take the account over; the new one must
 *   meet signup's rules. Every session, this one included, stays signed in.
 */
export function accountRoutes(db: AppDb, config: AccountConfig): Hono<AppEnv> {
  const route = new Hono<AppEnv>();

  route.delete('/', requireAuth(db), async (c) => {
    const reviewerId = c.get('reviewerId');
    await db.delete(reviewers).where(eq(reviewers.id, reviewerId));
    clearAuthCookies(c, config.secureCookies);
    return c.json({ ok: true });
  });

  route.post(
    '/password',
    requireAuth(db),
    requireJsonRequest(),
    bodyLimit({ maxSize: AUTH_BODY_MAX_BYTES }),
    async (c) => {
      const body = await c.req.json().catch(() => null);
      if (!body || typeof body.current !== 'string' || typeof body.next !== 'string') {
        return c.json({ error: 'invalid body' }, 400);
      }
      const ruleError = passwordRuleError(body.next);
      if (ruleError) return c.json({ error: ruleError }, 400);
      // An over-long current password can't match a stored hash (those come from <=1024-char
      // passwords); refuse it before hashing it, which would be unbounded argon2 work.
      if (body.current.length > MAX_PASSWORD_LENGTH) {
        return c.json({ error: 'current password is incorrect' }, 403);
      }
      const reviewerId = c.get('reviewerId');
      const outcome = await db.transaction(async (tx) => {
        // Lock the row, so two changes racing each other run one after the other: the second is
        // checked against the password the first set, rather than both passing and the last one
        // silently replacing the other.
        const [row] = await tx
          .select({ passwordHash: reviewers.passwordHash })
          .from(reviewers)
          .where(eq(reviewers.id, reviewerId))
          .for('update');
        if (!row) return 'no-account' as const;
        if (!(await verifyPassword(row.passwordHash, body.current))) return 'wrong-current' as const;
        await tx
          .update(reviewers)
          .set({ passwordHash: await hashPassword(body.next) })
          .where(eq(reviewers.id, reviewerId));
        return 'changed' as const;
      });
      if (outcome === 'no-account') return c.json({ error: 'unauthorized' }, 401);
      if (outcome === 'wrong-current') return c.json({ error: 'current password is incorrect' }, 403);
      return c.json({ ok: true });
    },
  );

  return route;
}
