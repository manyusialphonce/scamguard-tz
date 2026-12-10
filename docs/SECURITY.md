# Security notes

## Current scanner
- Submitted URLs are parsed locally; the analyzer must never visit or fetch a submitted destination.
- Never paste passwords, PINs, OTPs, recovery codes, or full financial identifiers.
- Risk scores are heuristic indicators, not proof of fraud or safety.
- Scanner results are not persisted unless a future user explicitly opts into scan history.

## Reporting API
- Report submissions require Cloudflare Turnstile verification.
- Reports are stored privately with status `pending`; submission does not publish a threat alert.
- The API validates category, channel, description length, origin and content type.
- The report rate-limit subject is an HMAC of the Cloudflare client IP using a server-side secret; raw IP addresses are not stored.
- The optional scanner API rate limit also requires a KV binding named `RATE_LIMIT` and secret `SCAN_RATE_LIMIT_SECRET`; without both, scanner API rate limiting is disabled.
- SQL statements use bound parameters.
- If D1 or required secrets are absent, report submission fails closed with a service-unavailable response.
- Keep `TURNSTILE_SECRET_KEY`, `REPORT_RATE_LIMIT_SECRET` and `SCAN_RATE_LIMIT_SECRET` in Cloudflare secrets, never in Git.

## Threat intelligence
- Public API output is restricted to records with `status = 'published'` and a non-null publication timestamp.
- User-submitted reports must be reviewed before being converted into public threat intelligence.
- Do not invent incidents, counts, trends or reputation claims.

## Not yet implemented
- User authentication, email verification and session management.
- Role-based authorization and admin moderation endpoints.
- Persistent scan history and saved items.
- Learning quiz attempts and progress.
- Complete audit-event capture for moderator actions.

Do not expose admin data or enable admin mutations until authentication, authorization and audit logging are implemented and tested.

## Deployment hardening
- Configure the D1 binding named `DB` and apply all SQL migrations before enabling reporting.
- Configure Turnstile site and secret keys plus `REPORT_RATE_LIMIT_SECRET`.
- Keep CSP narrow and review external script allowances.
- Review dependency vulnerabilities and update dependencies without using `npm audit fix --force`.
