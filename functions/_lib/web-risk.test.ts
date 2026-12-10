import { afterEach, describe, expect, it, vi } from "vitest";
import { isSafeForExternalLookup, lookupGoogleWebRisk } from "./web-risk";

afterEach(() => vi.unstubAllGlobals());

describe("Google Web Risk lookup", () => {
  it("does not call the provider when no API key is configured", async () => {
    const fetcher = vi.fn();
    const result = await lookupGoogleWebRisk("https://example.com", undefined, fetcher);
    expect(result.status).toBe("not_configured");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("blocks URLs containing credential material before sharing them externally", async () => {
    const fetcher = vi.fn();
    expect(isSafeForExternalLookup("https://example.com/path?session=secret")).toBe(false);
    const result = await lookupGoogleWebRisk("https://example.com/path?session=secret", "test-key", fetcher);
    expect(result.status).toBe("privacy_blocked");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("reports threat-list matches without calling the destination URL", async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      threat: { threatTypes: ["MALWARE", "SOCIAL_ENGINEERING"], expireTime: "2027-01-01T00:00:00Z" }
    }), { status: 200 }));
    const result = await lookupGoogleWebRisk("https://example.com/login", "test-key", fetcher);
    expect(result.status).toBe("flagged");
    expect(result.threatTypes).toEqual(["MALWARE", "SOCIAL_ENGINEERING"]);
    expect(fetcher).toHaveBeenCalledTimes(1);
    const requested = new URL(fetcher.mock.calls[0][0] as string);
    expect(requested.hostname).toBe("webrisk.googleapis.com");
    expect(requested.searchParams.get("uri")).toBe("https://example.com/login");
  });

  it("does not label an unlisted URL as safe", async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    const result = await lookupGoogleWebRisk("https://example.com", "test-key", fetcher);
    expect(result.status).toBe("checked");
    expect(result.message).toContain("not proof");
  });

  it("returns an unavailable result for provider errors", async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response("{}", { status: 429 }));
    const result = await lookupGoogleWebRisk("https://example.com", "test-key", fetcher);
    expect(result.status).toBe("unavailable");
  });
});
