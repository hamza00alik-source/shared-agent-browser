# Host egress firewall

This is a host-level deployment template, not an automatically active firewall. Apply it on the Linux Docker host that runs the browser container. Do not run the browser with host networking.

## 1. Create a dedicated Docker bridge

```sh
docker network create --driver bridge \
  --opt com.docker.network.bridge.name=br-agent-browser \
  browser-egress
```

Connect only the browser container to this network. Do not attach unrelated containers. Do not publish a CDP/debugging port, mount the Docker socket, or use `network_mode: host`.

## 2. Apply the firewall

Requires Linux, Docker bridge networking, nftables and iproute2. Run as root:

```sh
sudo ./deploy/apply-egress-firewall.sh
```

The rules are scoped to traffic entering the host from `br-agent-browser`. They drop traffic to host-local addresses and non-public IPv4/IPv6 ranges, including loopback, RFC1918, shared address space, link-local and cloud metadata ranges. Public HTTPS traffic remains possible; the application's hostname allowlist remains the next restriction layer.

For a differently named bridge:

```sh
sudo BROWSER_BRIDGE_IF=your-bridge-name ./deploy/apply-egress-firewall.sh
```

The script replaces only the dedicated `inet browser_egress` table when re-applied. Review the rules with `sudo nft list table inet browser_egress`.

## 3. Verify from inside the browser container

Confirm a normal public HTTPS request works, then confirm private and metadata destinations fail. Example checks (run inside the browser container):

```sh
curl --connect-timeout 3 https://example.com/
curl --connect-timeout 2 http://169.254.169.254/
curl --connect-timeout 2 http://10.0.0.1/
```

The first request should work. The latter two should fail. Also test the actual host's local addresses and all private IPv6 ranges used in your environment. Do not consider the deployment protected until these checks pass.

## Operational cautions

- These rules protect only forwarded traffic entering through the named bridge. They do not protect host-network containers or traffic routed through another interface.
- Confirm Docker's bridge interface name and firewall backend before applying.
- Persist the rules using your host's normal nftables service after validating them.
- Keep the host's existing firewall policy; this project table adds drops and does not replace a complete host firewall.
- DNS validation in the application is still subject to DNS rebinding/time-of-check gaps. This host firewall is the enforcement layer for prohibited destination ranges.
- This template has not been applied to your host. It requires an administrator with root access and must be verified in the real deployment environment.
