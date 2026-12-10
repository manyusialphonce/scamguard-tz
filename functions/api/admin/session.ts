import { json, logoutAdmin, sessionStatus, type AdminEnv } from "./auth";

export const onRequestGet = async ({ request, env }: { request: Request; env: AdminEnv }) => {
  try { return await sessionStatus(request, env); }
  catch { return json({ error: "Administrator authentication is temporarily unavailable." }, 503); }
};

// Administrator sign-in is handled only by POST /api/auth/login.
// Keep this endpoint for session inspection and revocation.
export const onRequestPost = async () => json({ error: "Use the unified sign-in page." }, 405);

export const onRequestDelete = async ({ request, env }: { request: Request; env: AdminEnv }) => {
  try { return await logoutAdmin(request, env); }
  catch { return json({ error: "Administrator authentication is temporarily unavailable." }, 503); }
};
