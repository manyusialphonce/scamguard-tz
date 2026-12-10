# Cardless administrator authentication and moderation

SCAMGUARD TZ uses a built-in password-based administrator session. It does not require Cloudflare Zero Trust, Cloudflare Access, a payment card, or a third-party identity provider.

## 1. Apply the D1 migration

Apply `migrations/0003_admin_sessions.sql` once to the existing `scamguard-tz-db` database, after migrations 0001 and 0002.

This migration only creates `admin_sessions` and `admin_login_attempts`. It does not delete, rename, or rewrite existing report, threat, user, or audit data. Do not rerun migrations 0001 or 0002.

## 2. Generate the administrator password hash

Use Python 3 on a trusted device (Termux with Python installed is suitable). This script prompts for the password without echoing it and prints only a PBKDF2-SHA256 hash. Choose a unique password of at least 12 characters.

```bash
python - <<'PY'
import base64, getpass, hashlib, secrets
password = getpass.getpass("New SCAMGUARD admin password: ")
confirm = getpass.getpass("Confirm password: ")
if password != confirm or len(password) < 12:
    raise SystemExit("Passwords must match and contain at least 12 characters.")
salt = secrets.token_bytes(16)
digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, 100000, dklen=32)
b64 = lambda value: base64.urlsafe_b64encode(value).decode().rstrip("=")
print("pbkdf2$100000$" + b64(salt) + "$" + b64(digest))
PY
```

Keep the printed hash private. Do not paste the password or hash into source code, GitHub, an issue, or chat.

Cloudflare Workers currently caps PBKDF2 at 100,000 iterations, including through `node:crypto`; the application uses this supported ceiling. This is a platform-constrained compromise, not the preferred long-term password-hashing configuration. Keep passwords unique and strong, retain strict rate limiting, and plan migration to a managed identity provider or a vetted memory-hard KDF implementation when the runtime supports it.

Generate a separate session-signing/rate-limit secret in Termux:

```bash
openssl rand -hex 32
```

## 3. Configure Cloudflare Pages Production variables

Open the `scamguard-tz` Pages project → Settings → Variables and Secrets → Production. Add:

| Name | Type | Value |
|---|---|---|
| `ADMIN_EMAIL` | Text | The exact administrator email address |
| `ADMIN_PASSWORD_HASH` | Secret | The PBKDF2 string printed by the script |
| `ADMIN_SESSION_SECRET` | Secret | The 64-character hex value from `openssl rand -hex 32` |

Do not add the plain-text password as a variable. Do not configure `CF_ACCESS_TEAM_DOMAIN`, `CF_ACCESS_AUD`, or Cloudflare Access for this implementation.

Save the settings and trigger a new Production deployment so Pages Functions receive the variables.

## 4. Sign in

Open `https://scamguard-tz.pages.dev/admin`. Sign in using the configured email and the original password. The password is never stored in the database; only its PBKDF2 hash is configured as a Pages secret.

Sessions:
- Use a cryptographically random opaque cookie marked HttpOnly, Secure and SameSite=Strict.
- Store only a SHA-256 hash of the session token in D1.
- Expire after 8 hours and can be revoked by signing out.
- Require a CSRF token for moderation mutations and validate the request Origin when present.
- Are invalidated if the configured administrator email changes.

Login throttling allows up to five failed attempts per IP in a 15-minute window. IP addresses are HMACed with `ADMIN_SESSION_SECRET`; raw IP addresses are not stored.

## 5. Moderation API

- `GET /api/admin/session`: returns the current session state and CSRF token.
- `POST /api/admin/session`: verifies the configured administrator credentials and creates a session.
- `DELETE /api/admin/session`: revokes the current session (requires `X-CSRF-Token`).
- `GET /api/admin/reports`: lists up to 100 oldest pending, under-review, or verified reports.
- `PATCH /api/admin/reports`: rejects, approves into a draft, or publishes an approved draft. Every mutation requires the active session, same-origin request and CSRF token.

Approval still creates a draft threat only. Publication remains a separate explicit action. Audit records are written with the moderation state transitions. Public threat alerts continue to expose published records only.

## 6. Verification checklist

1. Before configuring secrets and migration, the sign-in UI must not grant access; API requests must fail closed.
2. After applying the migration and configuring all three Production variables, an incorrect password returns 401.
3. The sixth failed login attempt in a 15-minute window is throttled with 429.
4. A valid administrator can sign in and reload the page without losing the session.
5. An unauthenticated request to `GET /api/admin/reports` returns 401.
6. A PATCH without a valid CSRF token or same-origin request is rejected.
7. Reject, approve-to-draft, and publish transitions retain their existing conditional D1 updates and audit logging.
8. Signing out revokes the session; reusing the old cookie must return 401.

The public scanner, report submission, Turnstile, D1 report records, and public threat feed do not depend on administrator sign-in and must remain unchanged.
