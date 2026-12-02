import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { validateUrl } from "../src/policy.js";

const oldAllow = process.env.BROWSER_ALLOWED_DOMAINS;
afterEach(() => {
  if (oldAllow === undefined) delete process.env.BROWSER_ALLOWED_DOMAINS;
  else process.env.BROWSER_ALLOWED_DOMAINS = oldAllow;
});

test("fails closed when no hostname allowlist is configured", () => {
  delete process.env.BROWSER_ALLOWED_DOMAINS;
  assert.throws(() => validateUrl("https://example.com"), /No approved domains configured/);
});

test("accepts approved HTTPS hostnames and normalizes trailing dots", () => {
  process.env.BROWSER_ALLOWED_DOMAINS = "example.com.";
  assert.equal(validateUrl("https://docs.example.com./path").hostname, "docs.example.com.");
});

test("rejects non-HTTP protocols", () => {
  process.env.BROWSER_ALLOWED_DOMAINS = "example.com";
  assert.throws(() => validateUrl("file:///etc/passwd"), /Only HTTP\(S\)/);
});

test("rejects embedded URL credentials", () => {
  process.env.BROWSER_ALLOWED_DOMAINS = "example.com";
  assert.throws(() => validateUrl("https://user:pass@example.com"), /embedded credentials/);
});

test("rejects localhost and local suffixes", () => {
  process.env.BROWSER_ALLOWED_DOMAINS = "localhost,local";
  assert.throws(() => validateUrl("http://localhost"), /Local destinations/);
  assert.throws(() => validateUrl("http://printer.local"), /Local destinations/);
  assert.throws(() => validateUrl("http://host.localhost"), /Local destinations/);
});

test("rejects all IP literal destinations, including mapped IPv6", () => {
  process.env.BROWSER_ALLOWED_DOMAINS = "example.com";
  for (const url of ["http://127.0.0.1", "http://10.0.0.2", "http://8.8.8.8", "http://[::1]", "http://[::ffff:127.0.0.1]"]) {
    assert.throws(() => validateUrl(url), /IP-address destinations/);
  }
});

test("enforces hostname allowlist and subdomain boundaries", () => {
  process.env.BROWSER_ALLOWED_DOMAINS = "example.com";
  assert.equal(validateUrl("https://docs.example.com").hostname, "docs.example.com");
  assert.throws(() => validateUrl("https://notexample.com"), /not in allowlist/);
});
