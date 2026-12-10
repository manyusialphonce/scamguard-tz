export type WebRiskResult = {
  status: "checked" | "flagged" | "not_configured" | "unavailable" | "privacy_blocked";
  provider: "Google Web Risk";
  threatTypes: string[];
  checkedAt?: string;
  expiresAt?: string;
  message: string;
};

const THREAT_TYPES = ["MALWARE", "SOCIAL_ENGINEERING", "UNWANTED_SOFTWARE"] as const;
const SENSITIVE_QUERY_KEYS = new Set(["token", "access_token", "refresh_token", "session", "sessionid", "password", "passwd", "otp", "pin", "secret", "auth", "authorization", "code", "key"]);

export function isSafeForExternalLookup(input: string): boolean {
  try {
    const url = new URL(input);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return false;
    for (const key of url.searchParams.keys()) {
      if (SENSITIVE_QUERY_KEYS.has(key.toLowerCase())) return false;
    }
    return true;
  } catch {
    return false;
  }
}

export async function lookupGoogleWebRisk(
  input: string,
  apiKey?: string,
  fetcher: typeof fetch = fetch
): Promise<WebRiskResult> {
  if (!apiKey?.trim()) {
    return { status: "not_configured", provider: "Google Web Risk", threatTypes: [], message: "Live reputation lookup is not configured on this deployment." };
  }
  if (!isSafeForExternalLookup(input)) {
    return { status: "privacy_blocked", provider: "Google Web Risk", threatTypes: [], message: "External lookup was skipped because this URL contains credentials or sensitive query parameters. Local analysis is still available." };
  }

  try {
    const endpoint = new URL("https://webrisk.googleapis.com/v1/uris:search");
    endpoint.searchParams.set("key", apiKey);
    endpoint.searchParams.set("uri", new URL(input).toString());
    for (const threatType of THREAT_TYPES) endpoint.searchParams.append("threatTypes", threatType);

    const response = await fetcher(endpoint.toString(), {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(5000),
      redirect: "error"
    });
    if (!response.ok) {
      return { status: "unavailable", provider: "Google Web Risk", threatTypes: [], message: response.status === 429 ? "The reputation provider rate limit was reached. Try again later." : "The reputation provider could not complete this lookup." };
    }

    const payload = await response.json() as { threat?: { threatTypes?: unknown; expireTime?: unknown } };
    const values = Array.isArray(payload.threat?.threatTypes)
      ? payload.threat.threatTypes.filter((value): value is string => typeof value === "string" && THREAT_TYPES.includes(value as typeof THREAT_TYPES[number]))
      : [];
    const checkedAt = new Date().toISOString();
    const expiresAt = typeof payload.threat?.expireTime === "string" ? payload.threat.expireTime : undefined;

    if (values.length) {
      return { status: "flagged", provider: "Google Web Risk", threatTypes: values, checkedAt, expiresAt, message: "Google Web Risk reports this URL on one or more threat lists. Do not open it or enter information." };
    }
    return { status: "checked", provider: "Google Web Risk", threatTypes: [], checkedAt, message: "No match was returned by the selected Google Web Risk lists. This is not proof that the URL is safe." };
  } catch {
    return { status: "unavailable", provider: "Google Web Risk", threatTypes: [], message: "The reputation lookup timed out or could not reach the provider. Local analysis is still available." };
  }
}
