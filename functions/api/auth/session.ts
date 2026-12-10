import { json, getUserSession, type UserAuthEnv } from "../../_lib/user-auth";

export const onRequestGet = async ({ request, env }: { request: Request; env: UserAuthEnv }) => {
  try { return await getUserSession(request, env); }
  catch { return json({ error: "Account services are temporarily unavailable." }, 503); }
};
