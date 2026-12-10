import { json, registerUser, type UserAuthEnv } from "../../_lib/user-auth";
import type { AdminEnv } from "../admin/auth";

type UnifiedAuthEnv = UserAuthEnv & AdminEnv;

function withClearedAdminCookie(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.append("Set-Cookie", "sg_admin_session=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Strict");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

export const onRequestPost = async ({ request, env }: { request: Request; env: UnifiedAuthEnv }) => {
  try {
    const adminEmail = env.ADMIN_EMAIL?.trim().toLowerCase();
    if (adminEmail) {
      try {
        const body = await request.clone().json() as { email?: unknown };
        const submittedEmail = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
        if (submittedEmail && submittedEmail === adminEmail) {
          return json({ error: "This address cannot be registered as a public user account. Please sign in." }, 409);
        }
      } catch {
        // The registration handler returns the canonical malformed-request response.
      }
    }

    const response = await registerUser(request, env);
    return response.ok ? withClearedAdminCookie(response) : response;
  } catch {
    return json({ error: "Account registration is temporarily unavailable." }, 503);
  }
};
