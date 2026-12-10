import { json, loginUser, type UserAuthEnv } from "../../_lib/user-auth";
import { loginAdmin, type AdminEnv } from "../admin/auth";

type UnifiedAuthEnv = UserAuthEnv & AdminEnv;

function withClearedCookie(response: Response, cookieName: string): Response {
  const headers = new Headers(response.headers);
  headers.append("Set-Cookie", `${cookieName}=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Strict`);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

export const onRequestPost = async ({ request, env }: { request: Request; env: UnifiedAuthEnv }) => {
  try {
    let email = "";
    try {
      const body = await request.clone().json() as { email?: unknown };
      if (typeof body.email === "string") email = body.email.trim().toLowerCase();
    } catch {
      // Let the selected authentication handler return the normal validation error.
    }

    const adminEmail = env.ADMIN_EMAIL?.trim().toLowerCase();
    if (adminEmail && email && email === adminEmail) {
      const response = await loginAdmin(request, env);
      return response.ok ? withClearedCookie(response, "sg_user_session") : response;
    }

    const response = await loginUser(request, env);
    return response.ok ? withClearedCookie(response, "sg_admin_session") : response;
  } catch {
    return json({ error: "Sign-in is temporarily unavailable." }, 503);
  }
};
