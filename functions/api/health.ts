interface D1Database {
  prepare(query: string): { first<T>(): Promise<T | null> };
}
type Env = { DB?: D1Database };

export const onRequestGet = async ({ env }: { env: Env }) => {
  if (!env.DB) {
    return Response.json(
      { status: "degraded", service: "SCAMGUARD TZ API", database: "not_configured" },
      { status: 503, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } }
    );
  }

  try {
    await env.DB.prepare("SELECT 1 AS ok").first<{ ok: number }>();
    return Response.json(
      { status: "ok", service: "SCAMGUARD TZ API", database: "connected" },
      { headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } }
    );
  } catch {
    return Response.json(
      { status: "degraded", service: "SCAMGUARD TZ API", database: "unavailable" },
      { status: 503, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } }
    );
  }
};
