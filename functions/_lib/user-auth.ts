interface D1Result { success: boolean; meta?: { changes?: number } }
interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  first<T>(): Promise<T | null>;
  all<T>(): Promise<{ success: boolean; results?: T[] }>;
  run(): Promise<D1Result>;
}
export interface UserAuthEnv {
  DB?: {
    prepare(query: string): D1Statement;
    batch(statements: D1Statement[]): Promise<D1Result[]>;
  };
  USER_SESSION_SECRET?: string;
}
export type UserRecord = {
  id: string;
  email: string;
  display_name: string;
  role: string;
  status: string;
  email_verified_at: string | null;
};
type SessionRecord = UserRecord & { session_id: string; expires_at: string };

const encoder = new TextEncoder();
const ITERATIONS = 210000;
const SESSION_SECONDS = 60 * 60 * 24 * 7;
export const json = (data: unknown, status = 200) => Response.json(data, {
  status,
  headers: {
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer"
  }
});
function base64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}
function decodeBase64Url(value: string): Uint8Array {
  return Uint8Array.from(atob(value.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(value.length / 4) * 4, "=")), c => c.charCodeAt(0));
}
function randomToken(bytes = 32): string {
  return base64Url(crypto.getRandomValues(new Uint8Array(bytes)));
}
async function sha256(value: string): Promise<string> {
  return base64Url(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(value))));
}
async function hmac(value: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return base64Url(new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(value))));
}
async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: ITERATIONS }, key, 256));
  return `pbkdf2$${ITERATIONS}$${base64Url(salt)}$${base64Url(bits)}`;
}
async function verifyPassword(password: string, encoded: string): Promise<boolean> {
  const parts = encoded.split("$");
  if (parts.length !== 4 || parts[0] !== "pbkdf2") return false;
  const iterations = Number(parts[1]);
  if (!Number.isInteger(iterations) || iterations < ITERATIONS || iterations > 1000000) return false;
  try {
    const salt = decodeBase64Url(parts[2]);
    const expected = decodeBase64Url(parts[3]);
    if (salt.length < 16 || expected.length !== 32) return false;
    const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
    const actual = new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, 256));
    let mismatch = 0;
    for (let i = 0; i < actual.length; i++) mismatch |= actual[i] ^ expected[i];
    return mismatch === 0;
  } catch { return false; }
}
function readCookie(request: Request, name: string): string | null {
  const item = request.headers.get("Cookie")?.split(";").map(part => part.trim()).find(part => part.startsWith(name + "="));
  if (!item) return null;
  try { return decodeURIComponent(item.slice(name.length + 1)); } catch { return null; }
}
function sessionCookie(value: string, maxAge: number): string {
  return `sg_user_session=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAge}; Secure; HttpOnly; SameSite=Lax`;
}
export function userRequestOriginAllowed(request: Request): boolean {
  const origin = request.headers.get("Origin");
  return origin === new URL(request.url).origin;
}
function publicUser(user: UserRecord) {
  return {
    id: user.id,
    email: user.email,
    displayName: user.display_name,
    emailVerified: Boolean(user.email_verified_at)
  };
}
async function requestKey(request: Request, secret: string): Promise<string> {
  return hmac(request.headers.get("CF-Connecting-IP") || "unknown", secret);
}
async function isRateLimited(request: Request, env: UserAuthEnv, scope: string, limit: number, windowSeconds: number): Promise<boolean> {
  if (!env.DB || !env.USER_SESSION_SECRET) return true;
  const key = await requestKey(request, env.USER_SESSION_SECRET);
  const cutoff = new Date(Date.now() - windowSeconds * 1000).toISOString();
  await env.DB.prepare("INSERT INTO rate_limit_events (id, scope, subject_hash, created_at) VALUES (?, ?, ?, ?)").bind(crypto.randomUUID(), scope, key, new Date().toISOString()).run();
  const row = await env.DB.prepare("SELECT COUNT(*) AS total FROM rate_limit_events WHERE scope = ? AND subject_hash = ? AND created_at > ?").bind(scope, key, cutoff).first<{ total: number }>();
  await env.DB.prepare("DELETE FROM rate_limit_events WHERE scope = ? AND created_at <= ?").bind(scope, cutoff).run();
  return (row?.total ?? limit + 1) > limit;
}
function configured(env: UserAuthEnv): boolean {
  return Boolean(env.DB && env.USER_SESSION_SECRET && env.USER_SESSION_SECRET.length >= 32);
}
async function readBody(request: Request): Promise<Record<string, unknown> | null> {
  if (!request.headers.get("content-type")?.toLowerCase().includes("application/json")) return null;
  const raw = await request.text();
  if (raw.length > 4096) return null;
  try {
    const value: unknown = JSON.parse(raw);
    return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
  } catch { return null; }
}
async function createSession(env: UserAuthEnv, userId: string): Promise<{ token: string; expiresAt: string } | null> {
  const token = randomToken();
  const expiresAt = new Date(Date.now() + SESSION_SECONDS * 1000).toISOString();
  const result = await env.DB!.prepare("INSERT INTO auth_sessions (id, user_id, token_hash, expires_at) VALUES (?, ?, ?, ?)").bind(crypto.randomUUID(), userId, await sha256(token), expiresAt).run();
  return result.success ? { token, expiresAt } : null;
}
export async function getUserSession(request: Request, env: UserAuthEnv): Promise<Response> {
  try {
    if (!configured(env)) return json({ error: "Account services are temporarily unavailable." }, 503);
    const token = readCookie(request, "sg_user_session");
    if (!token || token.length > 100) return json({ authenticated: false });
    const session = await env.DB!.prepare(
      "SELECT s.id AS session_id, s.expires_at, u.id, u.email, u.display_name, u.role, u.status, u.email_verified_at " +
      "FROM auth_sessions s JOIN users u ON u.id = s.user_id " +
      "WHERE s.token_hash = ? AND s.expires_at > ?"
    ).bind(await sha256(token), new Date().toISOString()).first<SessionRecord>();
    if (!session || session.status !== "active" || session.role !== "user") return json({ authenticated: false });
    return json({ authenticated: true, user: publicUser(session), expiresAt: session.expires_at });
  } catch (error) {
    console.error("[user-auth] session lookup failed", { errorName: error instanceof Error ? error.name : "UnknownError" });
    return json({ error: "Account services are temporarily unavailable." }, 503);
  }
}
export async function registerUser(request: Request, env: UserAuthEnv): Promise<Response> {
  let stage = "configuration";
  try {
    if (!configured(env)) return json({ error: "Account services are not configured yet." }, 503);
    if (!userRequestOriginAllowed(request)) return json({ error: "Request origin is not allowed." }, 403);
    stage = "rate_limit";
    if (await isRateLimited(request, env, "user-register", 5, 3600)) return json({ error: "Too many registration attempts. Please try again later." }, 429);
    stage = "validation";
    const body = await readBody(request);
    if (!body) return json({ error: "Please submit a valid registration form." }, 400);
    const displayName = typeof body.displayName === "string" ? body.displayName.trim() : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    if (displayName.length < 2 || displayName.length > 80) return json({ error: "Name must be between 2 and 80 characters." }, 400);
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "Enter a valid email address." }, 400);
    if (password.length < 12 || password.length > 128) return json({ error: "Use a password between 12 and 128 characters." }, 400);
    stage = "password_hash";
    const passwordHash = await hashPassword(password);
    const userId = crypto.randomUUID();
    const token = randomToken();
    const expiresAt = new Date(Date.now() + SESSION_SECONDS * 1000).toISOString();
    stage = "account_creation";
    const results = await env.DB!.batch([
      env.DB!.prepare("INSERT INTO users (id, email, display_name, password_hash, role, status) VALUES (?, ?, ?, ?, 'user', 'active')").bind(userId, email, displayName, passwordHash),
      env.DB!.prepare("INSERT INTO auth_sessions (id, user_id, token_hash, expires_at) SELECT ?, id, ?, ? FROM users WHERE id = ? AND role = 'user' AND status = 'active'").bind(crypto.randomUUID(), await sha256(token), expiresAt, userId)
    ]);
    if (results.some(result => !result.success)) return json({ error: "Your account could not be created. Please try again." }, 503);
    return new Response(JSON.stringify({ success: true, authenticated: true, user: { id: userId, email, displayName, emailVerified: false }, expiresAt }), {
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "Set-Cookie": sessionCookie(token, SESSION_SECONDS) }
    });
  } catch (error) {
    const errorName = error instanceof Error ? error.name : "UnknownError";
    console.error("[user-auth] registration failed", { stage, errorName });
    if (error instanceof Error && /unique|constraint/i.test(error.message)) return json({ error: "An account with this email may already exist. Try signing in instead." }, 409);
    return json({ error: "Account registration is temporarily unavailable." }, 503);
  }
}
export async function loginUser(request: Request, env: UserAuthEnv): Promise<Response> {
  let stage = "configuration";
  try {
    if (!configured(env)) return json({ error: "Account services are not configured yet." }, 503);
    if (!userRequestOriginAllowed(request)) return json({ error: "Request origin is not allowed." }, 403);
    stage = "rate_limit";
    if (await isRateLimited(request, env, "user-login", 10, 900)) return json({ error: "Too many sign-in attempts. Please wait and try again." }, 429);
    stage = "validation";
    const body = await readBody(request);
    if (!body) return json({ error: "Please submit a valid sign-in form." }, 400);
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 1 || password.length > 128) return json({ error: "Email or password is incorrect." }, 401);
    stage = "credential_lookup";
    const user = await env.DB!.prepare("SELECT id, email, display_name, password_hash, role, status, email_verified_at FROM users WHERE email = ?").bind(email).first<UserRecord & { password_hash: string }>();
    stage = "password_verification";
    const valid = user ? await verifyPassword(password, user.password_hash) : false;
    if (!user || !valid) return json({ error: "Email or password is incorrect." }, 401);
    if (user.status !== "active" || user.role !== "user") return json({ error: "This account cannot sign in to the user workspace." }, 403);
    stage = "session_creation";
    const session = await createSession(env, user.id);
    if (!session) return json({ error: "Could not start your account session. Please try again." }, 503);
    await env.DB!.prepare("DELETE FROM auth_sessions WHERE user_id = ? AND expires_at <= ?").bind(user.id, new Date().toISOString()).run();
    return new Response(JSON.stringify({ success: true, authenticated: true, role: "user", redirectTo: "/dashboard", user: publicUser(user), expiresAt: session.expiresAt }), {
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "Set-Cookie": sessionCookie(session.token, SESSION_SECONDS) }
    });
  } catch (error) {
    const errorName = error instanceof Error ? error.name : "UnknownError";
    console.error("[user-auth] login failed", { stage, errorName });
    return json({ error: "Account sign-in is temporarily unavailable." }, 503);
  }
}
export async function logoutUser(request: Request, env: UserAuthEnv): Promise<Response> {
  if (!userRequestOriginAllowed(request)) return json({ error: "Request origin is not allowed." }, 403);
  try {
    if (!configured(env)) return json({ error: "Account services are temporarily unavailable." }, 503);
    const token = readCookie(request, "sg_user_session");
    if (token) await env.DB!.prepare("DELETE FROM auth_sessions WHERE token_hash = ?").bind(await sha256(token)).run();
    return new Response(JSON.stringify({ authenticated: false }), {
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "Set-Cookie": sessionCookie("", 0) }
    });
  } catch {
    return json({ error: "Could not safely end your account session. Please retry." }, 503);
  }
}
