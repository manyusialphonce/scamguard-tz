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

## Not yet available
Authentication, account registration, email verification, password reset, user scan history, saved items, admin moderation endpoints, notification delivery and learning-progress endpoints are not implemented yet. Database tables for the identity and learning domains are staged in migration 0002; tables alone do not constitute working features.
