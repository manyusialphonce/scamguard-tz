# SCAMGUARD TZ API

All routes are same-origin Cloudflare Pages Functions endpoints. Responses are JSON. Secrets are never returned.

## GET /api/health
Returns service and database readiness. HTTP 503 means D1 is not configured or cannot be reached.

## GET /api/config
Returns the public Cloudflare Turnstile site key:
```json
{ "turnstileSiteKey": "public-site-key-or-null" }
```
The site key is public configuration, not a secret.

## POST /api/analyze
Runs the shared deterministic URL or message analyzer. The public scanner performs URL and message analysis locally by default. It calls this endpoint only when the user explicitly opts into the Google Web Risk check. Submitted destinations are never fetched by SCAMGUARD.

Request:
```json
{ "type": "url", "value": "https://example.com", "externalLookup": false }
```

Set externalLookup to true only after the user explicitly consents to share the URL with Google Web Risk. This option is available for URL scans only. The provider checks the submitted URL against malware, social-engineering and unwanted-software threat lists; SCAMGUARD does not fetch the destination or follow redirects. URLs containing credentials or sensitive query parameter names are blocked from external sharing.

The response may include externalReputation with status flagged, checked, not_configured, unavailable or privacy_blocked. checked means no match was returned by the selected lists, not that the URL is safe. flagged includes provider threat types. Provider errors and rate limits never become a clean result.

Configure the Cloudflare Pages secret GOOGLE_WEB_RISK_API_KEY, the RATE_LIMIT KV binding and SCAN_RATE_LIMIT_SECRET to enable the integration. External lookups are limited to 10 per IP per hour. Without these settings, local analysis still works and the response explains why live lookup is unavailable.
`type` is `url` or `message`. URL input is limited to 2,048 characters; message input to 5,000. Results are heuristic indicators, not a reputation verdict. The current frontend scanner runs the same analyzer locally to avoid uploading the user's input.

Optional API rate limiting requires both a KV binding named `RATE_LIMIT` and the secret `SCAN_RATE_LIMIT_SECRET`.

## POST /api/reports
Creates a private pending report. Requires D1 binding `DB`, Turnstile site/secret configuration, and `REPORT_RATE_LIMIT_SECRET`.

Request:
```json
{
  "category": "mobile_money_payment",
  "channel": "sms",
  "description": "A caller claimed to represent a financial service and asked me to transfer money.",
  "region": "Dar es Salaam",
  "turnstileToken": "verified-widget-token",
  "website": ""
}
```
Allowed categories: `mobile_money_payment`, `phishing_website`, `impersonation`, `online_shopping`, `job_investment`, `other`.

Allowed channels: `sms`, `whatsapp`, `phone_call`, `social_media`, `website`, `email`, `other`.

Success returns HTTP 201 with a reference code and status `pending`. A report is never automatically published as a threat alert.

## GET /api/threats
Returns only published threat records. Supports `limit` (1–50), `offset` (0 or greater) and optional `category`.

An empty `items` array means there are no currently published alerts; it does not imply there are no scam attempts.

## Protected admin moderation

The moderator interface is available at `/admin` and `/admin/reports`. It uses the built-in cardless administrator authentication described in `docs/ADMIN_MODERATION_SETUP.md`; Cloudflare Access is not required.

### GET /api/admin/session
Returns whether the current administrator session is active. When authenticated, it also returns the CSRF token required for state-changing moderation requests.

### POST /api/admin/session
Disabled. Administrator sign-in is handled through the shared `POST /api/auth/login` endpoint. This route remains only for session inspection and revocation.

### DELETE /api/admin/session
Revokes the current session. Requires the session's `X-CSRF-Token` and a same-origin request.

### GET /api/admin/reports
Returns up to 100 reports awaiting review or already verified. Requires a valid administrator session.

### PATCH /api/admin/reports
Supports `reject`, `approve` and `publish` actions. Requires a valid administrator session, same-origin request and CSRF token. Approval creates a linked draft threat; publication is a separate explicit step. All transitions are conditional and audit logged.

Example rejection:
```json
{ "action": "reject", "reportId": "<report-id>" }
```

Example approval:
```json
{ "action": "approve", "reportId": "<report-id>", "title": "Reviewed warning title", "summary": "A factual public-facing summary without personal data.", "evidenceNote": "Optional internal note" }
```

Example publication:
```json
{ "action": "publish", "reportId": "<report-id>", "threatId": "<draft-threat-id>" }
```

## Public user accounts

General user authentication uses the existing identity tables from `migrations/0002_identity_learning.sql`. Do not rerun that migration when the tables are already present.

### POST /api/auth/register
Creates a regular `user` account and signs the new user in. Request fields: `displayName` (2–80 chars), `email`, and `password` (12–128 chars). The server assigns the role; clients cannot request moderator or administrator access. Registration is rate-limited.

### POST /api/auth/login
Single sign-in endpoint for all account types. The server compares the submitted email with the configured administrator identity; a match is verified against the administrator password hash and creates an eight-hour admin session. Otherwise, credentials are checked against the user account store and create a seven-day user session. The response includes the server-verified `role` and `redirectTo` (`/admin` or `/dashboard`). The browser cannot select or elevate a role. Incorrect credentials return a generic 401 response and login attempts are rate-limited.

### GET /api/auth/session
Returns the current authenticated role and its safe redirect destination. Administrator sessions are checked first; otherwise, the regular-user session and minimal public profile are returned. No session returns `authenticated: false`.

### DELETE /api/auth/logout
Revokes the current server-side session and clears the session cookie. Requires a same-origin request.

User and administrator sessions remain separate, with separate cookies, secrets, expiry and authorization checks. The unified login endpoint does not merge their privileges. Configure the `USER_SESSION_SECRET` Pages secret (at least 32 random bytes) before enabling user account endpoints.

Email verification and password reset delivery are not yet implemented. New accounts are explicitly returned with `emailVerified: false`; the application does not claim that an email address has been verified. Scan-history persistence, saved items, account profile/password management, learning progress, notification delivery and the remaining admin modules are also not implemented. The account workspace currently displays the real signed-in profile and clearly labels modules that are not yet available.