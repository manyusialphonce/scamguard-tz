import { json, loginAdmin, logoutAdmin, sessionStatus, type AdminEnv } from "./auth";

export const onRequestGet = async ({ request, env }: { request: Request; env: AdminEnv }) =>
  sessionStatus(request, env);

export const onRequestPost = async ({ request, env }: { request: Request; env: AdminEnv }) =>
  loginAdmin(request, env);

export const onRequestDelete = async ({ request, env }: { request: Request; env: AdminEnv }) =>
  logoutAdmin(request, env);
