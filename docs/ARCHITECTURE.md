# SCAMGUARD TZ — Backend Architecture

## Decision
Preserve the existing React + TypeScript + Vite frontend and Cloudflare Pages deployment. Use Cloudflare Pages Functions for same-origin REST endpoints and Cloudflare D1 for relational persistence. Use KV only for short-lived rate-limit counters. Do not introduce a second hosting provider or a paid AI dependency for the core MVP.

## Runtime
- Frontend: React 18, TypeScript, Vite.
- API: Cloudflare Pages Functions under `functions/api`.
- Database: Cloudflare D1, accessed only through prepared statements.
- Abuse controls: Turnstile for anonymous report submissions; optional KV rate limiting as a secondary control.
- Migrations: ordered SQL files under `migrations/`.

## Data domains
1. Reports: anonymous submissions, private by default, status starts as `pending`.
2. Threat intelligence: only separately reviewed and published records can appear in public feeds. A user report is not automatically a verified threat.
3. Accounts and sessions: regular-user registration and login use PBKDF2 password hashes, hashed opaque server-managed session tokens, secure cookies, rate limits and server-assigned roles. Email verification and password reset delivery remain pending. Never trust client-provided role values.
4. Learning: curated lessons, quiz questions, attempts and progress.
5. Administration: moderator actions and append-only audit events.

## Security invariants
- Never fetch a user-submitted URL from the server. URL analysis must remain parser/rule based unless a separately isolated, SSRF-hardened reputation integration is designed.
- Never collect OTPs, PINs, passwords or full payment credentials in reports.
- Use parameterized SQL statements; validate every field server-side.
- Reports are private and pending by default. Public threat endpoints must query only published/approved records.
- Public navigation may expose sign-in and registration entry points. User workspace routes require a valid regular-user session; admin routes require a separate administrator session.
- Enforce authorization on the server for every private API: require a valid server-managed session; require an explicit admin role for admin operations; return 401 for unauthenticated requests and 403 for authenticated non-admin users. Hiding links or client-side route guards are not security controls.
- Do not expose admin endpoints until authentication, authorization and audit logging are implemented.
- Do not store raw client IP addresses. Apply privacy-conscious abuse controls.
- Return generic errors to clients; log only safe operational metadata.
- No fabricated threat data, scan history, user counts or analytics.

## Public and private navigation
- Public visitors see only public modules in the header, sidebar and footer.
- Account navigation is rendered only after a valid authenticated session is established.
- Administration navigation is rendered only after the server confirms an admin role; never trust a role stored in browser state or supplied by the client.
- `/dashboard/*` routes verify the regular-user session with the server. `/admin/*` routes verify the independent administrator session. Client-side route state is not authorization.

## Delivery phases
- Phase 0: audit and architecture (this document).
- Phase 1: D1 schema, health/readiness checks and public report submission with abuse controls.
- Phase 2: verified threat publishing and public threat feed.
- Phase 3a: regular-user registration, login, sessions and account shell (implemented; email verification and recovery remain pending).\n- Phase 3b: email verification, password reset, account recovery and private user data APIs.
- Phase 4: admin moderation, role-based access, audit logs and analytics.
- Phase 5: learning modules, quizzes and persistent progress.
- Phase 6: external threat-feed integrations, monitoring and production hardening.

## Deployment dependency
A D1 database must be created in the Cloudflare account and bound to the Pages project as `DB`. Secrets for Turnstile must be configured as runtime secrets. Repository code alone cannot create these account resources. Until the binding and secrets exist, report submission must fail closed and clearly explain that the service is not configured.
