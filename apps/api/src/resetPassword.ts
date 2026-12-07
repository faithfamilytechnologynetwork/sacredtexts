import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { adminResetPassword } from './auth/adminReset';
import { normalizeEmail } from './auth/credentials';
import * as schema from './schema';

/**
 * Set a reviewer's password, for one who has forgotten theirs (issue #165; README § Resetting a
 * password). The new password is read from stdin, so it never appears on a command line or in shell
 * history:
 *
 *   printf '%s' "$NEWPASS" | pnpm reset-password reviewer@example.com
 *
 * One trailing newline is dropped, so `echo` works too. Exits non-zero, changing nothing, when no
 * reviewer has the email or the password breaks signup's rules.
 */
const databaseUrl = process.env.DATABASE_URL;
const args = process.argv.slice(2);
if (!databaseUrl || args.length !== 1) {
  console.error('usage: DATABASE_URL=… pnpm reset-password <email>   (the new password on stdin)');
  process.exit(1);
}
if (process.stdin.isTTY) {
  console.error('pipe the new password on stdin, e.g. printf %s "$NEWPASS" | pnpm reset-password <email>');
  process.exit(1);
}

const chunks: Buffer[] = [];
for await (const chunk of process.stdin) chunks.push(chunk as Buffer);
const password = Buffer.concat(chunks).toString('utf8').replace(/\r?\n$/, '');

const pool = new Pool({ connectionString: databaseUrl });
try {
  await adminResetPassword(drizzle(pool, { schema }), args[0]!, password);
  console.log(`password reset for ${normalizeEmail(args[0]!)}`);
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
} finally {
  await pool.end();
}
