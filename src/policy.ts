import { isIP } from "node:net";

const blockedHosts = new Set(["localhost", "localhost.localdomain"]);

function isPrivateIPv4(host: string): boolean {
  const p = host.split(".").map(Number);
  if (p.length !== 4 || p.some(n => !Number.isInteger(n) || n < 0 || n > 255)) return false;
  return p[0] === 10 || p[0] === 127 || p[0] === 0 ||
    (p[0] === 169 && p[1] === 254) ||
    (p[0] === 172 && p[1] >= 16 && p[1] <= 31) ||
    (p[0] === 192 && p[1] === 168) ||
    (p[0] === 100 && p[1] >= 64 && p[1] <= 127);
}

export function validateUrl(raw: string): URL {
  const u = new URL(raw);
  if (!["http:", "https:"].includes(u.protocol)) throw new Error("Only HTTP(S) URLs are allowed");
  const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (blockedHosts.has(host) || host.endsWith(".localhost") || host.endsWith(".local"))
    throw new Error("Local destinations are blocked");
  if (isIP(host) === 4 && isPrivateIPv4(host)) throw new Error("Private IPv4 destinations are blocked");
  if (isIP(host) === 6 && (host === "::1" || host.startsWith("fc") || host.startsWith("fd") || host.startsWith("fe80:")))
    throw new Error("Private IPv6 destinations are blocked");

  const allow = (process.env.BROWSER_ALLOWED_DOMAINS || "").split(",").map(x => x.trim().toLowerCase()).filter(Boolean);
  if (allow.length && !allow.some(d => host === d || host.endsWith("." + d)))
    throw new Error(`Domain not in allowlist: ${host}`);
  return u;
}
