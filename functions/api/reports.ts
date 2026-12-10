interface D1RunResult {
  success: boolean;
  meta?: { changes?: number };
}
interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  run(): Promise<D1RunResult>;
}
interface D1Database {
  prepare(query: string): D1Statement;
}
type Env = {
  DB?: D1Database;
  TURNSTILE_SECRET_KEY?: string;
  REPORT_RATE_LIMIT_SECRET?: string;
};

const json = (data: unknown, status = 200) => Response.json(data, {
  status,
  headers: {
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer"
  }
});

const categories = new Set([
  "mobile_money_payment", "phishing_website", "impersonation",
  "online_shopping", "job_investment", "other"
]);
const channels = new Set([
  "sms", "whatsapp", "phone_call", "social_media",
  "website", "email", "other"
]);

async function verifyTurnstile(token: string, secret: string, ip: string, expectedHostname: string): Promise<boolean> {
  const form = new FormData();
  form.set("secret", secret);
  form.set("response", token);
  if (ip && ip !== "unknown") form.set("remoteip", ip);
  const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    body: form
  });
  if (!response.ok) return false;
  const result = await response.json() as { success?: boolean; hostname?: string };
  return result.success === true && result.hostname === expectedHostname;
}

async function hashIp(ip: string, secret: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  const digest = await crypto.subtle.sign("HMAC", key, encoder.encode(ip));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

export const onRequestPost = async ({ request, env }: { request: Request; env: Env }) => {
  if (!env.DB || !env.TURNSTILE_SECRET_KEY || !env.REPORT_RATE_LIMIT_SECRET) {
    return json({ error: "Secure reporting is not configured yet. Please try again later." }, 503);
  }

  const origin = request.headers.get("Origin");
  if (origin && origin !== new URL(request.url).origin) {
    return json({ error: "Request origin is not allowed." }, 403);
  }
  if (!request.headers.get("content-type")?.toLowerCase().includes("application/json")) {
    return json({ error: "Expected application/json." }, 415);
  }
  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > 8000) return json({ error: "Request is too large." }, 413);

  let body: Record<string, unknown>;
  try {
    const raw = await request.text();
    if (raw.length > 8000) return json({ error: "Request is too large." }, 413);
    body = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return json({ error: "Invalid JSON." }, 400);
  }

  // Honeypot field: bots that fill this field are silently rejected.
  if (typeof body.website === "string" && body.website.trim()) {
    return json({ error: "Unable to process this submission." }, 400);
  }

  const category = typeof body.category === "string" ? body.category : "";
  const channel = typeof body.channel === "string" ? body.channel : "";
  const description = typeof body.description === "string" ? body.description.trim() : "";
  const region = typeof body.region === "string" ? body.region.trim().slice(0, 80) : null;
  const token = typeof body.turnstileToken === "string" ? body.turnstileToken : "";

  if (!categories.has(category) || !channels.has(channel)) {
    return json({ error: "Select a valid report category and channel." }, 400);
  }
  if (description.length < 20 || description.length > 4000) {
    return json({ error: "Description must contain between 20 and 4,000 characters." }, 400);
  }
  if (!token || token.length > 2048) return json({ error: "Complete the anti-abuse verification." }, 400);

  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  try {
    const verified = await verifyTurnstile(token, env.TURNSTILE_SECRET_KEY, ip, new URL(request.url).hostname);
    if (!verified) return json({ error: "Verification failed. Please try again." }, 400);

    const subjectHash = await hashIp(ip, env.REPORT_RATE_LIMIT_SECRET);
    const rateLimit = await env.DB.prepare(
      "INSERT INTO rate_limit_events (id, scope, subject_hash) " +
      "SELECT ?, 'report_submit', ? WHERE " +
      "(SELECT COUNT(*) FROM rate_limit_events WHERE scope = 'report_submit' " +
      "AND subject_hash = ? AND julianday(created_at) >= julianday('now', '-1 hour')) < 5"
    ).bind(crypto.randomUUID(), subjectHash, subjectHash).run();

    if (!rateLimit.success) return json({ error: "Unable to accept the report right now." }, 503);
    if ((rateLimit.meta?.changes || 0) === 0) {
      return json({ error: "Report limit reached. Please try again later." }, 429);
    }

    const id = crypto.randomUUID();
    const referenceCode = `SGTZ-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    const insert = await env.DB.prepare(
      "INSERT INTO scam_reports (id, reference_code, category, channel, description, region) " +
      "VALUES (?, ?, ?, ?, ?, ?)"
    ).bind(id, referenceCode, category, channel, description, region || null).run();

    if (!insert.success) return json({ error: "The report could not be saved. Please try again." }, 500);

    // Keep the abuse-control table bounded without storing raw IP addresses.
    await env.DB.prepare(
      "DELETE FROM rate_limit_events WHERE julianday(created_at) < julianday('now', '-2 days')"
    ).run();

    return json({
      success: true,
      referenceCode,
      status: "pending",
      message: "Your report was received for review. It is not a public threat alert."
    }, 201);
  } catch {
    return json({ error: "The reporting service is temporarily unavailable." }, 503);
  }
};
