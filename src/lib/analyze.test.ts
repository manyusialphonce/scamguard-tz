import { describe, expect, it } from "vitest";
import { analyzeMessage, analyzeUrl } from "./analyze";
describe("URL analysis", () => {
 it("rejects malformed input without inventing a high risk score", () => { const r=analyzeUrl("not a url"); expect(r.valid).toBe(false); expect(r.findings[0].title).toContain("could not be validated"); });
 it("flags insecure HTTP", () => expect(analyzeUrl("http://example.com").findings.some(x=>x.title.includes("HTTPS"))).toBe(true));
 it("does not flag a basic HTTPS URL as high", () => expect(analyzeUrl("https://example.com").level).toBe("low"));
 it("flags shortened URLs", () => expect(analyzeUrl("https://bit.ly/abc").findings.some(x=>x.title==="Shortened link")).toBe(true));
 it("flags credentials embedded in a URL", () => expect(analyzeUrl("https://user:pass@example.com").findings.some(x=>x.title.includes("Credentials"))).toBe(true));
 it("flags punycode hostnames", () => expect(analyzeUrl("https://xn--pple-43d.com").findings.some(x=>x.title.includes("Punycode"))).toBe(true));
 it("returns technical URL details without contacting the destination", () => {
  const r = analyzeUrl("https://github.com/org/repo?tab=readme#overview");
  expect(r.urlDetails?.hostname).toBe("github.com");
  expect(r.urlDetails?.protocol).toBe("HTTPS");
  expect(r.urlDetails?.serviceCategory).toBe("Developer collaboration");
  expect(r.urlDetails?.path).toBe("/org/repo");
  expect(r.urlDetails?.queryKeys).toEqual(["tab"]);
  expect(r.urlDetails?.hasFragment).toBe(true);
 });
 it("identifies Tanzanian bank domains as a possible category", () => {
  expect(analyzeUrl("https://crdbbank.co.tz").urlDetails?.serviceCategory).toBe("Banking");
 });
 it("does not guess the purpose of an unrecognised domain", () => {
  expect(analyzeUrl("https://unknown-example.invalid").urlDetails?.serviceCategory).toBe("Not identified");
 });
 it("returns ordered process checks for a valid URL", () => expect(analyzeUrl("https://example.com").checks.map(x=>x.name)).toContain("Report generation"));
 it("rejects non-http protocols", () => expect(analyzeUrl("javascript:alert(1)").valid).toBe(false));
});
describe("message analysis", () => {
 it("flags OTP requests", () => expect(analyzeMessage("Send your OTP now").level).toBe("high"));
 it("handles empty input", () => expect(analyzeMessage(" ").score).toBe(0));
 it("returns process checks", () => expect(analyzeMessage("Hello").checks.length).toBeGreaterThan(0));
});
