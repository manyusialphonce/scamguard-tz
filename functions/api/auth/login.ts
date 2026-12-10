import { json, loginUser, type UserAuthEnv } from "../../_lib/user-auth";
import { loginAdmin, type AdminEnv } from "../admin/auth";

type UnifiedAuthEnv = UserAuthEnv & AdminEnv;

export const onRequestPost = async ({ request, env }: { request: Request; env: UnifiedAuthEnv }) => {
  try {
    let email = "";
    try {
      const body = await request.clone().json() as { email?: unknown };
      if (typeof body.email === "string") email = body.email.trim().toLowerCase();
    } catch {
      // Let the relevant authentication handler return the normal validation error.
    }
    const adminEmail = env.ADMIN_EMAIL?.trim().toLowerCase();
    if (adminEmail && email && email === adminEmail) {
      return await loginAdmin(request, env);
    }
    return await loginUser(request, env);
  } catch {
    return json({ error: "Sign-in is temporarily unavailable." }, 503);
  }
};
