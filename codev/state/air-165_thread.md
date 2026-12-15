# air-165 — review tool password change + operator reset (Issue #165, AIR strict)

## RESUME HERE (saved 2026-12-15, before the macOS-update restart)
- **State: parked at the `pr` gate. Nothing to do until the architect relays the human's approval.**
  PR #166 (https://github.com/faithfamilytechnologynetwork/sacredtexts/pull/166) is OPEN. The
  branch `builder/air-165` was pushed and in sync at `de458bcd` (porch's gate-requested commit,
  on top of the feature commits `a2e90bba` / `2418c816` / `e2d0beff`); this RESUME commit sits on
  top. CI was green on `e2d0beff` (api, viewer, pipelines). CMAP: codex=COMMENT, claude=COMMENT,
  folded. The worktree has no uncommitted work; only the untracked `.builder-*` launcher files.
- **On approval** (from the architect, relaying a human — never on my own reading):
  1. `porch approve 165 pr --a-human-explicitly-approved-this`
  2. `porch next 165` and follow its merge task (`gh pr merge 166 --merge`); then
     `porch done 165 --merged 166`, and `afx send architect "Project 165 complete. PR merged. Ready for cleanup."`
- **Main drift:** `origin/main` is 3 commits ahead (codev v4.0.0 update, the load rule, the
  161/163 consult outputs), all outside `apps/`. `git merge-tree` says it merges cleanly, so no
  rebase is needed for the merge.
- **Standing rule (owner, 2026-12-10):** hold heavy work (suites, builds, `porch done` with
  checks) while the 1-min load (`uptime`) is above 30. The merge itself is light.
- Do not run the hosted reset against production: that is an operator's step, named as not
  exercised in the PR.

## Goal
A reviewer (Daniel) forgot his passphrase. The API had signup/login/logout/delete only, so the
2026-12-07 fix was a hand-made argon2id UPDATE on the production DB. Add (1) a signed-in
self-service password change and (2) a documented operator reset so the next one isn't hand-made.

## What I built
- `POST /api/account/password` (`apps/api/src/routes/account.ts`): requireAuth + CSRF + JSON-only +
  the 16 KiB auth body cap. `{current, next}`; wrong current ⇒ 403 `current password is incorrect`
  (403, not 401, because the viewer reads a 401 as "session expired"); `next` under signup's rules
  ⇒ 400 with signup's exact message. The select-verify-update runs in a transaction with
  `SELECT … FOR UPDATE`, so two racing changes serialize.
- Shared rules: `apps/api/src/auth/credentials.ts` (`passwordRuleError`, `normalizeEmail`,
  min/max length). Signup, login, the change route and the reset all use it, so they can't drift.
- Operator reset: `adminResetPassword()` (`src/auth/adminReset.ts`) + the command
  `pnpm reset-password <email>` (`src/resetPassword.ts`), new password on stdin (refuses a TTY),
  exits 1 on an unknown email or a rule break. README § Resetting a password has the Railway
  SSH-tunnel recipe (`railway connect Postgres --tunnel-only -P 55432`).
- Viewer: "Change password" beside "Sign out" in `ReviewerBadge` (every /review page) opens a form
  (current, new, confirm). The store's `changeReviewPassword` refreshes a stale CSRF token and
  retries once, and signs out on a 401, as the other paths do.

## Surprises / decisions
- **PGlite can't witness the row lock**: it runs whole transactions one at a time, so the race
  test passes with or without `FOR UPDATE`. Checked by hand on the local Postgres 15 in a scratch
  database (`st_air165_scratch`, since dropped): with the lock [200, 403], without it [200, 200]
  (one change silently lost). The test comment says so.
- Sessions are left alone on change and on reset (the issue doesn't ask for revocation; revoking
  would sign out a reviewer's other device mid-labelling). Named in the PR as a possible follow-up.
- Reset CLI checked end-to-end against the scratch DB: success (mixed-case email, echo newline),
  unknown email, short password, missing arg, TTY stdin. The hosted tunnel step is NOT exercised:
  no production access was sanctioned for this builder.
- Real user path checked locally (throwaway DB `st_air165_e2e`, since dropped; server on :8165 with
  the built viewer): curl signup → wrong current 403 → no CSRF 403 → change 200 → old login 401,
  new 200, same session still 200; then in Chrome, signed in, opened "Change password" in the
  badge, changed it, saw "Password changed.", and the server took only the new one.
- Gotcha hit (not this change): the viewer test lane rebuilds `apps/viewer/dist`, so a server
  started before it serves a stale `index.html` and a blank page (README already warns). Restart.
- CMAP on PR #166: codex=COMMENT, claude=COMMENT, no defects. Folded: a source-text pin for
  `.for('update')` (claude's point: PGlite passes without the lock, so a removal would go
  unnoticed; the pin was checked to fail without it), and `maxLength={1024}` on the new-password
  inputs. Declined: hoisting `hashPassword(next)` out of the transaction (it would hash before
  `current` is verified; the lock hold is noise at ten reviewers).
