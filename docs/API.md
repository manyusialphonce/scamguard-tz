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
Runs the shared deterministic URL or message analyzer. Submitted URLs are parsed only; the destination is never fetched.

Request:
```json
{ "type": "url", "value": "https://example.com" }
```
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
Verifies the configured administrator email and PBKDF2 password hash, then issues an eight-hour Secure, HttpOnly, SameSite=Strict session cookie. Login attempts are rate-limited.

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

## Still not implemented

Public user registration, email verification, password reset, user-managed sessions, scan history, saved items, remaining admin modules (users, content, analytics and audit-log viewer), notification delivery and learning-progress endpoints are not implemented. The new moderation console covers community report moderation only; the wider platform admin console and general user account system are not implemented.