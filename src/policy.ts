import { isIP } from "node:net";

const blockedHosts = new Set(["localhost", "localhost.localdomain"]);

export function validateUrl(raw: string): URL {
  const u = new URL(raw);
  if (u.protocol !== "http:" && u.protocol !== "https:") {
    throw new Error("Only HTTP(S) URLs are allowed");
  }
  if (u.username || u.password) {
    throw new Error("URLs containing embedded credentials are blocked");
  }

  const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (!host || blockedHosts.has(host) || host.endsWith(".localhost") || host.endsWith(".local")) {
    throw new Error("Local destinations are blocked");
  }

  // Reject every IP-literal destination, including IPv4-mapped IPv6.
  if (isIP(host) !== 0) {
    throw new Error("Direct IP-address destinations are blocked; use an approved hostname");
  }

  const allow = (process.env.BROWSER_ALLOWED_DOMAINS || "")
    .split(",")
    .map(x => x.trim().toLowerCase().replace(/\.$/, ""))
    .filter(Boolean);

  if (allow.length === 0) {
    throw new Error("No approved domains configured; set BROWSER_ALLOWED_DOMAINS");
  }
  if (!allow.some(d => host === d || host.endsWith("." + d))) {
    throw new Error(`Domain not in allowlist: ${host}`);
  }
  return u;
}
