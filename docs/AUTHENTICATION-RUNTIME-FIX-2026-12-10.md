# SCAMGUARD TZ — Authentication runtime compatibility fix

Date: 2026-12-10
Repository: `manyusialphonce/scamguard-tz`
Target branch: `main`
Fix branch: `fix/cloudflare-pbkdf2-runtime-limit`

## Production evidence

The Cloudflare Pages production log for `POST /api/auth/login` showed:

- HTTP response: `503`
- Log event: `[admin-auth] login failed`
- Stage: `password_verification`
- Exception name: `NotSupportedError`

The request reached the unified login Function. This was not a routing or build failure.

## Root cause

The shared password helper requested PBKDF2-HMAC-SHA256 with 210,000 iterations. Cloudflare Workers' Web Crypto / crypto runtime rejects PBKDF2 iteration counts above 100,000 with `NotSupportedError`. The project already enabled `nodejs_compat` and used `node:crypto`, but that did not bypass the runtime's PBKDF2 ceiling.

## Changes in this fix

- Set the single shared `PASSWORD_ITERATIONS` constant to 100,000.
- Reject unsupported iteration counts above the runtime ceiling before calling crypto.
- Keep the same salted PBKDF2-HMAC-SHA256 record format: `pbkdf2$100000$<salt>$<derived-key>`.
- Update user and administrator authentication test fixtures to use 100,000 iterations.
- Add a shared password-derivation test that compares the Node compatibility helper with Web Crypto output and verifies the upper-bound guard.
- Update administrator setup and security documentation.
- No D1 migration, table changes, data deletion, session-secret changes, or role-routing changes are included.

## Security qualification

100,000 PBKDF2 iterations is the current Cloudflare Workers platform ceiling, but it is below current OWASP PBKDF2 recommendations. This is a compatibility compromise, not a claim that 100,000 is an ideal long-term password-hashing cost. Use strong unique passwords, preserve rate limiting, and plan a move to a managed identity provider or a vetted memory-hard KDF when operationally feasible.

## Required production rollout

1. Wait for CI and review the pull request.
2. Merge the fix and confirm the new Cloudflare Pages Production deployment is successful.
3. Regenerate the administrator hash using the updated script in `docs/ADMIN_MODERATION_SETUP.md` (100,000 iterations).
4. Replace the Cloudflare Production secret `ADMIN_PASSWORD_HASH` with the newly generated hash. Do not share the password or hash in chat or GitHub.
5. Save the secret and trigger/retry a production deployment if Cloudflare requires it to refresh the Pages Function environment.
6. Test the configured administrator through the single `/login` page and confirm redirect to `/admin`.
7. Register a new regular user and confirm automatic session creation and redirect to `/dashboard`.
8. Test sign-out, sign-in again, reload persistence, incorrect-password 401, and rate-limit behavior.

## Explicitly not claimed

This report does not claim production authentication is fixed until the updated deployment and both real production login paths have been verified. Email verification, password reset delivery, and a complete user dashboard remain separate product work.
