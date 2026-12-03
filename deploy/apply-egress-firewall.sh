#!/bin/sh
set -eu

BRIDGE_IF="${BROWSER_BRIDGE_IF:-br-agent-browser}"

case "$BRIDGE_IF" in
  ""|*[!A-Za-z0-9_.-]*)
    echo "Invalid bridge interface name" >&2
    exit 2
    ;;
esac

if [ "$(id -u)" -ne 0 ]; then
  echo "Run this script as root (for example: sudo $0)." >&2
  exit 1
fi
command -v nft >/dev/null 2>&1 || { echo "nftables (nft) is required." >&2; exit 1; }
command -v ip >/dev/null 2>&1 || { echo "iproute2 (ip) is required." >&2; exit 1; }
ip link show "$BRIDGE_IF" >/dev/null 2>&1 || {
  echo "Bridge $BRIDGE_IF does not exist. Create the dedicated Docker bridge first." >&2
  exit 1
}

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
TMP_FILE=$(mktemp)
trap 'rm -f "$TMP_FILE"' EXIT HUP INT TERM

# Submit delete+replace as one nftables transaction. If parsing fails, the
# existing table remains in place instead of leaving the host unprotected.
if nft list table inet browser_egress >/dev/null 2>&1; then
  printf '%s\n' 'delete table inet browser_egress' > "$TMP_FILE"
fi
sed "s/br-agent-browser/$BRIDGE_IF/g" "$SCRIPT_DIR/nftables-browser-egress.nft" >> "$TMP_FILE"
nft -f "$TMP_FILE"
nft list table inet browser_egress
