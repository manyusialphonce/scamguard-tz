import { json, loginUser, type UserAuthEnv } from "../../_lib/user-auth";

export const onRequestPost = async ({ request, env }: { request: Request; env: UserAuthEnv }) => {
  try { return await loginUser(request, env); }
  catch { return json({ error: "Account sign-in is temporarily unavailable." }, 503); }
};
