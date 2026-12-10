import { analyzeMessage, analyzeUrl } from "../../src/lib/analyze";

type Env = {
  RATE_LIMIT?: KVNamespace;
  SCAN_RATE_LIMIT_SECRET?: string;
};

const json = (data: unknown, status = 200) => Response.json(data, {
  status,
  headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" }
});

async function hashSubject(value: string, secret: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  const digest = await crypto.subtle.sign("HMAC", key, encoder.encode(value));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (!request.headers.get("content-type")?.toLowerCase().includes("application/json")) {
    return json({ error: "Expected application/json." }, 415);
  }
  const length = Number(request.headers.get("content-length") || 0);
  if (length > 7000) return json({ error: "Request is too large." }, 413);

  let body: { type?: unknown; value?: unknown };
  try {
    const raw = await request.text();
    if (raw.length > 7000) return json({ error: "Request is too large." }, 413);
    body = JSON.parse(raw) as { type?: unknown; value?: unknown };
  } catch {
    return json({ error: "Invalid JSON." }, 400);
  }

  if (body.type !== "url" && body.type !== "message") {
    return json({ error: "Analysis type must be url or message." }, 400);
  }
  if (typeof body.value !== "string" || !body.value.trim()) {
    return json({ error: "Analysis input is required." }, 400);
  }
  const maxLength = body.type === "url" ? 2048 : 5000;
  if (body.value.length > maxLength) return json({ error: "Analysis input is too long." }, 400);

  if (env.RATE_LIMIT && env.SCAN_RATE_LIMIT_SECRET) {
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    const subject = await hashSubject(ip, env.SCAN_RATE_LIMIT_SECRET);
    const bucket = new Date().toISOString().slice(0, 13);
    const key = `scan:${subject}:${bucket}`;
    const count = Number(await env.RATE_LIMIT.get(key) || 0);
    if (count >= 60) return json({ error: "Rate limit exceeded. Try again later." }, 429);
    await env.RATE_LIMIT.put(key, String(count + 1), { expirationTtl: 3600 });
  }

  const result = body.type === "url" ? analyzeUrl(body.value) : analyzeMessage(body.value);
  return json({
    ...result,
    analysisMode: "deterministic_heuristics",
    disclaimer: "Automated indicators only. No submitted URL was fetched and no live reputation feed was queried."
  });
};
