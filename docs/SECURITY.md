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
- Keep `TURNSTILE_SECRET_KEY`, `REPORT_RATE_LIMIT_SECRET`, `SCAN_RATE_LIMIT_SECRET`, `ADMIN_PASSWORD_HASH`, `ADMIN_SESSION_SECRET`, and `USER_SESSION_SECRET` in Cloudflare secrets, never in Git.

## Administrator authentication and moderation
- The admin API requires a password-authenticated, revocable D1 session; the browser cannot grant itself an administrator role.
- Passwords are verified with PBKDF2-HMAC-SHA256 at 100,000 iterations, the current Cloudflare Workers runtime ceiling; only the derived hash is configured as a secret. This is a platform-constrained compromise below current OWASP PBKDF2 recommendations. Strong unique passwords and strict rate limits are required; plan migration to a managed identity provider or a vetted memory-hard KDF when feasible. The plaintext password is not stored.
- Session cookies are Secure, HttpOnly and SameSite=Strict. Only a SHA-256 hash of the random session token is stored in D1.
- Sessions expire after eight hours and are revoked on sign-out. Changing the configured administrator email invalidates existing sessions.
- Mutating requests require a CSRF token and same-origin validation.
- Failed sign-ins are rate-limited to five attempts per client IP in a 15-minute window. The IP is HMACed; the raw IP is not persisted.
- Moderation transitions are conditional and audit logged. Approval creates a draft; publishing is a separate action.
- Admin endpoints fail closed when D1 or required authentication secrets are unavailable.

## Public user authentication
- Public registration always assigns the `user` role server-side; request bodies cannot choose a role.
- Passwords are hashed with PBKDF2-HMAC-SHA256 at 100,000 iterations, the current Cloudflare Workers runtime ceiling; this is a platform-constrained compromise below current OWASP recommendations. Strong unique passwords and strict rate limits are required, with a future migration to a managed identity provider or vetted memory-hard KDF planned. Plaintext passwords are never persisted.
- User session cookies are Secure, HttpOnly and SameSite=Lax. Only SHA-256 hashes of opaque random tokens are stored in D1. Sessions expire after seven days and are revoked on sign-out.
- Registration and login have server-side per-IP rate limits. Client IP addresses are HMACed with `USER_SESSION_SECRET`; raw addresses are not stored.
- User sessions use a distinct cookie and secret from administrator sessions. The shared sign-in endpoint selects the authentication verifier using the configured administrator email; the server never trusts a client-supplied role. User registration always creates only `user` accounts.
- Mutating account endpoints enforce same-origin validation. Future private user APIs must independently enforce the authenticated user ID on the server.
- Email verification and password reset are not implemented. New accounts remain marked unverified; do not describe them as verified or rely on unverified email for account recovery.

## Threat intelligence
- Public API output is restricted to records with `status = 'published'` and a non-null publication timestamp.
- User-submitted reports must be reviewed before being converted into public threat intelligence.
- Do not invent incidents, counts, trends or reputation claims.

## External URL reputation lookup
- Google Web Risk Lookup is an optional, explicit opt-in for URL scans. The checkbox is unchecked by default.
- When selected, the URL is sent to Google's uris.search endpoint for matching against malware, social-engineering and unwanted-software lists. The SCAMGUARD server does not fetch the submitted destination, follow redirects, or retrieve page HTML.
- Do not submit private URLs or URLs containing credentials, session identifiers, tokens, OTPs, PINs, passwords or other sensitive query parameters. The server blocks external lookup when URL credentials or sensitive query-key names are detected; local analysis still runs.
- Google Web Risk API credentials must be stored only as the Cloudflare Pages secret GOOGLE_WEB_RISK_API_KEY. Never expose the key in browser code, API responses, logs, or Git.
- External lookups require the RATE_LIMIT KV binding and SCAN_RATE_LIMIT_SECRET; a separate limit of 10 external lookups per IP per hour is enforced in addition to the general scanner limit. Without these resources, external lookups fail closed and local analysis remains available.
- A threat-list match is evidence that Google currently lists the URL for a specified threat type. A no-match response is not a safety certification and may not cover newly created or unlisted threats. Provider outages are reported as unavailable, never as clean.
- Provider results are not persisted. The provider's response expiry is surfaced when available; no long-lived reputation cache is maintained.
- The integration does not establish page contents, redirects, domain registration age, domain ownership, or current website availability. Those require separate, reviewed data sources and explicit privacy controls.

## Remaining security work
- General user registration, email verification, password reset, user-managed sessions and account recovery are not implemented.
- Add security tests for the full admin sign-in/session lifecycle before production release.
- Review session cleanup and rate-limit retention as operational usage grows.

## Deployment hardening
- Configure the D1 binding named `DB` and apply all SQL migrations before enabling reporting or admin moderation.
- Configure Turnstile site and secret keys plus `REPORT_RATE_LIMIT_SECRET`.
- Configure `ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH` and `ADMIN_SESSION_SECRET` as described in [admin setup](ADMIN_MODERATION_SETUP.md).
- Keep CSP narrow and review external script allowances.
- Review dependency vulnerabilities and update dependencies without using `npm audit fix --force`.
