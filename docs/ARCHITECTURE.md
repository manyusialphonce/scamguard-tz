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
3. Accounts and sessions: later phase; use secure server-managed sessions, password hashing, email verification and role-based authorization. Never trust client-provided role values.
4. Learning: curated lessons, quiz questions, attempts and progress.
5. Administration: moderator actions and append-only audit events.

## Security invariants
- Never fetch a user-submitted URL from the server. URL analysis must remain parser/rule based unless a separately isolated, SSRF-hardened reputation integration is designed.
- Never collect OTPs, PINs, passwords or full payment credentials in reports.
- Use parameterized SQL statements; validate every field server-side.
- Reports are private and pending by default. Public threat endpoints must query only published/approved records.
- Public navigation must never expose account or administration links. Dashboard and admin route shells remain inaccessible until authentication and role-based authorization are implemented.
- Enforce authorization on the server for every private API: require a valid server-managed session; require an explicit admin role for admin operations; return 401 for unauthenticated requests and 403 for authenticated non-admin users. Hiding links or client-side route guards are not security controls.
- Do not expose admin endpoints until authentication, authorization and audit logging are implemented.
- Do not store raw client IP addresses. Apply privacy-conscious abuse controls.
- Return generic errors to clients; log only safe operational metadata.
- No fabricated threat data, scan history, user counts or analytics.

## Public and private navigation
- Public visitors see only public modules in the header, sidebar and footer.
- Account navigation is rendered only after a valid authenticated session is established.
- Administration navigation is rendered only after the server confirms an admin role; never trust a role stored in browser state or supplied by the client.
- Until the authentication and authorization phase is complete, `/dashboard/*` and `/admin/*` routes display an access-required state and must not expose private records or administrative controls.

## Delivery phases
- Phase 0: audit and architecture (this document).
- Phase 1: D1 schema, health/readiness checks and public report submission with abuse controls.
- Phase 2: verified threat publishing and public threat feed.
- Phase 3: authentication, email verification, sessions and user workspace.
- Phase 4: admin moderation, role-based access, audit logs and analytics.
- Phase 5: learning modules, quizzes and persistent progress.
- Phase 6: external threat-feed integrations, monitoring and production hardening.

## Deployment dependency
A D1 database must be created in the Cloudflare account and bound to the Pages project as `DB`. Secrets for Turnstile must be configured as runtime secrets. Repository code alone cannot create these account resources. Until the binding and secrets exist, report submission must fail closed and clearly explain that the service is not configured.
