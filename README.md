# SCAMGUARD TZ
### Think before you click. Stay one step ahead.

SCAMGUARD TZ is a Tanzania-focused digital safety MVP that helps people assess suspicious links and scam messages, learn common fraud patterns, and report emerging threats responsibly.

> **Important:** Results are automated risk indicators, not proof that a link or message is safe or malicious. Never share passwords, PINs, OTPs, full card numbers, or private account details.

## MVP capabilities
- URL risk inspection without visiting or fetching submitted URLs (SSRF-safe by design).
- Scam-message analysis using transparent, deterministic indicators.
- Swahili and English interface, responsive mobile-first UI.
- Local educational guidance for common Tanzania-relevant scam patterns.
- Cloudflare Pages Functions API with strict input limits, security headers and basic abuse throttling.
- No paid AI dependency and no secrets required for the core MVP.

## Stack
- React + TypeScript + Vite
- Tailwind CSS
- Cloudflare Pages + Pages Functions (Workers runtime)
- Vitest + ESLint
- Optional Supabase integration is intentionally not required for core scanning.

## Run locally
```bash
npm install
npm run dev
```

## Test and build
```bash
npm test
npm run lint
npm run build
```

## Deploy to Cloudflare Pages (Free)
1. Import this GitHub repository in Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git.
2. Select `main` branch.
3. Build command: `npm run build`
4. Build output directory: `dist`
5. Framework preset: Vite (or None).
6. Deploy. No environment variables are required for core functionality.

Cloudflare Pages Free currently allows up to 500 builds/month; Pages Functions use Workers Free limits (100,000 requests/day, 10 ms CPU per invocation). Check current provider limits before production launch.

## Security model
- URL scanning parses the URL locally and never makes outbound requests to the submitted destination.
- The API accepts only JSON, limits payload sizes, validates fields, and returns generic errors.
- Detection is heuristic and explainable; it does not claim real-time reputation intelligence.
- Do not submit sensitive personal data. Community reporting, accounts, and admin moderation require a separately configured and security-reviewed data service before public launch.

## Project status
MVP implementation. Do not represent this tool as an official government, bank, telecom, or law-enforcement service.
