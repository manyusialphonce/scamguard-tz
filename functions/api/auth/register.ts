import { json, registerUser, type UserAuthEnv } from "../../_lib/user-auth";

export const onRequestPost = async ({ request, env }: { request: Request; env: UserAuthEnv }) => {
  try { return await registerUser(request, env); }
  catch { return json({ error: "Account registration is temporarily unavailable." }, 503); }
};
