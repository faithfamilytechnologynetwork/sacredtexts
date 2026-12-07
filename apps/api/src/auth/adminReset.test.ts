import { describe, it, expect } from 'vitest';
import { eq } from 'drizzle-orm';
import { createTestDb } from '../testing/pglite';
import { reviewers } from '../schema';
import { adminResetPassword } from './adminReset';
import { hashPassword, verifyPassword } from './password';
import type { AppDb } from '../db';

async function seed(db: AppDb, email: string, password: string): Promise<void> {
  await db.insert(reviewers).values({ email, passwordHash: await hashPassword(password), name: email });
}
const hashOf = async (db: AppDb, email: string) =>
  (await db.select({ h: reviewers.passwordHash }).from(reviewers).where(eq(reviewers.email, email)))[0]!.h;

describe('adminResetPassword (the operator reset, issue #165)', () => {
  it("sets an argon2id hash of the new password on that reviewer only, whatever the email's case", async () => {
    const db = await createTestDb();
    await seed(db, 'daniel@example.com', 'forgotten-pass');
    await seed(db, 'other@example.com', 'others-password');
    const otherBefore = await hashOf(db, 'other@example.com');

    await adminResetPassword(db, '  Daniel@Example.COM ', 'temporary-pass');

    const hash = await hashOf(db, 'daniel@example.com');
    expect(hash.startsWith('$argon2id$')).toBe(true);
    expect(await verifyPassword(hash, 'temporary-pass')).toBe(true);
    expect(await verifyPassword(hash, 'forgotten-pass')).toBe(false);
    expect(await hashOf(db, 'other@example.com')).toBe(otherBefore);
  });

  it('throws for an email no reviewer has', async () => {
    const db = await createTestDb();
    await seed(db, 'daniel@example.com', 'forgotten-pass');
    await expect(adminResetPassword(db, 'nobody@example.com', 'temporary-pass')).rejects.toThrow(
      'no reviewer has the email nobody@example.com',
    );
  });

  it("throws on a password outside signup's rules and changes nothing", async () => {
    const db = await createTestDb();
    await seed(db, 'daniel@example.com', 'forgotten-pass');
    const before = await hashOf(db, 'daniel@example.com');
    for (const password of ['short', 'x'.repeat(1025)]) {
      await expect(adminResetPassword(db, 'daniel@example.com', password)).rejects.toThrow(
        'password must be between 8 and 1024 characters',
      );
    }
    expect(await hashOf(db, 'daniel@example.com')).toBe(before);
  });
});
