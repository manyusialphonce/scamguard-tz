import { afterEach, describe, expect, it, vi } from "vitest";
import { onRequestGet, onRequestPatch } from "../../functions/api/admin/reports";
import { onRequestDelete, onRequestGet as onSessionGet } from "../../functions/api/admin/session";
import { onRequestPost as onUnifiedLogin } from "../../functions/api/auth/login";

const email = "moderator@example.test";
const sessionToken = "opaque-test-session-token";
const csrfToken = "csrf-test-token";

function makeDatabase(options: { authenticated?: boolean; changes?: number } = {}) {
  const statements: Array<{ query: string; values: unknown[] }> = [];
  const batch = vi.fn(async () => [
    { success: true, meta: { changes: options.changes ?? 1 } },
    { success: true, meta: { changes: 1 } },
    { success: true, meta: { changes: 1 } }
  ]);
  const db = {
    prepare(query: string) {
      const statement = {
        bind(...values: unknown[]) { statements.push({ query, values }); return statement; },
        first: vi.fn(async () => query.includes("FROM admin_sessions") && options.authenticated !== false
          ? { id: "session-1", csrf_token: csrfToken, expires_at: new Date(Date.now() + 60_000).toISOString(), email }
          : null),
        all: vi.fn(async () => ({ success: true, results: [] })),
        run: vi.fn(async () => ({ success: true, meta: { changes: 1 } }))
      };
      return statement;
    },
    batch
  };
  return { db, batch, statements };
}

function envFor(db: ReturnType<typeof makeDatabase>["db"]) {
  return { DB: db, ADMIN_EMAIL: email, ADMIN_SESSION_SECRET: "test-session-secret", ADMIN_PASSWORD_HASH: "test-password-hash" } as unknown as Parameters<typeof onRequestGet>[0]["env"];
}
function request(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  headers.set("Cookie", "sg_admin_session=" + sessionToken);
  return new Request("https://scamguard-tz.pages.dev" + path, { ...init, headers });
}

afterEach(() => vi.restoreAllMocks());

describe("admin moderation session authentication", () => {
  it("rejects requests without a valid server-side session", async () => {
    const { db, batch } = makeDatabase({ authenticated: false });
    const response = await onRequestGet({
      request: new Request("https://scamguard-tz.pages.dev/api/admin/reports"),
      env: envFor(db)
    });
    expect(response.status).toBe(401);
    expect(batch).not.toHaveBeenCalled();
  });

  it("rejects moderation mutations without a CSRF token", async () => {
    const { db, batch } = makeDatabase();
    const response = await onRequestPatch({
      request: request("/api/admin/reports", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Origin: "https://scamguard-tz.pages.dev" },
        body: JSON.stringify({ action: "reject", reportId: "report-123" })
      }),
      env: envFor(db)
    });
    expect(response.status).toBe(403);
    expect(batch).not.toHaveBeenCalled();
  });

  it("rejects cross-origin moderation mutations", async () => {
    const { db, batch } = makeDatabase();
    const response = await onRequestPatch({
      request: request("/api/admin/reports", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Origin: "https://attacker.example", "X-CSRF-Token": csrfToken },
        body: JSON.stringify({ action: "reject", reportId: "report-123" })
      }),
      env: envFor(db)
    });
    expect(response.status).toBe(403);
    expect(batch).not.toHaveBeenCalled();
  });
});

describe("admin moderation state transitions", () => {
  it("rejects a report and writes its audit event in the same D1 batch", async () => {
    const { db, batch, statements } = makeDatabase();
    const response = await onRequestPatch({
      request: request("/api/admin/reports", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Origin: "https://scamguard-tz.pages.dev", "X-CSRF-Token": csrfToken },
        body: JSON.stringify({ action: "reject", reportId: "report-123" })
      }),
      env: envFor(db)
    });
    expect(response.status).toBe(200);
    expect(batch).toHaveBeenCalledTimes(1);
    const moderationStatements = statements.filter(statement =>
      statement.query.includes("UPDATE scam_reports") || statement.query.includes("INSERT INTO audit_logs")
    );
    expect(moderationStatements).toHaveLength(2);
    expect(moderationStatements[0].query).toContain("UPDATE scam_reports");
    expect(moderationStatements[1].query).toContain("INSERT INTO audit_logs");
  });

  it("creates a draft threat before exposing a verified report", async () => {
    const { db, batch, statements } = makeDatabase();
    const response = await onRequestPatch({
      request: request("/api/admin/reports", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Origin: "https://scamguard-tz.pages.dev", "X-CSRF-Token": csrfToken },
        body: JSON.stringify({
          action: "approve",
          reportId: "report-123",
          title: "Reviewed mobile money warning",
          summary: "A verified pattern involving requests to disclose mobile money credentials."
        })
      }),
      env: envFor(db)
    });
    const body = await response.json() as { threatStatus?: string };
    expect(response.status).toBe(200);
    expect(body.threatStatus).toBe("draft");
    expect(batch).toHaveBeenCalledTimes(1);
    const moderationStatements = statements.filter(statement =>
      statement.query.includes("INSERT INTO threat_intelligence") || statement.query.includes("UPDATE scam_reports") || statement.query.includes("INSERT INTO audit_logs")
    );
    expect(moderationStatements[0].query).toContain("INSERT INTO threat_intelligence");
    expect(moderationStatements[1].query).toContain("UPDATE scam_reports");
    expect(moderationStatements[2].query).toContain("INSERT INTO audit_logs");
  });
});


async function makePasswordHash(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const digest = new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: 210000 }, key, 256));
  const encode = (value: Uint8Array) => btoa(String.fromCharCode(...value)).replaceAll("=", "").replaceAll("+", "-").replaceAll("/", "_");
  return "pbkdf2$210000$" + encode(salt) + "$" + encode(digest);
}

describe("administrator session lifecycle", () => {
  const password = "A-long-unique-test-password-2026";

  it("creates a secure, revocable session for valid credentials", async () => {
    const { db, statements } = makeDatabase();
    const passwordHash = await makePasswordHash(password);
    const response = await onUnifiedLogin({
      request: new Request("https://scamguard-tz.pages.dev/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: "https://scamguard-tz.pages.dev", "CF-Connecting-IP": "192.0.2.10" },
        body: JSON.stringify({ email, password })
      }),
      env: { DB: db, ADMIN_EMAIL: email, ADMIN_PASSWORD_HASH: passwordHash, ADMIN_SESSION_SECRET: "test-session-secret" } as unknown as Parameters<typeof onUnifiedLogin>[0]["env"]
    });
    const body = await response.json() as { authenticated?: boolean; csrfToken?: string };
    expect(response.status).toBe(200);
    expect(body.authenticated).toBe(true);
    expect(body.csrfToken).toBeTruthy();
    expect(response.headers.get("Set-Cookie")).toContain("HttpOnly");
    expect(response.headers.get("Set-Cookie")).toContain("Secure");
    expect(response.headers.get("Set-Cookie")).toContain("SameSite=Strict");
    expect(statements.some(statement => statement.query.includes("INSERT INTO admin_sessions"))).toBe(true);
  });

  it("rejects incorrect credentials and records a failed attempt", async () => {
    const { db, statements } = makeDatabase();
    const passwordHash = await makePasswordHash(password);
    const response = await onUnifiedLogin({
      request: new Request("https://scamguard-tz.pages.dev/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: "https://scamguard-tz.pages.dev", "CF-Connecting-IP": "192.0.2.11" },
        body: JSON.stringify({ email, password: "incorrect-password-value" })
      }),
      env: { DB: db, ADMIN_EMAIL: email, ADMIN_PASSWORD_HASH: passwordHash, ADMIN_SESSION_SECRET: "test-session-secret" } as unknown as Parameters<typeof onUnifiedLogin>[0]["env"]
    });
    expect(response.status).toBe(401);
    expect(statements.some(statement => statement.query.includes("INSERT INTO admin_login_attempts"))).toBe(true);
    expect(statements.some(statement => statement.query.includes("INSERT INTO admin_sessions"))).toBe(false);
  });

  it("returns the active session and CSRF token to the signed-in browser", async () => {
    const { db } = makeDatabase();
    const response = await onSessionGet({
      request: request("/api/admin/session"),
      env: envFor(db)
    });
    const body = await response.json() as { authenticated?: boolean; csrfToken?: string; email?: string };
    expect(response.status).toBe(200);
    expect(body.authenticated).toBe(true);
    expect(body.csrfToken).toBe(csrfToken);
    expect(body.email).toBe(email);
  });

  it("revokes the session on sign-out", async () => {
    const { db, statements } = makeDatabase();
    const response = await onRequestDelete({
      request: request("/api/auth/login", {
        method: "DELETE",
        headers: { Origin: "https://scamguard-tz.pages.dev", "X-CSRF-Token": csrfToken }
      }),
      env: envFor(db)
    });
    expect(response.status).toBe(200);
    expect(statements.some(statement => statement.query.includes("DELETE FROM admin_sessions"))).toBe(true);
    expect(response.headers.get("Set-Cookie")).toContain("Max-Age=0");
  });
});
