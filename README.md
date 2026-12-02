# Shared Agent Browser

A free-first browser-control MCP server shared by separate AI-agent projects. It provides a stable browser interface while allowing the underlying engine to be Playwright/Chromium or an Obscura-compatible CDP endpoint.

> MVP scaffold only. It is not a production security boundary or hosted multi-tenant service.

## Features
- MCP tools for navigation, page snapshots, CSS clicks, form filling, screenshots, back navigation and closing the session.
- Playwright Core with local Chromium by default; optional Obscura CDP connection.
- Optional hostname allowlist.
- No tools for sending, publishing, purchasing, refunds or other external commitments.

## Requirements
- Node.js 20+
- Chromium installed with `npx playwright install chromium`, or an Obscura instance exposing a compatible CDP endpoint.

## Quick start
```bash
npm install
npx playwright install chromium
cp .env.example .env
npm run build
npm start
```
Connect an MCP client to `node dist/index.js` using stdio.

## Obscura
Set `BROWSER_CDP_URL` to a trusted local/private CDP endpoint. Never expose CDP directly to the public internet.

## Isolation
Run a separate server process, OS/container boundary, browser data directory and credentials for each project (AAE, OpenCompany, and the AI IT company). Do not share cookies or browser profiles across projects.

## MCP tools
- `browser_open(url)`
- `browser_snapshot()`
- `browser_click(selector)`
- `browser_fill(selector, value)`
- `browser_screenshot()`
- `browser_back()`
- `browser_close()`

## Security limitations
The URL checks are defence-in-depth, not a complete SSRF defence. DNS rebinding, redirects, IPv4-mapped IPv6, subresources and compromised DNS require network-level egress controls. Run in a restricted container/VM with firewall rules that block private networks and cloud metadata. Never store secrets in source control.

Do not use automation to bypass CAPTCHAs, paywalls, login controls, rate limits or other website security controls. Require owner approval before sending messages, publishing, purchases, refunds, account changes or external commitments.

## CI
GitHub Actions runs the TypeScript build on pushes and pull requests. Passing CI does not certify browser compatibility or production security.
