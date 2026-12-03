# Shared Agent Browser

A free-first browser-control MCP server shared by separate AI-agent projects. It provides a stable browser interface while allowing the underlying engine to be Playwright/Chromium or an Obscura-compatible CDP endpoint.

> MVP scaffold only. It is not a production security boundary or hosted multi-tenant service.

## Features
- Read-only MCP tools for navigation, page snapshots, screenshots, back navigation and closing the session.
- Playwright Core with local Chromium by default; optional Obscura CDP connection.
- Required hostname allowlist; requests fail closed when it is empty.
- JavaScript and service workers disabled in the isolated browser context.
- No click, form-fill, send, publish, purchase, refund or other action tools.
- HTTP request guard permits only GET and HEAD requests and rejects IP-literal and local host destinations.

## Requirements
- Node.js 20+
- Chromium installed with `npx playwright install chromium`, or an Obscura instance exposing a compatible CDP endpoint.

## Quick start
```bash
npm install
npx playwright install chromium
cp .env.example .env
# Edit BROWSER_ALLOWED_DOMAINS to include only the exact sites required.
npm test
npm run build
npm start
```
Connect an MCP client to `node dist/index.js` using stdio.

## Obscura
Set `BROWSER_CDP_URL` to a trusted CDP endpoint. The server creates a fresh isolated browser context rather than reusing the endpoint's existing profile. For a token-protected Obscura CDP listener, set `OBSCURA_CDP_TOKEN`; the client sends it as an Authorization Bearer header. Never expose CDP directly to the public internet.

The live integration test is opt-in and requires an authorized running endpoint. **Current compatibility status: Obscura v0.2.8 fails the adapter's JavaScript-disabled runtime probe. Do not configure `BROWSER_CDP_URL` to Obscura for this restricted browser until the probe passes.** The adapter deliberately closes the session when the probe detects script execution; this is a security gate, not a test to bypass:
```bash
BROWSER_CDP_URL=ws://127.0.0.1:9222 npm run test:obscura
# For a token-protected endpoint, also set OBSCURA_CDP_TOKEN in the environment.
```
The test exercises the actual shared browser adapter's isolated context, static DOM snapshot and screenshot path. Without `BROWSER_CDP_URL`, it is skipped. CI's standard Chromium CDP test does not establish compatibility with Obscura itself; run this opt-in test against the Obscura version intended for deployment. Never commit endpoint tokens or other credentials.

## Isolation
Run a separate server process, OS/container boundary, browser data directory and credentials for each project (AAE, OpenCompany, and the AI IT company). Do not share cookies or browser profiles across projects. CI also starts independent browser-server processes and verifies that cookies created in one process are not visible in another; this checks the application-level process boundary, not the host/container firewall.

## MCP tools
- `browser_open(url)`
- `browser_snapshot()`
- `browser_screenshot()`
- `browser_back()`
- `browser_close()`

## Security limitations
This MVP is intentionally interaction-limited, but it is not guaranteed to be truly read-only: some websites implement state changes through GET requests. Disabling JavaScript and blocking non-GET/HEAD requests reduces risk but does not eliminate it. Do not use this browser for authenticated or sensitive production workflows.

The URL checks and request interception are defence-in-depth, not a complete SSRF defence. Hostnames can resolve to private addresses, DNS can change, and browser/network stacks can behave unexpectedly. Production deployment MUST use a restricted container/VM and network-level egress firewall rules that block loopback, private, link-local and cloud metadata destinations, including after DNS resolution and redirects. Never expose the browser debugging port publicly. Do not store secrets in source control.

Do not use automation to bypass CAPTCHAs, paywalls, login controls, rate limits or other website security controls. If interactive workflows are later added, they must use a separate explicit approval service controlled by the owner; a tool parameter or agent assertion is not sufficient approval.

## CI
GitHub Actions runs a high-severity npm dependency audit, policy regression tests, nftables syntax validation, Chromium rendering/CDP smoke tests, independent-process cookie-isolation checks and the TypeScript build on pushes and pull requests. The dependency audit passes with Playwright 1.55.1 and Zod 4.6.7. Obscura compatibility is isolated in the manually triggered `Obscura compatibility (manual)` workflow so a known-unsupported engine does not make the baseline Chromium/security checks permanently red. Obscura v0.2.8 still fails the strict JavaScript-disabled runtime probe; do not use it with this restricted browser until the manual compatibility test passes. Passing baseline CI does not certify production security.

## DNS and WebSocket checks
Before navigation and each routed HTTP request, the server resolves the hostname and rejects DNS answers in private, loopback, link-local, shared-address, reserved and special-use ranges, including all IPv4-mapped IPv6 destinations. WebSocket connections are blocked. These are additional application checks only: the browser can resolve a hostname again after validation, so DNS rebinding and network-layer behavior still require the deployment firewall described below.

## Host network firewall deployment
A host-level nftables template and application guide are in [deploy/](deploy/README.md). It is not active until an administrator creates the dedicated Docker bridge, applies the rules on the Linux host, and verifies blocked destinations from inside the browser container. Do not treat this project as production-ready until that deployment test passes.
