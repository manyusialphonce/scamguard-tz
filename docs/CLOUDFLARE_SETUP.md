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

## 6. Redeploy and verify
After bindings and variables are saved, trigger a new production deployment. Verify:
- `/api/health` returns HTTP 200 and `database: connected`.
- `/api/config` returns a non-null `turnstileSiteKey`.
- `/api/reports` rejects missing/invalid Turnstile tokens and accepts a valid verified submission.
- `/api/threats` returns an empty list until a moderator-approved threat is published.

## Important
The repository does not contain your Cloudflare database ID or secret values. The backend deliberately fails closed until the account resources are configured. Do not paste secret keys into chat or commit them to source control.
