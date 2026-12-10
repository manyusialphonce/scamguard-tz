import { json, logoutUser, type UserAuthEnv } from "../../_lib/user-auth";

export const onRequestDelete = async ({ request, env }: { request: Request; env: UserAuthEnv }) => {
  try { return await logoutUser(request, env); }
  catch { return json({ error: "Could not safely end your account session." }, 503); }
};
