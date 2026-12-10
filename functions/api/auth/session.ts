import { json, getUserSession, type UserAuthEnv } from "../../_lib/user-auth";
import { sessionStatus, type AdminEnv } from "../admin/auth";

type UnifiedAuthEnv = UserAuthEnv & AdminEnv;

export const onRequestGet = async ({ request, env }: { request: Request; env: UnifiedAuthEnv }) => {
  try {
    const adminResponse = await sessionStatus(request, env);
    const adminData = await adminResponse.clone().json() as { authenticated?: boolean; email?: string; csrfToken?: string; expiresAt?: string; error?: string };
    if (adminResponse.status >= 500) return adminResponse;
    if (adminData.authenticated) {
      return json({ ...adminData, role: "admin", redirectTo: "/admin" });
    }

    const userResponse = await getUserSession(request, env);
    if (!userResponse.ok) return userResponse;
    const userData = await userResponse.json() as { authenticated?: boolean; user?: unknown; expiresAt?: string };
    if (userData.authenticated) return json({ ...userData, role: "user", redirectTo: "/dashboard" });
    return json({ authenticated: false });
  } catch {
    return json({ error: "Authentication session is temporarily unavailable." }, 503);
  }
};
