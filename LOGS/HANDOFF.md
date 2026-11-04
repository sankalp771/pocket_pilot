# Handoff: start here in a new chat

Read in this order: this file → `CLAUDE.md` (session rules) → `docs/BITREFILL_CREDITS.md` (which phases need Bitrefill credits and how to pass their gates once funded) → `LOGS/DEV_LOG.md` (what is done, with evidence) → `docs/PLAN.md` §2 (verified facts) and §6 (phases and gates) → `LOGS/DECISIONS.md` (ADRs 001–016). Then run `git branch -a` and `git log --oneline --graph --all` to confirm the state below.

Branches stack (ADR 013): `main` → `phase-1` → `phase-2` → `phase-3`. The latest phase branch (`phase-3`) contains all of Phases 1–3.

## Where things stand

| Phase | Branch | Status | Gate |
|---|---|---|---|
| 0 External dependencies | `main` | [VERIFIED] | Passed: tools listed, Airtel `"10"` confirmed, zcash-devtool runs, user wallet has TAZ |
| 1 Bitrefill rail | `phase-1` | [BUILT], not merged | **Not passed**: needs a real invoice `complete`. Blocked only by the Bitrefill balance being 0 |
| 2 Zcash rail | `phase-2` (on top of `phase-1`) | [VERIFIED], not merged | **Passed**: PP1 memo round-trip, txid `ed33c8ad…17bb`, 33.6 s to decode (`evidence/2-txid.txt`). Before merge: `evidence/2-explorer.png` (user, browser) **and** `phase-1` merged first |
| 3 Policy engine | `phase-3` (on top of `phase-2`) | [VERIFIED], not merged | **Passed**: `npm test` 74 pass (`evidence/3-unit-tests.txt`). Merges right after `phase-2` |
| 4–9 | not created | [PLANNED] | See `docs/PLAN.md` §6 |

Real purchases used so far: **0 of 5** per day. User wallet TAZ spent on Phase 2: 2 sends × (10,000 + 10,000 fee) zats; ~0.0996 TAZ left.

## Next actions

1. **Phase 1 gate, once the user says Bitrefill is funded** (on `phase-1`):
   1. `node scripts/mcp-call.mjs get-balances --out evidence/0-bitrefill-balance.txt` and confirm a sub-account covers ~₹11.
   2. `npm run bitrefill:dry-run` (buys nothing; rewrites `evidence/1-dry-run.txt`).
   3. `LIVE=1 npm run test:live:bitrefill`. This spends 1 of 5 purchases, writes `evidence/1-invoice.txt`, and refuses to run again once that file exists.
   4. Run the CLI cross-verify command it prints → `evidence/1-cli-verify.txt`.
   5. Update `docs/EVIDENCE.md`, `LOGS/DEV_LOG.md`, the Phase 1 status line in `docs/PLAN.md` and `docs/BITREFILL_CREDITS.md`, then merge `phase-1` into `main`.
   6. Merge `phase-1` forward into `phase-2`, then `phase-2` into `phase-3` (and any later phase branches, in order). Expect small conflicts in the shared logs; keep both sides.
2. **Phase 2 merge**, after Phase 1 is merged: once the user adds `evidence/2-explorer.png` (screenshot of https://testnet.zcashexplorer.app/transactions/ed33c8ad78d597432f68e7d05d0b2e5ebebb505d2c12842f07a5fd2368fe17bb), mark that EVIDENCE row [VERIFIED] and merge `phase-2` into `main`.
3. **Phase 3 merge**, right after Phase 2: re-run `npm test` on `phase-3` (after the forward merges) and merge `phase-3` into `main`. Nothing funded is needed.
4. **Phase 4 (connected agent)**, only when the user asks: `git checkout phase-3 && git checkout -b phase-4` (stacked, never from `main`). Build `watcher.js` (sync → enhance → list-tx → `incomingMemos` from `src/zcash/memoParser.js`, skip `ledger.hasTxid`), `handleIntent.js` (`evaluate` with `policyConfig()` → `openLedger(ledgerPath()).recordDecision` **before** `buy-products` → `fulfil({ maxInr: decision.maxInr })` → `settlePurchase` with the real `priceInr`; `FulfilError` before `buy-products` settles as `not_bought`, `POLL_TIMEOUT` as `incomplete`, `INVOICE_FAILED` as `failed`), `receipt.js` (`usage()` gives the remaining cap). Replace the old CommonJS `src/agent.js` and `src/tests/test3_connected_loop.js`. Rejection memos can be proven on-chain unfunded; the paired purchase needs funding. Update `docs/BITREFILL_CREDITS.md` Phase 4 with exact commands.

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
