interface D1Result {
  success: boolean;
  meta?: { changes?: number };
}
interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T>(): Promise<T | null>;
  all<T>(): Promise<{ success: boolean; results?: T[] }>;
  run(): Promise<D1Result>;
}
interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch(statements: D1PreparedStatement[]): Promise<D1Result[]>;
}
type Env = {
  DB?: D1Database;
  CF_ACCESS_TEAM_DOMAIN?: string;
  CF_ACCESS_AUD?: string;
  ADMIN_EMAILS?: string;
};

type AccessClaims = {
  aud?: string[];
  exp?: number;
  nbf?: number;
  iss?: string;
  email?: string;
  sub?: string;
};

type ReportRow = {
  id: string;
  reference_code: string;
  category: string;
  channel: string;
  description: string;
  region: string | null;
  status: string;
  created_at: string;
  published_threat_id: string | null;
  published_threat_status: string | null;
};

const json = (data: unknown, status = 200) => Response.json(data, {
  status,
  headers: {
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer"
  }
});

function decodeBase64Url(value: string): Uint8Array {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "="));
  return Uint8Array.from(binary, char => char.charCodeAt(0));
}

function decodeSegment<T>(segment: string): T {
  return JSON.parse(new TextDecoder().decode(decodeBase64Url(segment))) as T;
}

async function verifyAccessToken(request: Request, env: Env): Promise<string | null> {
  const teamDomain = env.CF_ACCESS_TEAM_DOMAIN?.trim().replace(/^https:\/\//, "").replace(/\/$/, "");
  const audience = env.CF_ACCESS_AUD?.trim();
  const allowedEmails = new Set((env.ADMIN_EMAILS || "").split(",").map(value => value.trim().toLowerCase()).filter(Boolean));
  if (!teamDomain || !/^[a-z0-9.-]+$/.test(teamDomain) || !audience || allowedEmails.size === 0) return null;

  const token = request.headers.get("Cf-Access-Jwt-Assertion");
  if (!token || token.length > 12000) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;

  try {
    const header = decodeSegment<{ alg?: string; kid?: string }>(parts[0]);
    const claims = decodeSegment<AccessClaims>(parts[1]);
    const issuer = `https://${teamDomain}`;
    if (header.alg !== "RS256" || !header.kid || claims.iss !== issuer) return null;
    if (!Array.isArray(claims.aud) || !claims.aud.includes(audience)) return null;
    const now = Math.floor(Date.now() / 1000);
    if (typeof claims.exp !== "number" || claims.exp <= now) return null;
    if (typeof claims.nbf === "number" && claims.nbf > now + 60) return null;
    if (!claims.email || !allowedEmails.has(claims.email.toLowerCase())) return null;

    const response = await fetch(`https://${teamDomain}/cdn-cgi/access/certs`, {
      headers: { Accept: "application/json" },
      cf: { cacheTtl: 300, cacheEverything: true }
    } as RequestInit);
    if (!response.ok) return null;
    const jwks = await response.json() as { keys?: JsonWebKey[] };
    const jwk = jwks.keys?.find(key => (key as JsonWebKey & { kid?: string }).kid === header.kid);
    if (!jwk) return null;

    const publicKey = await crypto.subtle.importKey(
      "jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]
    );
    const signingInput = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
    const signature = decodeBase64Url(parts[2]);
    const valid = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", publicKey, signature, signingInput);
    return valid ? claims.email.toLowerCase() : null;
  } catch {
    return null;
  }
}

function isValidText(value: unknown, min: number, max: number): value is string {
  return typeof value === "string" && value.trim().length >= min && value.trim().length <= max;
}

export const onRequestGet = async ({ request, env }: { request: Request; env: Env }) => {
  if (!env.DB) return json({ error: "Moderation service is unavailable." }, 503);
  const actor = await verifyAccessToken(request, env);
  if (!actor) return json({ error: "Administrator authentication is required." }, 401);

  try {
    const result = await env.DB.prepare(
      "SELECT r.id, r.reference_code, r.category, r.channel, r.description, r.region, r.status, r.created_at, " +
      "r.published_threat_id, t.status AS published_threat_status " +
      "FROM scam_reports r LEFT JOIN threat_intelligence t ON t.id = r.published_threat_id " +
      "WHERE r.status IN ('pending', 'under_review', 'verified') " +
      "ORDER BY r.created_at ASC LIMIT 100"
    ).all<ReportRow>();
    if (!result.success) return json({ error: "Reports could not be loaded." }, 503);
    return json({ items: result.results || [] });
  } catch {
    return json({ error: "Reports could not be loaded." }, 503);
  }
};

export const onRequestPatch = async ({ request, env }: { request: Request; env: Env }) => {
  if (!env.DB) return json({ error: "Moderation service is unavailable." }, 503);
  const actor = await verifyAccessToken(request, env);
  if (!actor) return json({ error: "Administrator authentication is required." }, 401);

  const origin = request.headers.get("Origin");
  if (origin && origin !== new URL(request.url).origin) return json({ error: "Request origin is not allowed." }, 403);
  if (!request.headers.get("content-type")?.toLowerCase().includes("application/json")) {
    return json({ error: "Expected application/json." }, 415);
  }

  let body: Record<string, unknown>;
  try {
    const raw = await request.text();
    if (raw.length > 6000) return json({ error: "Request is too large." }, 413);
    body = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return json({ error: "Invalid JSON." }, 400);
  }

  const action = body.action;
  const reportId = typeof body.reportId === "string" ? body.reportId : "";
  if (!reportId || reportId.length > 80) return json({ error: "A valid report ID is required." }, 400);

  const auditId = crypto.randomUUID();
  const now = new Date().toISOString();

  try {
    if (action === "reject") {
      const results = await env.DB.batch([
        env.DB.prepare(
          "UPDATE scam_reports SET status = 'rejected', reviewed_at = ? " +
          "WHERE id = ? AND status IN ('pending', 'under_review')"
        ).bind(now, reportId),
        env.DB.prepare(
          "INSERT INTO audit_logs (id, actor_user_id, action, resource_type, resource_id, metadata_json) " +
          "SELECT ?, NULL, 'report.rejected', 'scam_report', ?, ? " +
          "WHERE EXISTS (SELECT 1 FROM scam_reports WHERE id = ? AND status = 'rejected' AND reviewed_at = ?)"
        ).bind(auditId, reportId, JSON.stringify({ actorEmail: actor }), reportId, now)
      ]);
      if (results.some(result => !result.success)) return json({ error: "The report could not be updated." }, 503);
      if ((results[0]?.meta?.changes || 0) !== 1) return json({ error: "Report not found or no longer awaiting review." }, 409);
      return json({ success: true, action: "rejected", reportId });
    }

    if (action === "approve") {
      const title = typeof body.title === "string" ? body.title.trim() : "";
      const summary = typeof body.summary === "string" ? body.summary.trim() : "";
      const evidenceNote = typeof body.evidenceNote === "string" ? body.evidenceNote.trim() : "";
      if (!isValidText(title, 8, 180) || !isValidText(summary, 20, 2000)) {
        return json({ error: "Approval requires a title (8–180 characters) and summary (20–2,000 characters)." }, 400);
      }
      if (evidenceNote.length > 2000) return json({ error: "Evidence note must be at most 2,000 characters." }, 400);

      const threatId = crypto.randomUUID();
      const results = await env.DB.batch([
        env.DB.prepare(
          "INSERT INTO threat_intelligence (id, report_id, title, summary, category, channel, region, source_label, evidence_note, status) " +
          "SELECT ?, id, ?, ?, category, channel, region, 'SCAMGUARD TZ reviewed community report', ?, 'draft' " +
          "FROM scam_reports WHERE id = ? AND status IN ('pending', 'under_review')"
        ).bind(threatId, title, summary, evidenceNote || null, reportId),
        env.DB.prepare(
          "UPDATE scam_reports SET status = 'verified', reviewed_at = ?, published_threat_id = ? " +
          "WHERE id = ? AND status IN ('pending', 'under_review') " +
          "AND EXISTS (SELECT 1 FROM threat_intelligence WHERE id = ? AND report_id = ?)"
        ).bind(now, threatId, reportId, threatId, reportId),
        env.DB.prepare(
          "INSERT INTO audit_logs (id, actor_user_id, action, resource_type, resource_id, metadata_json) " +
          "SELECT ?, NULL, 'report.approved', 'scam_report', ?, ? " +
          "WHERE EXISTS (SELECT 1 FROM scam_reports WHERE id = ? AND status = 'verified' AND published_threat_id = ?)"
        ).bind(auditId, reportId, JSON.stringify({ actorEmail: actor, threatId }), reportId, threatId)
      ]);
      if (results.some(result => !result.success)) return json({ error: "The report could not be approved." }, 503);
      if ((results[1]?.meta?.changes || 0) !== 1) return json({ error: "Report not found or no longer awaiting review." }, 409);
      return json({ success: true, action: "approved", reportId, threatId, threatStatus: "draft" });
    }

    if (action === "publish") {
      const threatId = typeof body.threatId === "string" ? body.threatId : "";
      if (!threatId || threatId.length > 80) return json({ error: "A valid threat ID is required." }, 400);
      const results = await env.DB.batch([
        env.DB.prepare(
          "UPDATE threat_intelligence SET status = 'published', published_at = ? " +
          "WHERE id = ? AND status = 'draft' AND report_id = ? " +
          "AND EXISTS (SELECT 1 FROM scam_reports WHERE id = ? AND status = 'verified' AND published_threat_id = ?)"
        ).bind(now, threatId, reportId, reportId, threatId),
        env.DB.prepare(
          "INSERT INTO audit_logs (id, actor_user_id, action, resource_type, resource_id, metadata_json) " +
          "SELECT ?, NULL, 'threat.published', 'threat_intelligence', ?, ? " +
          "WHERE EXISTS (SELECT 1 FROM threat_intelligence WHERE id = ? AND status = 'published' AND report_id = ?)"
        ).bind(auditId, threatId, JSON.stringify({ actorEmail: actor, reportId }), threatId, reportId)
      ]);
      if (results.some(result => !result.success)) return json({ error: "The threat could not be published." }, 503);
      if ((results[0]?.meta?.changes || 0) !== 1) return json({ error: "Only a draft linked to an approved report can be published." }, 409);
      return json({ success: true, action: "published", reportId, threatId });
    }

    return json({ error: "Unsupported moderation action." }, 400);
  } catch {
    return json({ error: "The moderation service is temporarily unavailable." }, 503);
  }
};
