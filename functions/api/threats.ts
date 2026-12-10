interface ThreatRow {
  id: string;
  title: string;
  summary: string;
  category: string;
  channel: string;
  region: string | null;
  source_label: string;
  published_at: string;
}
interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  all<T>(): Promise<{ success: boolean; results?: T[] }>;
}
interface D1Database {
  prepare(query: string): D1Statement;
}
type Env = { DB?: D1Database };

const json = (data: unknown, status = 200) => Response.json(data, {
  status,
  headers: { "Cache-Control": "public, max-age=60", "X-Content-Type-Options": "nosniff" }
});

export const onRequestGet = async ({ request, env }: { request: Request; env: Env }) => {
  if (!env.DB) return json({ error: "Threat intelligence is not configured yet." }, 503);

  const url = new URL(request.url);
  const limit = Math.min(50, Math.max(1, Number.parseInt(url.searchParams.get("limit") || "20", 10) || 20));
  const offset = Math.max(0, Number.parseInt(url.searchParams.get("offset") || "0", 10) || 0);
  const category = url.searchParams.get("category");
  const validCategories = new Set([
    "mobile_money_payment", "phishing_website", "impersonation",
    "online_shopping", "job_investment", "other"
  ]);
  if (category && !validCategories.has(category)) return json({ error: "Invalid category filter." }, 400);

  try {
    const statement = category
      ? env.DB.prepare(
          "SELECT id, title, summary, category, channel, region, source_label, published_at " +
          "FROM threat_intelligence WHERE status = 'published' AND published_at IS NOT NULL " +
          "AND category = ? ORDER BY published_at DESC LIMIT ? OFFSET ?"
        ).bind(category, limit, offset)
      : env.DB.prepare(
          "SELECT id, title, summary, category, channel, region, source_label, published_at " +
          "FROM threat_intelligence WHERE status = 'published' AND published_at IS NOT NULL " +
          "ORDER BY published_at DESC LIMIT ? OFFSET ?"
        ).bind(limit, offset);
    const result = await statement.all<ThreatRow>();
    if (!result.success) return json({ error: "Threat intelligence could not be loaded." }, 503);
    return json({
      items: result.results || [],
      pagination: { limit, offset, hasMore: (result.results || []).length === limit },
      notice: "Only reviewed and published records are shown. An empty list means no public alerts are currently available."
    });
  } catch {
    return json({ error: "Threat intelligence could not be loaded." }, 503);
  }
};
