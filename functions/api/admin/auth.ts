interface D1Result { success: boolean; meta?: { changes?: number } }
interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  first<T>(): Promise<T | null>;
  all<T>(): Promise<{ success: boolean; results?: T[] }>;
  run(): Promise<D1Result>;
}
export interface AdminEnv {
  DB?: { prepare(query: string): D1Statement; batch(statements: D1Statement[]): Promise<D1Result[]> };
  ADMIN_EMAIL?: string;
  ADMIN_PASSWORD_HASH?: string;
  ADMIN_SESSION_SECRET?: string;
}
type SessionRow = { id: string; csrf_token: string; expires_at: string; email: string };

const encoder = new TextEncoder();
const json = (data: unknown, status = 200) => Response.json(data, {
  status,
  headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" }
});
export { json };

function base64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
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
function cookie(request: Request, name: string): string | null {
  const item = request.headers.get("Cookie")?.split(";").map(part => part.trim()).find(part => part.startsWith(name + "="));
  return item ? decodeURIComponent(item.slice(name.length + 1)) : null;
}
function setCookie(name: string, value: string, maxAge: number, httpOnly: boolean): string {
  return `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAge}; Secure; SameSite=Strict${httpOnly ? "; HttpOnly" : ""}`;
}
export function validOrigin(request: Request): boolean {
  const origin = request.headers.get("Origin");
  return !origin || origin === new URL(request.url).origin;
}
function passwordConfig(value: string): { iterations: number; salt: Uint8Array; hash: Uint8Array } | null {
  const parts = value.split("$");
  if (parts.length !== 4 || parts[0] !== "pbkdf2") return null;
  const iterations = Number(parts[1]);
  if (!Number.isInteger(iterations) || iterations < 210000 || iterations > 1000000) return null;
  try {
    const decode = (v: string) => Uint8Array.from(atob(v.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(v.length / 4) * 4, "=")), c => c.charCodeAt(0));
    const salt = decode(parts[2]); const hash = decode(parts[3]);
    return salt.length >= 16 && hash.length === 32 ? { iterations, salt, hash } : null;
  } catch { return null; }
}
async function verifyPassword(password: string, encoded: string): Promise<boolean> {
  const config = passwordConfig(encoded);
  if (!config) return false;
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const derived = new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: config.salt, iterations: config.iterations }, key, 256));
  let mismatch = 0;
  for (let i = 0; i < derived.length; i++) mismatch |= derived[i] ^ config.hash[i];
  return mismatch === 0;
}
async function clientKey(request: Request, secret: string): Promise<string> {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  return hmac(ip, secret);
}
async function isRateLimited(request: Request, env: AdminEnv): Promise<boolean> {
  if (!env.DB || !env.ADMIN_SESSION_SECRET) return true;
  const key = await clientKey(request, env.ADMIN_SESSION_SECRET);
  const now = new Date();
  const row = await env.DB.prepare("SELECT attempts, window_started_at, blocked_until FROM admin_login_attempts WHERE ip_hash = ?").bind(key).first<{ attempts: number; window_started_at: string; blocked_until: string | null }>();
  if (row?.blocked_until && row.blocked_until > now.toISOString()) return true;
  if (row && now.getTime() - new Date(row.window_started_at).getTime() < 15 * 60 * 1000 && row.attempts >= 5) return true;
  return false;
}
async function recordFailure(request: Request, env: AdminEnv): Promise<void> {
  if (!env.DB || !env.ADMIN_SESSION_SECRET) return;
  const key = await clientKey(request, env.ADMIN_SESSION_SECRET);
  const now = new Date();
  const timestamp = now.toISOString();
  const cutoff = new Date(now.getTime() - 15 * 60 * 1000).toISOString();
  const blockedUntil = new Date(now.getTime() + 15 * 60 * 1000).toISOString();
  await env.DB.prepare(
    "INSERT INTO admin_login_attempts (ip_hash, attempts, window_started_at, blocked_until) VALUES (?, 1, ?, NULL) " +
    "ON CONFLICT(ip_hash) DO UPDATE SET " +
    "attempts = CASE WHEN window_started_at > ? THEN attempts + 1 ELSE 1 END, " +
    "window_started_at = CASE WHEN window_started_at > ? THEN window_started_at ELSE ? END, " +
    "blocked_until = CASE WHEN (CASE WHEN window_started_at > ? THEN attempts + 1 ELSE 1 END) >= 5 THEN ? ELSE NULL END"
  ).bind(key, timestamp, cutoff, cutoff, timestamp, cutoff, blockedUntil).run();
}
export async function authenticateAdmin(request: Request, env: AdminEnv): Promise<{ email: string; session: SessionRow } | null> {
  if (!env.DB || !env.ADMIN_SESSION_SECRET || !env.ADMIN_PASSWORD_HASH) return null;
  const token = cookie(request, "sg_admin_session");
  if (!token || token.length > 100) return null;
  const tokenHash = await sha256(token);
  const configuredEmail = env.ADMIN_EMAIL?.trim().toLowerCase();
  if (!configuredEmail) return null;
  const credentialFingerprint = await sha256(env.ADMIN_PASSWORD_HASH);
  try {
    const session = await env.DB.prepare("SELECT id, csrf_token, expires_at, admin_email AS email FROM admin_sessions WHERE token_hash = ? AND admin_email = ? AND credential_fingerprint = ? AND expires_at > ?").bind(tokenHash, configuredEmail, credentialFingerprint, new Date().toISOString()).first<SessionRow>();
    if (!session) return null;
    return { email: session.email, session };
  } catch { return null; }
}
export async function requireCsrf(request: Request, session: SessionRow): Promise<boolean> {
  if (!validOrigin(request)) return false;
  const header = request.headers.get("X-CSRF-Token");
  return !!header && header.length <= 100 && header === session.csrf_token;
}
export async function loginAdmin(request: Request, env: AdminEnv): Promise<Response> {
  let stage = "configuration";
  try {
    if (!env.DB || !env.ADMIN_SESSION_SECRET || !env.ADMIN_EMAIL || !env.ADMIN_PASSWORD_HASH) return json({ error: "Admin authentication is not configured." }, 503);
    if (!validOrigin(request)) return json({ error: "Request origin is not allowed." }, 403);
    if (!request.headers.get("content-type")?.toLowerCase().includes("application/json")) return json({ error: "Expected application/json." }, 415);
    stage = "rate_limit_check";
    if (await isRateLimited(request, env)) return json({ error: "Too many sign-in attempts. Try again in 15 minutes." }, 429);
    stage = "request_validation";
    let body: { email?: unknown; password?: unknown };
    try {
      const raw = await request.text();
      if (raw.length > 2048) return json({ error: "Request is too large." }, 413);
      body = JSON.parse(raw) as typeof body;
    } catch { return json({ error: "Invalid JSON." }, 400); }
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const configuredEmail = env.ADMIN_EMAIL.trim().toLowerCase();
    stage = "password_verification";
    const passwordValid = await verifyPassword(password.slice(0, 256), env.ADMIN_PASSWORD_HASH);
    const valid = email === configuredEmail && password.length >= 12 && password.length <= 256 && passwordValid;
    if (!valid) {
      stage = "record_failed_attempt";
      await recordFailure(request, env);
      return json({ error: "Email or password is incorrect." }, 401);
    }
    stage = "session_creation";
    const token = randomToken();
    const csrf = randomToken(24);
    const id = crypto.randomUUID();
    const expires = new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString();
    const inserted = await env.DB.prepare("INSERT INTO admin_sessions (id, admin_email, token_hash, credential_fingerprint, csrf_token, expires_at) VALUES (?, ?, ?, ?, ?, ?)").bind(id, configuredEmail, await sha256(token), await sha256(env.ADMIN_PASSWORD_HASH), csrf, expires).run();
    if (!inserted.success) return json({ error: "Could not create an administrator session." }, 503);
    stage = "session_cleanup";
    await env.DB.prepare("DELETE FROM admin_login_attempts WHERE ip_hash = ?").bind(await clientKey(request, env.ADMIN_SESSION_SECRET)).run();
    await env.DB.prepare("DELETE FROM admin_sessions WHERE expires_at <= ?").bind(new Date().toISOString()).run();
    return new Response(JSON.stringify({ authenticated: true, role: "admin", redirectTo: "/admin", email: configuredEmail, csrfToken: csrf, expiresAt: expires }), {
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "Set-Cookie": setCookie("sg_admin_session", token, 8 * 60 * 60, true) }
    });
  } catch (error) {
    const errorName = error instanceof Error ? error.name : "UnknownError";
    console.error("[admin-auth] login failed", { stage, errorName });
    return json({ error: "Administrator authentication is temporarily unavailable." }, 503);
  }
}
export async function logoutAdmin(request: Request, env: AdminEnv): Promise<Response> {
  const auth = await authenticateAdmin(request, env);
  if (auth && await requireCsrf(request, auth.session)) {
    await env.DB!.prepare("DELETE FROM admin_sessions WHERE id = ?").bind(auth.session.id).run();
  } else if (cookie(request, "sg_admin_session")) return json({ error: "Invalid session or CSRF token." }, 403);
  return new Response(JSON.stringify({ authenticated: false }), {
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "Set-Cookie": setCookie("sg_admin_session", "", 0, true) }
  });
}
export async function sessionStatus(request: Request, env: AdminEnv): Promise<Response> {
  try {
    const auth = await authenticateAdmin(request, env);
    return json(auth ? { authenticated: true, email: auth.email, csrfToken: auth.session.csrf_token, expiresAt: auth.session.expires_at } : { authenticated: false });
  } catch { return json({ error: "Administrator authentication is temporarily unavailable." }, 503); }
}
