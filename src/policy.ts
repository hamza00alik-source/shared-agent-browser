import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";

const blockedHosts = new Set(["localhost", "localhost.localdomain"]);
const blockedAddresses = new BlockList();

for (const [network, prefix] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10],
  ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12],
  ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24],
  ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24],
  ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4]
] as const) blockedAddresses.addSubnet(network, prefix, "ipv4");

for (const [network, prefix] of [
  ["::", 128], ["::1", 128],
  ["64:ff9b::", 96], ["64:ff9b:1::", 48], ["100::", 64],
  ["2001::", 23], ["2001:db8::", 32], ["2002::", 16],
  ["fc00::", 7], ["fe80::", 10], ["ff00::", 8]
] as const) blockedAddresses.addSubnet(network, prefix, "ipv6");

// Do not put ::ffff:0:0/96 in Node's mixed-family BlockList: Node treats
// ordinary IPv4 checks as IPv4-mapped IPv6 too. Detect mapped DNS answers
// explicitly instead, preserving the normal public-IPv4 allow path.
function isIpv4MappedIpv6(address: string): boolean {
  const value = address.toLowerCase();
  return /^(?:::ffff:|0:0:0:0:0:ffff:)(?:(?:\\d{1,3}\\.){3}\\d{1,3}|[0-9a-f]{1,4}:[0-9a-f]{1,4})$/.test(value);
}

export function validateUrl(raw: string): URL {
  const u = new URL(raw);
  if (u.protocol !== "http:" && u.protocol !== "https:") {
    throw new Error("Only HTTP(S) URLs are allowed");
  }
  if (u.username || u.password) {
    throw new Error("URLs containing embedded credentials are blocked");
  }

  const host = u.hostname.toLowerCase().replace(/^\\[|\\]$/g, "").replace(/\\.$/, "");
  if (!host || blockedHosts.has(host) || host.endsWith(".localhost") || host.endsWith(".local")) {
    throw new Error("Local destinations are blocked");
  }
  if (isIP(host) !== 0) {
    throw new Error("Direct IP-address destinations are blocked; use an approved hostname");
  }

  const allow = (process.env.BROWSER_ALLOWED_DOMAINS || "")
    .split(",")
    .map(x => x.trim().toLowerCase().replace(/\\.$/, ""))
    .filter(Boolean);
  if (allow.length === 0) {
    throw new Error("No approved domains configured; set BROWSER_ALLOWED_DOMAINS");
  }
  if (!allow.some(d => host === d || host.endsWith("." + d))) {
    throw new Error("Domain not in allowlist: " + host);
  }
  return u;
}

type ResolvedAddress = { address: string; family: number };
type Resolver = (hostname: string) => Promise<ResolvedAddress[]>;

export async function validateResolvedUrl(
  raw: string,
  resolver: Resolver = hostname => lookup(hostname, { all: true, verbatim: true })
): Promise<URL> {
  const url = validateUrl(raw);
  let addresses: ResolvedAddress[];
  try {
    addresses = await resolver(url.hostname);
  } catch {
    throw new Error("Hostname DNS resolution failed");
  }
  if (addresses.length === 0) throw new Error("Hostname has no resolved addresses");

  for (const item of addresses) {
    if (isIP(item.address) === 0 ||
        (item.family === 6 && isIpv4MappedIpv6(item.address)) ||
        blockedAddresses.check(item.address, item.family === 6 ? "ipv6" : "ipv4")) {
      throw new Error("Hostname resolves to a blocked or non-public IP address");
    }
  }
  return url;
}
