# docker run wrapper for zcash-devtool. Usage: .\scripts\zdt.ps1 wallet -w /wallets/user balance
# -t is required: the image is built with the `tui` feature, which needs a terminal ("os error 11" without it).
# `wallet init` prompts for a mnemonic; pipe a newline via zdt.sh, or answer Enter interactively.
$root = Split-Path -Parent $PSScriptRoot
$image = if ($env:ZDT_IMAGE) { $env:ZDT_IMAGE } else { "pocketpilot/zcash-devtool" }
docker run --rm -t -v "${root}\wallets:/wallets" $image @args
