import type { UserAuthEnv } from "../../functions/_lib/user-auth";
import { afterEach, describe, expect, it, vi } from "vitest";
import { onRequestPost as register } from "../../functions/api/auth/register";
import { onRequestPost as login } from "../../functions/api/auth/login";
import { onRequestGet as session } from "../../functions/api/auth/session";
import { onRequestDelete as logout } from "../../functions/api/auth/logout";

const email = "member@example.test";
const password = "A-strong-and-unique-passphrase-2026";
const token = "opaque-user-session-token";

function encode(value: Uint8Array): string {
  return btoa(String.fromCharCode(...value)).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}
async function makeHash(value: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(value), "PBKDF2", false, ["deriveBits"]);
  const digest = new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: 210000 }, key, 256));
  return `pbkdf2$210000$${encode(salt)}$${encode(digest)}`;
}
function makeDb(options: { user?: Record<string, unknown> | null; session?: Record<string, unknown> | null; count?: number } = {}) {
  const statements: Array<{ query: string; values: unknown[] }> = [];
  const db = {
    prepare(query: string) {
      const statement = {
        bind(...values: unknown[]) { statements.push({ query, values }); return statement; },
        first: vi.fn(async () => {
          if (query.includes("COUNT(*)")) return { total: options.count ?? 1 };
          if (query.includes("FROM users WHERE email")) return options.user ?? null;
          if (query.includes("FROM auth_sessions s JOIN users")) return options.session ?? null;
          return null;
        }),
        all: vi.fn(async () => ({ success: true, results: [] })),
        run: vi.fn(async () => ({ success: true, meta: { changes: 1 } }))
      };
      return statement;
    },
    batch: vi.fn(async () => [
      { success: true, meta: { changes: 1 } },
      { success: true, meta: { changes: 1 } }
    ])
  };
  return { db, statements };
}
const envFor = (db: ReturnType<typeof makeDb>["db"]) => ({
  DB: db,
  USER_SESSION_SECRET: "test-user-session-secret-with-at-least-32-bytes"
} as unknown as UserAuthEnv);
function makeRequest(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  if (!headers.has("Origin")) headers.set("Origin", "https://scamguard-tz.pages.dev");
  headers.set("CF-Connecting-IP", "192.0.2.44");
  if (init.body) headers.set("Content-Type", "application/json");
  return new Request("https://scamguard-tz.pages.dev" + path, { ...init, headers });
}
afterEach(() => vi.restoreAllMocks());

describe("public user registration", () => {
  it("creates a regular user and a separate server-managed session", async () => {
    const { db, statements } = makeDb();
    const response = await register({
      request: makeRequest("/api/auth/register", {
        method: "POST",
        body: JSON.stringify({ displayName: "Test Member", email, password })
      }),
      env: envFor(db)
    });
    const body = await response.json() as { authenticated?: boolean; user?: { email?: string; emailVerified?: boolean } };
    expect(response.status).toBe(200);
    expect(body.authenticated).toBe(true);
    expect(body.user?.email).toBe(email);
    expect(body.user?.emailVerified).toBe(false);
    expect(response.headers.get("Set-Cookie")).toContain("HttpOnly");
    expect(response.headers.get("Set-Cookie")).toContain("Secure");
    expect(response.headers.get("Set-Cookie")).toContain("SameSite=Lax");
    expect(db.batch).toHaveBeenCalledTimes(1);
    const userInsert = statements.find(item => item.query.includes("INSERT INTO users"));
    expect(userInsert?.values[3]).toBeTypeOf("string");
    expect((userInsert?.values[3] as string).startsWith("pbkdf2$210000$")).toBe(true);
    expect(statements.some(item => item.query.includes("INSERT INTO rate_limit_events"))).toBe(true);
  });

  it("rejects weak passwords before account creation", async () => {
    const { db } = makeDb();
    const response = await register({
      request: makeRequest("/api/auth/register", {
        method: "POST",
        body: JSON.stringify({ displayName: "Test Member", email, password: "weak" })
      }),
      env: envFor(db)
    });
    expect(response.status).toBe(400);
    expect(db.batch).not.toHaveBeenCalled();
  });

  it("rejects cross-origin registration requests", async () => {
    const { db } = makeDb();
    const request = makeRequest("/api/auth/register", {
      method: "POST",
      headers: { Origin: "https://attacker.example" },
      body: JSON.stringify({ displayName: "Test Member", email, password })
    });
    const response = await register({ request, env: envFor(db) });
    expect(response.status).toBe(403);
    expect(db.batch).not.toHaveBeenCalled();
  });
});

describe("public user sign-in and sessions", () => {
  it("signs in a valid regular user and issues an HttpOnly cookie", async () => {
    const passwordHash = await makeHash(password);
    const user = { id: "user-1", email, display_name: "Test Member", password_hash: passwordHash, role: "user", status: "active", email_verified_at: null };
    const { db, statements } = makeDb({ user });
    const response = await login({
      request: makeRequest("/api/auth/login", { method: "POST", body: JSON.stringify({ email, password }) }),
      env: envFor(db)
    });
    const body = await response.json() as { authenticated?: boolean; role?: string; redirectTo?: string; user?: { displayName?: string } };
    expect(response.status).toBe(200);
    expect(body.authenticated).toBe(true);
    expect(body.role).toBe("user");
    expect(body.redirectTo).toBe("/dashboard");
    expect(body.user?.displayName).toBe("Test Member");
    expect(response.headers.get("Set-Cookie")).toContain("HttpOnly");
    expect(statements.some(item => item.query.includes("INSERT INTO auth_sessions"))).toBe(true);
  });

  it("routes the configured administrator identity through the admin verifier", async () => {
    const passwordHash = await makeHash(password);
    const { db, statements } = makeDb();
    const adminEnv = {
      ...envFor(db),
      ADMIN_EMAIL: "admin@scamguard.test",
      ADMIN_PASSWORD_HASH: passwordHash,
      ADMIN_SESSION_SECRET: "test-admin-session-secret-with-at-least-32-bytes"
    } as unknown as Parameters<typeof login>[0]["env"];
    const response = await login({
      request: makeRequest("/api/auth/login", { method: "POST", body: JSON.stringify({ email: "ADMIN@SCAMGUARD.TEST", password }) }),
      env: adminEnv
    });
    const body = await response.json() as { authenticated?: boolean; role?: string; redirectTo?: string; email?: string };
    expect(response.status).toBe(200);
    expect(body.authenticated).toBe(true);
    expect(body.role).toBe("admin");
    expect(body.redirectTo).toBe("/admin");
    expect(body.email).toBe("admin@scamguard.test");
    expect(response.headers.get("Set-Cookie")).toContain("sg_admin_session=");
    expect(statements.some(item => item.query.includes("FROM users WHERE email"))).toBe(false);
  });

  it("rejects incorrect credentials with a generic response", async () => {
    const { db } = makeDb({ user: null });
    const response = await login({
      request: makeRequest("/api/auth/login", { method: "POST", body: JSON.stringify({ email, password }) }),
      env: envFor(db)
    });
    const body = await response.json() as { error?: string };
    expect(response.status).toBe(401);
    expect(body.error).toBe("Email or password is incorrect.");
  });

  it("returns only a valid active user session", async () => {
    const { db } = makeDb({
      session: {
        session_id: "session-1", expires_at: new Date(Date.now() + 60000).toISOString(),
        id: "user-1", email, display_name: "Test Member", role: "user", status: "active", email_verified_at: null
      }
    });
    const response = await session({
      request: makeRequest("/api/auth/session", { headers: { Cookie: "sg_user_session=" + token } }),
      env: envFor(db)
    });
    const body = await response.json() as { authenticated?: boolean; user?: { id?: string } };
    expect(response.status).toBe(200);
    expect(body.authenticated).toBe(true);
    expect(body.user?.id).toBe("user-1");
  });

  it("revokes the server-side session and clears the cookie", async () => {
    const { db, statements } = makeDb();
    const response = await logout({
      request: makeRequest("/api/auth/logout", {
        method: "DELETE",
        headers: { Cookie: "sg_user_session=" + token }
      }),
      env: envFor(db)
    });
    expect(response.status).toBe(200);
    expect(statements.some(item => item.query.includes("DELETE FROM auth_sessions"))).toBe(true);
    expect(response.headers.get("Set-Cookie")).toContain("Max-Age=0");
  });
});
