type Env = { TURNSTILE_SITE_KEY?: string };

export const onRequestGet = ({ env }: { env: Env }) => Response.json(
  { turnstileSiteKey: env.TURNSTILE_SITE_KEY || null },
  { headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } }
);
