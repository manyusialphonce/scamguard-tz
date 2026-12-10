# Cloudflare setup — SCAMGUARD TZ

This setup is required before the report submission API can accept real reports.

## 1. Create the D1 database
1. Open Cloudflare Dashboard → Workers & Pages → D1 SQL Database.
2. Create a database named `scamguard-tz-db`.
3. Copy its database ID. Do not publish or share account tokens.

## 2. Bind D1 to Pages
1. Open Workers & Pages → Pages → `scamguard-tz` → Settings → Bindings.
2. Add a D1 database binding.
3. Set the variable name to exactly `DB`.
4. Select `scamguard-tz-db`.
5. Save. The Wrangler configuration must also be updated with the exact database ID before relying on configuration-as-code deployments.

## 3. Apply the initial migration
Run the SQL in `migrations/0001_initial_schema.sql` against the new database using the D1 console or Wrangler migrations. Do not run it against another database.
Apply migrations in numeric order: `0001_initial_schema.sql`, then `0002_identity_learning.sql`. Together they create private reports, reviewed threat records, identity/session storage, user workspace and learning tables, rate-limit events and audit-log storage.

## 4. Configure Turnstile
1. Create a Cloudflare Turnstile widget for the production hostname `scamguard-tz.pages.dev`.
2. Add the site key as a Pages environment variable named `TURNSTILE_SITE_KEY`.
3. Add the secret key as a Pages secret named `TURNSTILE_SECRET_KEY`.

## 5. Configure report rate-limit secret
Create a cryptographically random secret with at least 32 random bytes and store it as a Pages secret named `REPORT_RATE_LIMIT_SECRET`. Do not commit it to GitHub or send it in chat.


## 6. Configure public user accounts
1. Confirm that `migrations/0002_identity_learning.sql` has already been applied to the same D1 database. It creates the `users`, `auth_sessions`, and `rate_limit_events` tables used by registration and login. Do not apply the migration again if these tables already exist.
2. Generate a separate secret locally, for example in Termux: `openssl rand -hex 32`.
3. Add it under Pages → `scamguard-tz` → Settings → Variables and Secrets → Production as a **Secret** named exactly `USER_SESSION_SECRET`.
4. Save the secret and trigger a production deployment so the Functions receive it.
5. Verify `/api/auth/session` returns `{ "authenticated": false }` when signed out, then test registration and login using a test account.

This secret is separate from `ADMIN_SESSION_SECRET`. Never reuse the administrator password hash or session secret for public users. Email verification and password-reset delivery are not yet enabled; new accounts are marked unverified.

## 7. Redeploy and verify
After bindings and variables are saved, trigger a new production deployment. Verify:
- `/api/health` returns HTTP 200 and `database: connected`.
- `/api/config` returns a non-null `turnstileSiteKey`.
- `/api/reports` rejects missing/invalid Turnstile tokens and accepts a valid verified submission.
- `/api/threats` returns an empty list until a moderator-approved threat is published.

## Important
The repository does not contain your Cloudflare database ID or secret values. The backend deliberately fails closed until the account resources are configured. Do not paste secret keys into chat or commit them to source control.

## 8. Enable optional Google Web Risk URL reputation checks
This is optional. Local URL analysis continues to work without it.

1. Create or select a Google Cloud project and enable the Web Risk API.
2. Create an API key and restrict it to the Web Risk API. Do not put it in frontend environment variables or commit it to Git.
3. Review Google Web Risk pricing and set a billing budget/alerts before enabling production usage. The Lookup API currently includes up to 100,000 calls per month at no charge; additional usage is billed according to Google's pricing.
4. In Cloudflare, add GOOGLE_WEB_RISK_API_KEY as a Secret for both Preview and Production environments where the feature should be tested or enabled.
5. Create a Cloudflare KV namespace and bind it to the Pages project using the binding name exactly RATE_LIMIT. If this binding already exists, reuse it.
6. Add SCAN_RATE_LIMIT_SECRET as a Cloudflare Pages Secret with at least 32 random bytes. Keep it separate from authentication and report secrets.
7. Redeploy the relevant environment. Test the scanner with the external lookup checkbox left off first; then explicitly enable it for a public, non-sensitive test URL.

The application enforces a separate limit of 10 external lookups per client IP per hour. If KV or the rate-limit secret is missing, it does not call Google. The browser never receives the API key.

**Privacy:** when the checkbox is selected, the complete URL is shared with Google Web Risk for threat-list matching. Do not submit private URLs, password-reset links, session-bearing links or URLs with personal information. The application blocks URLs containing credentials or sensitive query parameter names, but users must still inspect the URL before consenting.

Google Web Risk Lookup is a reputation-list check. It does not provide page HTML, prove the operator's identity, establish domain age, or provide a redirect chain. A no-match response is not a guarantee of safety.
