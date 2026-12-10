import { afterEach, describe, expect, it, vi } from "vitest";
import { onRequestGet, onRequestPatch } from "../../functions/api/admin/reports";

const teamDomain = "scamguard-test.cloudflareaccess.com";
const audience = "test-access-audience";
const email = "moderator@example.test";
const keyId = "moderation-test-key";

function base64Url(value: Uint8Array | string): string {
  const bytes = typeof value === "string" ? new TextEncoder().encode(value) : value;
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

async function makeToken(options: { email?: string; aud?: string[]; nbf?: number } = {}) {
  const pair = await crypto.subtle.generateKey(
    { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: Uint8Array.of(1, 0, 1), hash: "SHA-256" },
    true,
    ["sign", "verify"]
  );
  const jwk = await crypto.subtle.exportKey("jwk", pair.publicKey);
  const publicJwk = { ...jwk, kid: keyId, alg: "RS256", use: "sig" };
  const header = base64Url(JSON.stringify({ alg: "RS256", kid: keyId }));
  const now = Math.floor(Date.now() / 1000);
  const payload = base64Url(JSON.stringify({
    iss: "https://" + teamDomain,
    aud: options.aud || [audience],
    exp: now + 300,
    nbf: options.nbf,
    email: options.email || email
  }));
  const input = header + "." + payload;
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", pair.privateKey, new TextEncoder().encode(input));
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ keys: [publicJwk] }), {
    status: 200,
    headers: { "Content-Type": "application/json" }
  })));
  return input + "." + base64Url(new Uint8Array(signature));
}

function makeDatabase(changes = 1) {
  const statements: Array<{ query: string; values: unknown[] }> = [];
  const batch = vi.fn(async () => [
    { success: true, meta: { changes } },
    { success: true, meta: { changes: 1 } },
    { success: true, meta: { changes: 1 } }
  ]);
  const db = {
    prepare(query: string) {
      const statement = {
        bind(...values: unknown[]) {
          statements.push({ query, values });
          return statement;
        }
      };
      return statement;
    },
    batch
  };
  return { db, batch, statements };
}

function envFor(db: ReturnType<typeof makeDatabase>["db"]) {
  return {
    DB: db,
    CF_ACCESS_TEAM_DOMAIN: teamDomain,
    CF_ACCESS_AUD: audience,
    ADMIN_EMAILS: email
  } as unknown as Parameters<typeof onRequestGet>[0]["env"];
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("admin moderation authentication", () => {
  it("rejects requests without a Cloudflare Access assertion", async () => {
    const { db, batch } = makeDatabase();
    const response = await onRequestGet({
      request: new Request("https://scamguard-tz.pages.dev/api/admin/reports"),
      env: envFor(db)
    });
    expect(response.status).toBe(401);
    expect(batch).not.toHaveBeenCalled();
  });

  it("rejects a validly signed token before its not-before time", async () => {
    const token = await makeToken({ nbf: Math.floor(Date.now() / 1000) + 600 });
    const { db, batch } = makeDatabase();
    const response = await onRequestGet({
      request: new Request("https://scamguard-tz.pages.dev/api/admin/reports", {
        headers: { "Cf-Access-Jwt-Assertion": token }
      }),
      env: envFor(db)
    });
    expect(response.status).toBe(401);
    expect(batch).not.toHaveBeenCalled();
  });

  it("rejects a signed token whose email is not allowlisted", async () => {
    const token = await makeToken({ email: "intruder@example.test" });
    const { db, batch } = makeDatabase();
    const response = await onRequestGet({
      request: new Request("https://scamguard-tz.pages.dev/api/admin/reports", {
        headers: { "Cf-Access-Jwt-Assertion": token }
      }),
      env: envFor(db)
    });
    expect(response.status).toBe(401);
    expect(batch).not.toHaveBeenCalled();
  });
});

describe("admin moderation state transitions", () => {
  it("rejects a report and writes its audit event in the same D1 batch", async () => {
    const token = await makeToken();
    const { db, batch, statements } = makeDatabase();
    const response = await onRequestPatch({
      request: new Request("https://scamguard-tz.pages.dev/api/admin/reports", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "Cf-Access-Jwt-Assertion": token },
        body: JSON.stringify({ action: "reject", reportId: "report-123" })
      }),
      env: envFor(db)
    });
    expect(response.status).toBe(200);
    expect(batch).toHaveBeenCalledTimes(1);
    expect(statements).toHaveLength(2);
    expect(statements[0].query).toContain("UPDATE scam_reports");
    expect(statements[1].query).toContain("INSERT INTO audit_logs");
  });

  it("creates a draft threat before exposing a verified report", async () => {
    const token = await makeToken();
    const { db, batch, statements } = makeDatabase();
    const response = await onRequestPatch({
      request: new Request("https://scamguard-tz.pages.dev/api/admin/reports", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "Cf-Access-Jwt-Assertion": token },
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
    expect(statements[0].query).toContain("INSERT INTO threat_intelligence");
    expect(statements[1].query).toContain("UPDATE scam_reports");
    expect(statements[2].query).toContain("INSERT INTO audit_logs");
  });
});
