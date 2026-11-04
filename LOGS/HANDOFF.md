# Handoff: start here in a new chat

Read in this order: this file → `LOGS/DEV_LOG.md` (what is done, with evidence) → `docs/PLAN.md` §2 (verified facts) and §6 (phases and gates) → `LOGS/DECISIONS.md` (ADRs 001–014). Then run `git branch -a` and `git log --oneline --graph --all` to confirm the state below.

## Where things stand

| Phase | Branch | Status | Gate |
|---|---|---|---|
| 0 External dependencies | `main` | [VERIFIED] | Passed: tools listed, Airtel `"10"` confirmed, zcash-devtool runs, user wallet has TAZ |
| 1 Bitrefill rail | `phase-1` | [VERIFIED] | **Passed**: invoice `c9e16be2-a031-46d6-80da-016427581a28` `complete`, delivered (`evidence/1-invoice.txt`). Open: `evidence/1-cli-verify.txt` needs the user's e-mail login to the CLI |
| 2 Zcash rail | not created | [PLANNED] | Memo round-trips on public testnet |
| 3–9 | not created | [PLANNED] | See `docs/PLAN.md` §6 |

Real purchases used so far: **1 of 5** today (Phase 1, 2026-11-04). Bitrefill balance USD 25 → ≈ 24.89, **not refillable**: one purchase per gate, dry run first, no re-runs.

## Next actions

1. **Phase 1 gate, once the user says Bitrefill is funded** (on `phase-1`):
   1. `node scripts/mcp-call.mjs get-balances --out evidence/0-bitrefill-balance.txt` and confirm a sub-account covers ~₹11.
   2. `npm run bitrefill:dry-run` (buys nothing; rewrites `evidence/1-dry-run.txt`).
   3. `LIVE=1 npm run test:live:bitrefill`. This spends 1 of 5 purchases, writes `evidence/1-invoice.txt`, and refuses to run again once that file exists.
   4. Run the CLI cross-verify command it prints → `evidence/1-cli-verify.txt`.
   5. Update `docs/EVIDENCE.md`, `LOGS/DEV_LOG.md`, the Phase 1 status line in `docs/PLAN.md`, then merge `phase-1` into `main`.
2. **Phase 2 (no Bitrefill needed)**, only when the user asks: `git checkout main && git checkout -b phase-2`, then follow `docs/PLAN.md` §6 Phase 2. Notes:
   - `src/zcash/devtool.js` must run `docker run -t` and strip ANSI escapes (see Gotchas).
   - Capture a real `list-tx` output containing a memo into `tests/fixtures/list-tx.txt` before writing `memoParser.js`.
   - The user wallet holds 0.1 TAZ (enough for hundreds of 10,000-zat intents). Send to `AGENT_UA` from `.env`.
   - Delete the old `src/zcashClient.js` and `src/zcashWatcher.js` in this phase.

## Working rules (from the user)

- **One branch per phase**, cut from `main`, merged only after its gate passes with evidence (ADR 013). Commit small and often on the phase branch. The user normally pushes via Codex; push only when asked.
- **Stop at each phase boundary**: finish the phase, update logs and this file, then wait for the user.
- **Evidence or it didn't happen**: a DEV_LOG line needs an `evidence/` file; `docs/EVIDENCE.md` is the ledger. No mocks presented as results.
- **Never print or commit** the API key, the full phone number (mask to last 2 digits) or redemption codes. `.env`, `wallets/` and `state/` are gitignored.
- **Purchase budget**: 5 Bitrefill phone top-ups per account per day (ADR 011).

## Gotchas already paid for

- **Bitrefill MCP**: `https://api.bitrefill.com/mcp` with `Authorization: Bearer <key>`. The `/mcp/<key>` URL form is shut down. `buy-products.cart_items[]` uses `package_value` (`package_id` is deprecated). `refill_input` is the number with country code and no `+`. Read tools return JSON. Full schemas: `docs/mcp-tools-schema.json`. `get-product-details` with `currency:"INR"` includes `account_balances` in INR.
- **Products**: `airtel-india`, package `"10"` ≈ ₹10.6 (moves with FX). Jio has only bundle packages, so it is not wired up.
- **Never retry `buy-products`** (ADR 014). `src/bitrefill/mcpClient.js` already enforces this.
- **zcash-devtool image** is built with `--all-features`, which includes the `tui` feature: every command needs `docker run -t` or it fails with "os error 11"; output contains ANSI escapes. `wallet init` waits for a mnemonic on stdin, so pipe a newline. Use `scripts/zdt.sh` / `scripts/zdt.ps1`.
- **Git Bash + Docker**: set `MSYS_NO_PATHCONV=1` or container paths like `/wallets/user` get mangled.
- **Faucet**: `npx zcash-faucet` needs Node ≥ 24.7 (dev box has 22.20), so run `docker run --rm node:24-slim npx -y zcash-faucet@1.2.1 <utest1…>`. 0.1 TAZ per 24 h; proof-of-work takes ~4 min.
- **Node 22 test runner** doesn't accept a directory: `npm test` uses the glob `"tests/unit/*.test.js"`.

## Environment

Windows 11, PowerShell and Git Bash. Node 22.20, npm 10.9. Docker Desktop on WSL 2, limited by `C:\Users\PC\.wslconfig` (6 GB RAM, 4 CPUs, 4 GB swap). Image `pocketpilot/zcash-devtool` is built locally. Remote: `https://github.com/sankalp771/zc_trial`.

Local-only state (not in git; a fresh clone must recreate it):
- `.env`: Bitrefill key, `DEMO_PHONE_E164` (ends in 77), `AGENT_UA`.
- `wallets/user`, `wallets/agent`: wallet DBs and age keys. User UA is in `evidence/0-wallets.txt`.

## Open decisions for the user

- **Commit `9f621ac`** ("Add PocketPilot planning scaffold") is dated 2026-11-03 15:31 IST, before the 11:00 IST Nov 4 start, and is pushed. Options: ask an organizer whether pre-hack planning docs are acceptable, or rebuild history in a fresh repo with real (current) timestamps and a message saying the docs were prepared beforehand. The agent declined to backdate or forward-date commit timestamps.
- Confirm the `DEMO_PHONE_E164` number is an Airtel prepaid line (no MCP tool checks the operator).
- Optional: install the Noir Wallet testnet extension (Phase 0.6, bonus prep).
