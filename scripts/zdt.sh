#!/usr/bin/env sh
# docker run wrapper for zcash-devtool. Usage: scripts/zdt.sh wallet -w /wallets/user balance
# -t is required: the image is built with the `tui` feature, which needs a terminal ("os error 11" without it).
# `wallet init` prompts for a mnemonic; feed Enter to generate one:
#   docker run --rm -t -v "$PWD/wallets:/wallets" --entrypoint sh pocketpilot/zcash-devtool \
#     -c 'echo | zcash-devtool wallet -w /wallets/user init --name user -i /wallets/user/key.txt -n test -s zecrocks'
root="$(cd "$(dirname "$0")/.." && { pwd -W 2>/dev/null || pwd; })"
MSYS_NO_PATHCONV=1 exec docker run --rm -t -v "$root/wallets:/wallets" "${ZDT_IMAGE:-pocketpilot/zcash-devtool}" "$@"
