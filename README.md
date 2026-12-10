# SCAMGUARD TZ
### Think before you click. Stay one step ahead.

SCAMGUARD TZ is an independent, Tanzania-focused digital-safety platform for inspecting suspicious links and messages, submitting scam reports for review, viewing reviewed public threat notices, and learning safer online habits.

> **Important:** Scanner scores are heuristic indicators, not proof that a link or message is safe or malicious. Never share passwords, PINs, OTPs, recovery codes or full financial identifiers.

## Current capabilities
- URL and scam-message analysis using deterministic local rules.
- URL inspection never fetches the submitted destination.
- Route-based responsive frontend.
- Cloudflare Pages Functions REST API.
- D1 schema for private scam reports, reviewed threat intelligence, and revocable admin sessions.
- Report submission API with Turnstile verification and server-side validation (requires Cloudflare resources to be configured).
- Public threat API returns only reviewed/published records.
- Cardless administrator sign-in and protected community-report moderation (requires the admin migration and Pages secrets).
- API readiness endpoint reports whether D1 is connected.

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

For administrator moderation, additionally apply `migrations/0003_admin_sessions.sql` once to the same D1 database and configure `ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH`, and `ADMIN_SESSION_SECRET` as described in [admin setup](docs/ADMIN_MODERATION_SETUP.md). Migration 0002 is the separate identity/learning schema and should not be rerun if already applied.

Do not put secret values in GitHub or source code.

## API routes
| Route | Method | Purpose |
|---|---|---|
| `/api/health` | GET | API and D1 readiness |
| `/api/config` | GET | Public Turnstile site-key configuration |
| `/api/reports` | POST | Submit a private pending scam report |
| `/api/threats` | GET | Read reviewed and published threat notices |
| `/api/analyze` | POST | Same deterministic heuristic rules as the frontend scanner |

## Product status
This is an actively developed MVP. General user authentication, email verification, persistent user dashboards, learning quizzes/progress, and full localization are not yet complete. The report moderation console now has its own administrator authentication; see [admin setup](docs/ADMIN_MODERATION_SETUP.md). The report moderation console is available at `/admin` with server-side administrator authentication. General user dashboards and the remaining admin modules are not implemented. Hiding navigation is only a UI safeguard, not a substitute for server-side authorization. Do not represent the platform as an official government, bank, telecom or law-enforcement service.

## Security
See [API reference](docs/API.md), [Security notes](docs/SECURITY.md), [Backend architecture](docs/ARCHITECTURE.md), [Cloudflare setup](docs/CLOUDFLARE_SETUP.md), and [Audit report](docs/AUDIT-2026-12-10.md).
