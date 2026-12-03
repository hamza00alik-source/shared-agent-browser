# Architecture and rollout

## MVP boundary
One MCP process controls one browser session. Run separate processes, OS users/containers, data directories and credentials for each agent project.

## Browser engine
`BROWSER_CDP_URL` connects to an Obscura-compatible CDP endpoint. Default mode uses Playwright Core with local Chromium. The MCP contract is independent of the browser engine.

## Security boundary
The application enforces an explicit hostname allowlist, rejects non-HTTP(S), embedded credentials, IP literals and local hostnames, resolves DNS answers and rejects non-public address ranges, blocks non-GET/HEAD requests, disables JavaScript and service workers, and blocks WebSockets. These controls are defence-in-depth only.

DNS validation has a time-of-check/time-of-use gap: the browser may resolve a hostname again after validation. Redirects and browser/network behavior also need network-level enforcement. Production MUST run in a dedicated container/VM and network namespace with egress rules that block loopback, private, shared-address, link-local, reserved and cloud metadata destinations for both IPv4 and IPv6. Apply rules to the browser container's forwarded traffic after routing/NAT, and verify from inside the container that prohibited destinations cannot be reached. Do not rely on application URL checks as the firewall.

Never expose CDP directly to the internet. Do not mount the Docker socket. Do not share browser profiles or credentials between project containers. Inject secrets at runtime and never expose them to page content or model prompts.

## Human approval
This MVP intentionally has no send, publish, purchase, payment, account-setting or destructive-action tools. Add them only behind a separate owner-controlled approval service with an auditable approval record.

## Compatibility
Test Obscura against this exact MCP contract. If a site fails due to missing browser APIs, route that task to the Chromium fallback. Do not claim all websites are supported.
