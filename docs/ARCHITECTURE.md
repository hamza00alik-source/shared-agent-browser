# Architecture and rollout

## MVP boundary
One MCP process controls one browser session. Run separate processes, OS users/containers, data directories and credentials for AAE, OpenCompany and the AI IT company.

## Browser engine
`BROWSER_CDP_URL` connects to an Obscura-compatible CDP endpoint. Default mode uses Playwright Core with local Chromium. The MCP contract is independent of the browser engine.

## Security boundary
The included URL checks are defence-in-depth only. DNS rebinding, redirects, IPv4-mapped IPv6, browser subresources and compromised DNS require network-level egress controls. Production must run in a container/VM with outbound firewall policy and no access to cloud metadata, private subnets, host sockets or internal control planes.

Never expose CDP directly to the internet. Put authentication and TLS at a trusted gateway. Do not persist browser profiles on shared disks. Inject credentials from a secret manager at runtime; do not expose secrets to page content or model prompts.

## Human approval
This MVP intentionally has no send, publish, purchase, payment, account-setting or destructive-action tools. Add them only behind a separate approval service with an auditable owner approval record.

## Compatibility
Test Obscura against this exact MCP contract. If a site fails due to missing browser APIs, route that task to the Chromium fallback. Do not claim all websites are supported.
