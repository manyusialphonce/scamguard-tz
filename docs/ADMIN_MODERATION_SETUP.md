# Secure admin moderation setup

This release adds a protected report moderation console and server-side API. Both are protected by Cloudflare Access JWT verification and an explicit email allowlist. General user account registration and dashboard features remain out of scope.

## 1. Configure Cloudflare Access

1. In Cloudflare Zero Trust, create an Access self-hosted application for `scamguard-tz.pages.dev`.
2. Protect both `/admin*` and `/api/admin/*` on the production hostname. If the Access UI requires separate path applications, create one for each path pattern and apply the same named-administrator Allow policy. Do not protect the public site.
3. Add an Allow policy limited to the named administrator email addresses. Do not use a public `Everyone` policy.
4. Keep the Access application enabled for the production hostname. The API independently verifies the `Cf-Access-Jwt-Assertion` signature, issuer, audience, not-before/expiry claims and administrator email allowlist; the edge policy is an additional layer.
5. Do not share Access service tokens or administrator credentials in chat or Git.

## 2. Configure Pages Production variables

Set these non-secret variables on the `scamguard-tz` Pages project:

| Name | Value |
|---|---|
| `CF_ACCESS_TEAM_DOMAIN` | Your Cloudflare Access team hostname, e.g. `your-team.cloudflareaccess.com` (hostname only) |
| `CF_ACCESS_AUD` | The Access application's AUD tag |
| `ADMIN_EMAILS` | Comma-separated exact administrator email addresses |

`ADMIN_EMAILS` is an authorization allowlist, not a replacement for the Access policy. Keep it as narrow as possible. These variables must match the production Access application.

After saving, trigger a new Production deployment.

## 3. Moderation API

All routes require a valid Cloudflare Access JWT and an email present in `ADMIN_EMAILS`. Requests without a valid token return HTTP 401. The API never trusts a role supplied by the browser.

### `GET /api/admin/reports`

Returns up to 100 oldest reports in `pending`, `under_review` or `verified` states. Report descriptions contain user-submitted content; treat them as untrusted input and do not render them as HTML.

### `PATCH /api/admin/reports` — reject

```json
{ "action": "reject", "reportId": "<report-id>" }
```

### `PATCH /api/admin/reports` — approve into a draft threat

```json
{
  "action": "approve",
  "reportId": "<report-id>",
  "title": "A concise reviewed warning title",
  "summary": "A factual public-facing summary that does not expose personal data.",
  "evidenceNote": "Optional internal review note"
}
```

Approval changes the report to `verified` and creates a linked `draft` threat record. It does not publish it.

### `PATCH /api/admin/reports` — publish an approved draft

```json
{ "action": "publish", "reportId": "<report-id>", "threatId": "<threat-id>" }
```

Publishing is allowed only when the report is `verified`, the draft is linked to that report, and the threat is still a draft. The public `/api/threats` endpoint then exposes it.

## 4. Audit and safety properties

- Every action is guarded server-side by verified Access JWT and email allowlist.
- State transitions are conditional, preventing a stale moderator request from overwriting a report that has already been reviewed.
- Approval creates a draft; publication is a separate explicit action.
- Approval and publication audit events are written in the same D1 batch as their state transition.
- User-submitted report text is never automatically copied into the public threat title or summary; the moderator must write reviewed public copy.
- The API stores the Access email in audit metadata. It does not require a `users` account row.
- The moderation UI is available at `/admin` and `/admin/reports`; keep both page and API paths behind Access. The wider admin modules, user registration, dashboard and general account/session system are not implemented.

## 5. Verification checklist

1. Without Access authentication, `/admin` requires Access login and `GET /api/admin/reports` returns 401.
2. An authenticated email not in `ADMIN_EMAILS` returns 401.
3. An allowlisted administrator can open `/admin/reports` and list pending reports.
4. Rejecting a pending report changes its status to `rejected` and writes an audit event.
5. Approving a pending report creates a linked `draft` threat and changes report status to `verified`.
6. A draft cannot be published unless linked to a verified report.
7. After publishing, `/api/threats` returns the reviewed record.
8. Replaying a completed state transition returns 409 rather than duplicating or overwriting it.

Do not apply database migrations for this feature; it uses the existing report, threat-intelligence and audit-log tables.