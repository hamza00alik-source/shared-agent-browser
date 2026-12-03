# Shared Agent Browser

A free-first browser-control MCP server shared by separate AI-agent projects. It provides a stable browser interface while allowing the underlying engine to be Playwright/Chromium or an Obscura-compatible CDP endpoint.

> MVP scaffold only. It is not a production security boundary or hosted multi-tenant service.

## Features
- Read-only MCP tools for navigation, page snapshots, screenshots, back navigation and closing the session.
- Playwright Core with local Chromium by default; optional Obscura CDP connection.
- Required hostname allowlist; requests fail closed when it is empty.
- JavaScript-disabled hardened mode by default, with an explicit opt-in JavaScript-enabled mode for trusted, authorized sites.
- Both modes retain hostname/DNS checks, GET/HEAD-only HTTP requests and WebSocket blocking.
- No click, form-fill, send, publish, purchase, refund or other action tools.

## Requirements
- Node.js 20+
- Chromium installed with `npx playwright install chromium`, or an Obscura instance exposing a compatible CDP endpoint.

## Quick start
```bash
npm install
npx playwright install chromium
cp .env.example .env
# Edit BROWSER_ALLOWED_DOMAINS to include only the exact sites required.
# Leave BROWSER_JAVASCRIPT_ENABLED=false unless a trusted site needs JS rendering.
npm test
npm run build
npm start
```
Connect an MCP client to `node dist/index.js` using stdio.

## JavaScript rendering mode
Set `BROWSER_JAVASCRIPT_ENABLED=true` only for sites you are authorized to access and trust. This enables client-side rendering and ordinary site scripts, which can make modern web apps render correctly. The browser still blocks non-GET/HEAD HTTP requests, WebSockets, unapproved hostnames and private/reserved DNS destinations. These controls are not a complete read-only guarantee: GET requests and page scripts can still cause side effects. Use a separate disposable container and separate credentials for each project.

JavaScript mode does not bypass Cloudflare challenges, CAPTCHAs, paywalls, login controls, rate limits or other website access restrictions. If a site presents a challenge, use its supported human verification or authorized integration.

## Obscura
Set `BROWSER_CDP_URL` to a trusted CDP endpoint. The server creates a fresh isolated browser context rather than reusing the endpoint's existing profile. For a token-protected Obscura CDP listener, set `OBSCURA_CDP_TOKEN`; the client sends it as an Authorization Bearer header. Never expose CDP directly to the public internet.

The live integration test is opt-in and requires an authorized running endpoint. Obscura v0.2.8 previously failed the strict JavaScript-disabled runtime probe. The new JavaScript-enabled mode is a separate explicit configuration; it does not claim that Obscura passes the hardened-mode probe. Run the manual compatibility workflow against the actual version intended for deployment.

## Isolation
Run a separate server process, OS/container boundary, browser data directory and credentials for each project (AAE, OpenCompany, and the AI IT company). Do not share cookies or browser profiles across projects. CI also starts independent browser-server processes and verifies that cookies created in one process are not visible in another; this checks the application-level process boundary, not the host/container firewall.

## MCP tools
- `browser_open(url)`
- `browser_snapshot()`
- `browser_screenshot()`
- `browser_back()`
- `browser_close()`

## Security limitations
This MVP is intentionally interaction-limited, but it is not guaranteed to be truly read-only: some websites implement state changes through GET requests. JavaScript-enabled mode also runs site scripts. Do not use this browser for sensitive production workflows until the host/container firewall and isolation are deployed and tested.

The URL checks and request interception are defence-in-depth, not a complete SSRF defence. Hostnames can resolve to private addresses, DNS can change, and browser/network stacks can behave unexpectedly. Production deployment MUST use a restricted container/VM and network-level egress firewall rules that block loopback, private, link-local and cloud metadata destinations, including after DNS resolution and redirects. Never expose the browser debugging port publicly. Do not store secrets in source control.

Do not use automation to bypass CAPTCHAs, paywalls, login controls, rate limits or other website security controls. Any future interactive action tools must require an owner-controlled approval service; a tool parameter or agent assertion is not sufficient approval.

## CI
GitHub Actions runs a high-severity npm dependency audit, policy regression tests, nftables syntax validation, Chromium rendering/CDP smoke tests, independent-process cookie-isolation checks and the TypeScript build on pushes and pull requests. Obscura compatibility is isolated in the manually triggered `Obscura compatibility (manual)` workflow. Passing baseline CI does not certify production security.

## DNS and WebSocket checks
Before navigation and each routed HTTP request, the server resolves the hostname and rejects private, loopback, link-local, shared-address, reserved and special-use ranges, including IPv4-mapped IPv6 DNS answers. Ordinary public IPv4 addresses remain allowed. WebSocket connections are blocked. These are additional application checks only: the browser can resolve a hostname again after validation, so DNS rebinding and network-layer behavior still require the deployment firewall described below.

## Host network firewall deployment
A host-level nftables template and application guide are in [deploy/](deploy/README.md). It is not active until an administrator creates the dedicated Docker bridge, applies the rules on the Linux host, and verifies blocked destinations from inside the browser container. Do not treat this project as production-ready until that deployment test passes.
