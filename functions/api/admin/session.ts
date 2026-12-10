import { json, loginAdmin, logoutAdmin, sessionStatus, type AdminEnv } from "./auth";

export const onRequestGet = async ({ request, env }: { request: Request; env: AdminEnv }) => {
  try { return await sessionStatus(request, env); }
  catch { return json({ error: "Administrator authentication is temporarily unavailable." }, 503); }
};

export const onRequestPost = async ({ request, env }: { request: Request; env: AdminEnv }) => {
  try { return await loginAdmin(request, env); }
  catch { return json({ error: "Administrator authentication is temporarily unavailable." }, 503); }
};

export const onRequestDelete = async ({ request, env }: { request: Request; env: AdminEnv }) => {
  try { return await logoutAdmin(request, env); }
  catch { return json({ error: "Administrator authentication is temporarily unavailable." }, 503); }
};
