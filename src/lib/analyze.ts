export type RiskLevel = "low" | "medium" | "high";
export type Finding = { title: string; detail: string; weight: number; category: "domain" | "transport" | "deception" | "content" | "message" };
export type ScanCheck = { name: string; status: "passed" | "warning" | "info"; detail: string };
export type UrlDetails = {
  hostname: string;
  protocol: string;
  port: string;
  path: string;
  queryKeys: string[];
  hasFragment: boolean;
  serviceCategory: string;
  categoryBasis: string;
};
export type Analysis = {
  level: RiskLevel;
  score: number;
  findings: Finding[];
  checks: ScanCheck[];
  summary: string;
  valid: boolean;
  normalizedUrl?: string;
  hostname?: string;
  urlDetails?: UrlDetails;
};
const shorteners = new Set(["bit.ly", "tinyurl.com", "t.co", "cutt.ly", "is.gd", "shorturl.at", "rb.gy", "rebrand.ly", "ow.ly", "buff.ly"]);
const suspiciousTerms = ["verify", "secure", "account", "login", "update", "confirm", "wallet", "bonus", "claim", "gift", "support", "billing", "password", "m-pesa", "mpesa", "airtel", "crdb", "nmb"];
const serviceCategory = (host: string): { label: string; basis: string } => {
  const known: Array<[string, string]> = [
    ["google.com", "Search and online services"], ["facebook.com", "Social networking"], ["instagram.com", "Social networking"],
    ["tiktok.com", "Social video platform"], ["youtube.com", "Video platform"], ["x.com", "Social networking"],
    ["twitter.com", "Social networking"], ["whatsapp.com", "Messaging"], ["telegram.org", "Messaging"],
    ["paypal.com", "Online payments"], ["stripe.com", "Payment infrastructure"], ["amazon.com", "E-commerce"],
    ["shopify.com", "E-commerce platform"], ["github.com", "Developer collaboration"], ["cloudflare.com", "Internet infrastructure"],
    ["microsoft.com", "Software and cloud services"], ["apple.com", "Consumer technology"], ["netflix.com", "Streaming media"],
    ["vodacom.co.tz", "Telecommunications"], ["airtel.co.tz", "Telecommunications"], ["yas.co.tz", "Telecommunications"],
    ["crdbbank.co.tz", "Banking"], ["nmbbank.co.tz", "Banking"], ["bot.go.tz", "Financial regulator"]
  ];
  const match = known.find(([domain]) => host === domain || host.endsWith("." + domain));
  if (match) return { label: match[1], basis: "Inferred from a recognised domain name; the live page and its operator were not verified." };
  if (host.endsWith(".go.tz") || host === "go.tz") return { label: "Tanzanian government domain", basis: "Inferred from the .go.tz domain ending; government ownership was not independently verified." };
  if (host.endsWith(".ac.tz")) return { label: "Tanzanian academic domain", basis: "Inferred from the .ac.tz domain ending; institution identity was not independently verified." };
  return { label: "Not identified", basis: "The scanner has no reliable category match for this hostname." };
};
const scoreLevel = (score: number): RiskLevel => score >= 55 ? "high" : score >= 25 ? "medium" : "low";
const invalidUrl = (detail: string): Analysis => ({
  level: "low", score: 0, findings: [{ title: "URL could not be validated", detail, weight: 0, category: "domain" }],
  checks: [{ name: "Input validation", status: "warning", detail }],
  summary: "No risk score was produced because the input is not a valid HTTP or HTTPS URL. Correct the address and scan again.",
  valid: false
});
export function analyzeUrl(input: string): Analysis {
  const raw = input.trim();
  if (!raw) return invalidUrl("Enter a web address to inspect.");
  if (raw.length > 2048) return invalidUrl("The address is longer than the 2,048-character limit.");
  let url: URL;
  try { url = new URL(raw); } catch { return invalidUrl("Enter a complete URL, including https:// or http://."); }
  if (!["http:", "https:"].includes(url.protocol)) return invalidUrl("Only HTTP and HTTPS web addresses can be analysed.");
  if (!url.hostname || !url.hostname.includes(".")) return invalidUrl("The address must contain a valid public hostname.");
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  const findings: Finding[] = [];
  const checks: ScanCheck[] = [
    { name: "Input validation", status: "passed", detail: "A complete HTTP/HTTPS URL was parsed successfully." },
    { name: "Hostname inspection", status: "passed", detail: `Host identified as ${host}.` }
  ];
  const add = (title: string, detail: string, weight: number, category: Finding["category"]) => findings.push({ title, detail, weight, category });
  if (url.protocol !== "https:") add("Connection is not HTTPS", "This address uses HTTP. Data sent to the site may not be encrypted in transit. HTTPS alone also does not prove a site is trustworthy.", 20, "transport");
  else checks.push({ name: "Transport security", status: "passed", detail: "The URL uses HTTPS. This protects transport but does not verify the operator or legitimacy of the site." });
  if (url.username || url.password) add("Credentials embedded in URL", "The address contains a username or password before the hostname. Do not open or share it until you understand why.", 40, "deception");
  if (host.split(".").some(part => part.startsWith("xn--"))) add("Punycode hostname", "The hostname contains an internationalized label. Some look-alike domains use similar characters; inspect the spelling carefully.", 25, "deception");
  if (shorteners.has(host)) add("Shortened link", "The short URL hides its final destination. Verify the destination through a trusted channel before opening it.", 25, "deception");
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) add("IP address used as hostname", "The link points directly to an IP address instead of a recognisable domain. This is unusual for many consumer services.", 25, "domain");
  if (host.split(".").length > 4) add("Deeply nested hostname", "Several subdomain levels can make the actual registered domain harder to recognise. Read the hostname from right to left.", 15, "deception");
  if (host.length > 55) add("Unusually long hostname", "A long hostname can obscure the organisation's real domain. Compare it with the organisation's official address.", 15, "domain");
  const hostLabels = host.split(".");
  if (hostLabels.length >= 2 && suspiciousTerms.some(term => hostLabels.slice(0, -1).join(".").includes(term))) add("Sensitive-action wording in hostname", "The hostname includes wording commonly used in login, verification or account messages. Such wording does not establish legitimacy.", 15, "deception");
  const params = [...url.searchParams.keys()].map(k => k.toLowerCase());
  if (params.some(k => ["token", "session", "password", "otp", "code", "auth"].includes(k))) add("Sensitive-looking query parameter", "The URL contains a parameter name associated with credentials or session data. Avoid sharing the full URL publicly.", 15, "content");
  if (findings.length === 0) checks.push({ name: "Known URL indicators", status: "passed", detail: "No indicators in this scanner's current local rule set were detected." });
  else checks.push({ name: "Indicator inspection", status: "warning", detail: `${findings.length} indicator(s) require review.` });
  const score = Math.min(100, findings.reduce((total, finding) => total + finding.weight, 0));
  const level = scoreLevel(score);
  checks.push({ name: "Risk assessment", status: findings.length ? "warning" : "passed", detail: `Rule-based indicator score: ${score}/100 (${level} risk).` });
  checks.push({ name: "Report generation", status: "passed", detail: "The local analysis report is ready. No destination website was contacted." });
  return {
    level, score, findings, checks, valid: true, normalizedUrl: url.toString(), hostname: host,
    urlDetails: {
      hostname: host,
      protocol: url.protocol.replace(":", "").toUpperCase(),
      port: url.port || (url.protocol === "https:" ? "443 (default)" : "80 (default)"),
      path: url.pathname || "/",
      queryKeys: [...new Set([...url.searchParams.keys()])].slice(0, 12),
      hasFragment: Boolean(url.hash),
      serviceCategory: serviceCategory(host).label,
      categoryBasis: serviceCategory(host).basis
    },
    summary: level === "high" ? "Multiple strong warning indicators were detected. Do not enter credentials or make payments until independently verified." : level === "medium" ? "Some warning indicators were detected. Verify the domain and the request through an official channel before taking action." : "Few indicators from the current rule set were detected. This is not proof that the website is safe."
  };
}
const messageTerms = ["verify", "urgent", "suspended", "claim", "winner", "prize", "payment", "password", "otp", "pin", "account", "confirm", "limited time", "act now", "m-pesa", "mpesa", "airtel money", "tigopesa", "mixx", "halopesa", "crdb", "nmb", "bank"];
export function analyzeMessage(input: string): Analysis {
  const text = input.trim().toLowerCase();
  if (!text) return { level: "low", score: 0, findings: [], checks: [], summary: "Enter a message to inspect.", valid: false };
  const findings: Finding[] = [];
  const matched = messageTerms.filter(word => text.includes(word));
  if (matched.length) findings.push({ title: "Urgency or financial-service language", detail: `Detected terms: ${matched.slice(0, 8).join(", ")}. Scammers may use urgency or familiar financial brands to gain trust.`, weight: Math.min(30, 10 + matched.length * 4), category: "content" });
  if (/\b(otp|one[ -]?time password|pin|password|passcode)\b/i.test(text)) findings.push({ title: "Credential-related request", detail: "Never disclose an OTP, PIN or password to someone who contacts you.", weight: 35, category: "deception" });
  if (/https?:\/\/|www\./i.test(text)) findings.push({ title: "Contains a web link", detail: "Unexpected links can lead to imitation sign-in pages or harmful downloads. Inspect the link separately.", weight: 20, category: "content" });
  if (/\b(send|pay|tuma|lipa|transfer)\b.{0,55}\b(now|immediately|haraka|leo|within)\b/i.test(text)) findings.push({ title: "Urgent payment language", detail: "Pressure to transfer money quickly is a common social-engineering pattern.", weight: 20, category: "deception" });
  const score = Math.min(100, findings.reduce((sum, finding) => sum + finding.weight, 0));
  const level = scoreLevel(score);
  return { level, score, findings, checks: [
    { name: "Text input inspection", status: "passed", detail: "Message text was processed locally in this browser." },
    { name: "Pattern matching", status: findings.length ? "warning" : "passed", detail: `${findings.length} warning pattern(s) detected by the current rule set.` },
    { name: "Risk assessment", status: findings.length ? "warning" : "passed", detail: `Rule-based indicator score: ${score}/100 (${level} risk).` },
    { name: "Report generation", status: "passed", detail: "The local analysis report is ready. Message content was not uploaded." }
  ], summary: level === "high" ? "Several strong scam indicators were found. Treat the message as suspicious and verify independently." : level === "medium" ? "Some warning signs deserve a closer look before you respond." : "Few common warning signs were detected. This does not prove the message is safe.", valid: true };
}
