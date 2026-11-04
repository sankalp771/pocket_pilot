# Handoff: start here in a new chat

Read in this order: this file → `CLAUDE.md` (session rules) → `docs/BITREFILL_CREDITS.md` (which phases need Bitrefill credits and how to pass their gates once funded) → `LOGS/DEV_LOG.md` (what is done, with evidence) → `docs/PLAN.md` §2 (verified facts) and §6 (phases and gates) → `LOGS/DECISIONS.md` (ADRs 001–016). Then run `git branch -a` and `git log --oneline --graph --all` to confirm the state below.

Branches stack (ADR 013): `main` → `phase-1` → `phase-2` → `phase-3`. The latest phase branch (`phase-3`) contains all of Phases 1–3.

## Where things stand

| Phase | Branch | Status | Gate |
|---|---|---|---|
| 0 External dependencies | `main` | [VERIFIED] | Passed: tools listed, Airtel `"10"` confirmed, zcash-devtool runs, user wallet has TAZ |
| 1 Bitrefill rail | `phase-1`, merged into `main` (`a2976bf`) | [VERIFIED] | **Passed**: invoice `c9e16be2-a031-46d6-80da-016427581a28` `complete`, delivered (`evidence/1-invoice.txt`). Open: `evidence/1-cli-verify.txt` needs the user's e-mail login to the CLI |
| 2 Zcash rail | `phase-2`, merged into `main` (`5f64d0a`) | [VERIFIED] | **Passed**: PP1 memo round-trip, txid `ed33c8ad…17bb`, 33.6 s to decode (`evidence/2-txid.txt`). `evidence/2-explorer.png` (user, browser) still open |
| 3 Policy engine | `phase-3` (on top of `phase-2`) | [VERIFIED] | **Passed**: `npm test` green (`evidence/3-unit-tests.txt`). Merges right after `phase-2` |
| 4–9 | not created | [PLANNED] | See `docs/PLAN.md` §6 |

Real purchases used so far: **1 of 5** today (Phase 1, 2026-11-04). Bitrefill balance USD 25 → ≈ 24.89, **not refillable**: one purchase per gate, dry run first, no re-runs. User wallet TAZ spent on Phase 2: 2 sends × (10,000 + 10,000 fee) zats; ~0.0996 TAZ left.

## Next actions

1. **Phase 1**: done and merged (`a2976bf`). Only `evidence/1-cli-verify.txt` is open (user: `npx -y @bitrefill/cli login --email …`, `verify`, then `npx -y @bitrefill/cli --json get-invoice-by-id --invoice_id c9e16be2-a031-46d6-80da-016427581a28 > evidence/1-cli-verify.txt`).
2. **Phase 2**: done and merged (`5f64d0a`). `evidence/2-explorer.png` (screenshot of https://testnet.zcashexplorer.app/transactions/ed33c8ad78d597432f68e7d05d0b2e5ebebb505d2c12842f07a5fd2368fe17bb) is a user task and does not block anything.
3. **Phase 3 merge**: re-run `npm test` on `phase-3` after this forward merge, then merge `phase-3` into `main`. Nothing funded is needed.
4. **Phase 4 (connected agent)** lives on `phase-4` (cut from `phase-3`); merge `phase-3` forward into it, then follow its `docs/BITREFILL_CREDITS.md` section: rejections and restart are already proven on-chain, the paired purchase (`LIVE=1 npm run test:e2e:paired`) is the last funded step before `phase-4` merges.

## Working rules (from the user)

- **One branch per phase, stacked**: cut each new phase branch from the previous phase branch, never from `main`; merge into `main` in order, each only after its gate and all earlier gates pass with evidence (ADR 013).
- **Keep `docs/BITREFILL_CREDITS.md` current** for every phase: whether credits are needed, plus the funded gate steps. Commit small and often on the phase branch, and **push it yourself** after committing (user's preference since Phase 2). No force-pushes; `main` is pushed only by an in-order gated merge.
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
- **Memos need `wallet enhance`** (ADR 015): after `sync`, the agent's `list-tx` shows the note but no memo. Loop is `sync` → `enhance` → `list-tx`. Memo lines look like `Memo: Memo::Text("{"v":"PP1",…}")` with raw, unescaped quotes.
- **Explorer blocks scripts**: `testnet.zcashexplorer.app` answers 403 to curl; screenshots must come from a browser.
- **Sender change (untested)**: the user wallet holds one note, and each send returns change that needs confirmations before it can be spent (`send --help`: 3 trusted / 10 untrusted). Sends ~6 min apart worked. Back-to-back sends (needed for Phase 4's rejection memos) have not been tried; space them out or split notes first.
- **Node 22 test runner** doesn't accept a directory: `npm test` uses the glob `"tests/unit/*.test.js"`.
- **Capturing evidence from PowerShell 5.1 garbles UTF-8** (`₹` becomes `â‚¹`). Capture test output through Git Bash (`npm test --silent > evidence/…`).
- **Daily caps vs real prices** (ADR 016): the ledger stores real prices (≈ ₹10.6), so 5 purchases need `DAILY_CAP_INR=60` as well as `MAX_PURCHASES_PER_DAY=5`. Every `buy-products` attempt counts, including failed and timed-out ones.
- **Local `.env` still says `ALLOWED_PRODUCTS=airtel,jio`**: harmless, `policyConfig()` drops Jio. `.env.example` now says `airtel` and adds `ALLOWED_PACKAGES` and `LEDGER_PATH`.

## Environment

Windows 11, PowerShell and Git Bash. Node 22.20, npm 10.9. Docker Desktop on WSL 2, limited by `C:\Users\PC\.wslconfig` (6 GB RAM, 4 CPUs, 4 GB swap). Image `pocketpilot/zcash-devtool` is built locally. Remote: `https://github.com/sankalp771/zc_trial`.

Local-only state (not in git; a fresh clone must recreate it):
- `.env`: Bitrefill key, `DEMO_PHONE_E164` (ends in 77), `AGENT_UA`, `INTENT_SECRET` (64 random hex, generated in Phase 2; sender and agent share it on this machine).
- `wallets/user`, `wallets/agent`: wallet DBs and age keys. User UA is in `evidence/0-wallets.txt`.

## Open decisions for the user

- **Commit `9f621ac`** ("Add PocketPilot planning scaffold") is dated 2026-11-03 15:31 IST, before the 11:00 IST Nov 4 start, and is pushed. Options: ask an organizer whether pre-hack planning docs are acceptable, or rebuild history in a fresh repo with real (current) timestamps and a message saying the docs were prepared beforehand. The agent declined to backdate or forward-date commit timestamps.
- Confirm the `DEMO_PHONE_E164` number is an Airtel prepaid line (no MCP tool checks the operator).
- Optional: install the Noir Wallet testnet extension (Phase 0.6, bonus prep).
- Take the Phase 2 explorer screenshot → `evidence/2-explorer.png`, then approve merging `phase-2`.
