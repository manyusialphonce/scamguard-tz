# SCAMGUARD TZ
### Think before you click. Stay one step ahead.

SCAMGUARD TZ is an independent, Tanzania-focused digital-safety platform for inspecting suspicious links and messages, submitting scam reports for review, viewing reviewed public threat notices, and learning safer online habits.

> **Important:** Scanner scores are heuristic indicators, not proof that a link or message is safe or malicious. Never share passwords, PINs, OTPs, recovery codes or full financial identifiers.

## Current capabilities
- URL and scam-message analysis using deterministic local rules.
- Optional, explicit-consent Google Web Risk URL reputation checks; provider credentials remain server-side and external lookups fail closed without rate-limit controls.
- URL inspection never fetches the submitted destination.
- Route-based responsive frontend.
- Cloudflare Pages Functions REST API.
- D1 schema for private scam reports, reviewed threat intelligence, and revocable admin sessions.
- Report submission API with Turnstile verification and server-side validation (requires Cloudflare resources to be configured).
- Public threat API returns only reviewed/published records.
- A single role-aware sign-in page for administrators and regular users; server-verified role-based redirects and protected community-report moderation.\n- Public user registration, sign-in, server-managed sessions and a basic personal account workspace (requires the existing identity schema and `USER_SESSION_SECRET`).
- API readiness endpoint reports whether D1 is connected.

See [Google Web Risk setup and privacy controls](docs/CLOUDFLARE_SETUP.md#8-enable-optional-google-web-risk-url-reputation-checks) before enabling external lookups.

## Technology
- React 18, TypeScript, Vite
- Cloudflare Pages + Pages Functions
- Cloudflare D1 (relational persistence)
- Cloudflare Turnstile (report abuse prevention)
- Optional Cloudflare KV can be added for additional edge rate limiting
- Vitest and ESLint

## Local development
```bash
npm install
npm run dev
```

## Verification
```bash
npm test
npm run lint
npm run build
```

## Cloudflare deployment
The Pages project uses:
- Build command: `npm run build`
- Build output directory: `dist`
- Production domain: `scamguard-tz.pages.dev`

Before report submission can work in production, follow [Cloudflare setup](docs/CLOUDFLARE_SETUP.md):
1. Create D1 database `scamguard-tz-db`.
2. Bind it to Pages using variable name `DB` and add its database ID to the Wrangler configuration.
3. Apply `migrations/0001_initial_schema.sql` once.
4. Configure `TURNSTILE_SITE_KEY` as a Pages variable.
5. Configure `TURNSTILE_SECRET_KEY` and `REPORT_RATE_LIMIT_SECRET` as Pages secrets.
6. Redeploy and verify `/api/health` and report submission.

The existing identity schema from `migrations/0002_identity_learning.sql` supports public user accounts. It has already been applied in the production database; do not rerun it. Configure `USER_SESSION_SECRET` as a Cloudflare Pages Production secret (generate with `openssl rand -hex 32`) before enabling `/register` and `/login`. Email verification and password-reset email delivery are not implemented yet; new accounts remain explicitly unverified.\n\nFor administrator moderation, additionally apply `migrations/0003_admin_sessions.sql` once to the same D1 database and configure `ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH`, and `ADMIN_SESSION_SECRET` as described in [admin setup](docs/ADMIN_MODERATION_SETUP.md). Migration 0002 is the separate identity/learning schema and should not be rerun if already applied.

Do not put secret values in GitHub or source code.

## API routes
| Route | Method | Purpose |
|---|---|---|
| `/api/health` | GET | API and D1 readiness |
| `/api/config` | GET | Public Turnstile site-key configuration |
| `/api/reports` | POST | Submit a private pending scam report |
| `/api/threats` | GET | Read reviewed and published threat notices |
| `/api/analyze` | POST | Same deterministic heuristic rules as the frontend scanner |\n| `/api/auth/register` | POST | Create a regular user account and session |\n| `/api/auth/login` | POST | Authenticate an administrator or regular user and return the server-verified role and redirect destination |\n| `/api/auth/session` | GET | Check the current user session |\n| `/api/auth/logout` | DELETE | Revoke the current user session |

## Product status
This is an actively developed MVP. Public registration and login now create secure regular-user sessions, and the account page displays the authenticated profile. Email verification, password reset, persistent scan history, saved items, learning quizzes/progress, full localization, and the remaining admin modules are not yet complete. The report moderation console uses the same sign-in page as regular users; the server routes authenticated administrators to `/admin` and regular users to `/dashboard`. See [admin setup](docs/ADMIN_MODERATION_SETUP.md). The report moderation console is available at `/admin` with server-side administrator authentication. General user dashboards and the remaining admin modules are not implemented. Hiding navigation is only a UI safeguard, not a substitute for server-side authorization. Do not represent the platform as an official government, bank, telecom or law-enforcement service.

## Security
See [API reference](docs/API.md), [Security notes](docs/SECURITY.md), [Backend architecture](docs/ARCHITECTURE.md), [Cloudflare setup](docs/CLOUDFLARE_SETUP.md), [Audit report](docs/AUDIT-2026-12-10.md), and the [authentication runtime fix and rollout checklist](docs/AUTHENTICATION-RUNTIME-FIX-2026-12-10.md).
