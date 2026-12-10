# Security notes
- Submitted URLs are parsed locally; the analyzer never visits the submitted destination. Do not add fetch() to user-provided URLs.
- Never paste passwords, PINs, OTPs, recovery codes, or full financial identifiers.
- The current UI performs analysis locally. The optional Pages API validates bounded JSON input.
- API rate limiting is best-effort only when a KV namespace binding named RATE_LIMIT is configured. Configure this before public API use.
- Heuristics can produce false positives and false negatives. A low score is not a safety guarantee.
- Community reports, user accounts, and admin moderation are not enabled in this MVP. They require persistent storage, authentication, moderation, privacy controls, and abuse handling.
- Review CSP and external font usage before strict production hardening.
