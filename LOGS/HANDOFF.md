# Handoff: start here in a new chat

Read in this order: this file → `CLAUDE.md` (session rules, including the no-refill spend rule) → `docs/BITREFILL_CREDITS.md` (which phases need Bitrefill credits and the exact funded steps) → `LOGS/DEV_LOG.md` (what is done, with evidence) → `docs/PLAN.md` §2 (verified facts) and §6 (phases and gates) → `LOGS/DECISIONS.md` (ADRs 001–018). Then run `git branch -a` and `git log --oneline --graph --all` to confirm the state below.

Branches stack (ADR 013): `main` → `phase-1` → `phase-2` → `phase-3` → `phase-4` → `phase-5`. Phases 1–4 are merged into `main` in order (`main` = `phase-4`). Phase 5 passed its gate on `phase-5` (pushed) and is **not merged yet**: merge `phase-5` into `main` when the user says so. The next phase branch (`phase-6`) is cut from `phase-5`, never from `main`.

## Where things stand

| Phase | Branch | Status | Gate |
|---|---|---|---|
| 0 External dependencies | `main` | [VERIFIED] | Passed: tools listed, Airtel `"10"` confirmed, zcash-devtool runs, user wallet has TAZ |
| 1 Bitrefill rail | `phase-1`, merged (`a2976bf`) | [VERIFIED] | **Passed**: invoice `c9e16be2-a031-46d6-80da-016427581a28` `complete`, delivered (`evidence/1-invoice.txt`). Open: `evidence/1-cli-verify.txt` needs the user's e-mail login to the CLI |
| 2 Zcash rail | `phase-2`, merged (`5f64d0a`) | [VERIFIED] | **Passed**: PP1 memo round-trip, txid `ed33c8ad…17bb`, 33.6 s to decode (`evidence/2-txid.txt`). `evidence/2-explorer.png` (user, browser) still open |
| 3 Policy engine | `phase-3`, merged (`13d57c5`) | [VERIFIED] | **Passed**: `npm test` green (`evidence/3-unit-tests.txt`) |
| 4 Connected agent | `phase-4`, merged | [VERIFIED] | **Passed**: memo txid `699da94e…8d8f` → agent → invoice `ccdd51a2-1d65-46ed-811b-81cb478638f0` `complete`, receipt `evidence/receipts/699da94e…8d8f.json` (`evidence/4-e2e.txt`); 3 on-chain rejections + replay-safe restart (`evidence/4-rejections.txt`); `npm test` 99 pass |
| 5 Easy | `phase-5`, not merged | [VERIFIED] | **Passed**: fresh clone → README only → first memo `d10cc01e…139d` detected in 10 min 9 s, `DRY_RUN=1`, nothing bought (`evidence/5-fresh-clone-timing.txt`); doctor all PASS (`evidence/5-doctor.txt`); `npm test` lint + 110 pass |
| 6–9 | not created | [PLANNED] | See `docs/PLAN.md` §6 |

**Real purchases used: 2 of 5** today (Phase 5 used none) (2026-11-04: Phase 1 `c9e16be2…`, Phase 4 `ccdd51a2…`). Bitrefill balance USD 25 → ≈ 24.78 (≈ $0.13 per ₹10 top-up). **The balance will not be refilled** (user, 2026-11-04): one purchase per gate that needs one, read-only dry run first, never re-run a step whose evidence exists, never retry `buy-products`. Remaining allocation per ADR 011: Phase 8 video (1), reserve (1), stage demo (1).

User wallet TAZ: 6 sends so far × (10,000 + 10,000 fee) zats; ≈ 0.0988 TAZ left (hundreds of intents).

Local state that later phases depend on: `state/ledger.json` (gitignored) holds `watchFromHeight` 4581317, 4 decisions and 1 complete purchase. **Keep it.** Deleting it would make the agent re-decide those txids on the next run (it would still refuse the old Phase 2 memo only if `WATCH_FROM_HEIGHT` is set; otherwise the baseline resets to the chain tip, which is also safe). The daily caps count today's ₹10.65 purchase.

## Next actions

1. **Merge `phase-5` into `main`** when the user approves (gate passed, all earlier gates passed): `git checkout main && git merge --no-ff phase-5 && git push origin main`, then back to `phase-5`.
2. **Phase 6 (Bitrefill breadth + Noir bonus)**, only when the user asks: `git checkout phase-5 && git checkout -b phase-6`. No purchase needed (`docs/BITREFILL_CREDITS.md`).
3. **User tasks, any time** (browser; the explorer returns 403 to scripts): `evidence/4-explorer.png` ← https://testnet.zcashexplorer.app/transactions/699da94e77a47b53a2ef29a8f985926778fe64b9fd2568d79c8145da3d358d8f (submission txid); `evidence/2-explorer.png` ← https://testnet.zcashexplorer.app/transactions/ed33c8ad78d597432f68e7d05d0b2e5ebebb505d2c12842f07a5fd2368fe17bb; `evidence/4-bitrefill-order.png` ← log in at https://www.bitrefill.com/account/ and screenshot order `ccdd51a2…38f0` (delivered) with the phone number masked; `evidence/1-cli-verify.txt` (`npx -y @bitrefill/cli login --email …`, `verify`, then `npx -y @bitrefill/cli --json get-invoice-by-id --invoice_id ccdd51a2-1d65-46ed-811b-81cb478638f0 > evidence/1-cli-verify.txt`, also read-only).
4. **Stadium submission txid**: use `699da94e77a47b53a2ef29a8f985926778fe64b9fd2568d79c8145da3d358d8f` (Ironwood output to the agent UA, linked to a real invoice).

## Working rules (from the user)

- **One branch per phase, stacked**: cut each new phase branch from the previous phase branch, never from `main`; merge into `main` in order, each only after its gate and all earlier gates pass with evidence (ADR 013). When an earlier branch gets new commits, merge it forward into each later branch (conflicts land in the shared logs; keep both sides).
- **Keep `docs/BITREFILL_CREDITS.md` current** for every phase: whether credits are needed, plus the funded gate steps. Commit small and often on the phase branch, and **push it yourself** after committing. No force-pushes; `main` is pushed only by an in-order gated merge.
- **Stop at each phase boundary**: finish the phase, update logs and this file, then wait for the user.
- **Evidence or it didn't happen**: a DEV_LOG line needs an `evidence/` file; `docs/EVIDENCE.md` is the ledger. No mocks presented as results.
- **Never print or commit** the API key, `INTENT_SECRET`, the full phone number (mask to last 2 digits), redemption codes, or the `#…` access fragments of Bitrefill links. `.env`, `wallets/` and `state/` are gitignored. Scan the staged diff for the key, the secret and the phone before every commit.
- **Purchase budget**: 5 Bitrefill phone top-ups per account per day (ADR 011), and the balance is not refillable (see above).

## Gotchas already paid for

- **Bitrefill MCP**: `https://api.bitrefill.com/mcp` with `Authorization: Bearer <key>`. The `/mcp/<key>` URL form is shut down. `buy-products.cart_items[]` uses `package_value` (`package_id` is deprecated). `refill_input` is the number with country code and no `+`. Full schemas: `docs/mcp-tools-schema.json`. `get-product-details` with `currency:"INR"` includes `account_balances` in INR.
- **Live reply shapes differ from the docs** (Phase 1, cost us a confused run but no double purchase): `buy-products` replies `{ response: { invoice_id, payment_info, payment_link }, agent_instructions }`; `get-invoice-by-id` replies a flat invoice whose status is **`invoice_status`** (`unpaid` → `payment_confirmed` → `complete`), with `orders[].status: delivered`. `payment_link`, `checkout_url`, `orders[].access_link` carry access fragments and are redacted. Real replies are in `tests/fixtures/buy-products.json` and `invoice-complete.json`; `fulfil.js` has `unwrap`, `invoiceIdOf`, `statusOf`.
- **Never retry `buy-products`** (ADR 014). `src/bitrefill/mcpClient.js` enforces it. After any error, read the invoice back: `node tests/live/test1_bitrefill.mjs --verify-invoice <id>` (read-only) or `node scripts/mcp-call.mjs list-invoices '{"per_page":5}'`.
- **The Bitrefill CLI logs in by e-mail code** (`login` / `verify`), not by API key, so it is not a scriptable cross-check for an API-key integration.
- **Timings seen**: balance payment confirmed 1.5 s after invoice creation; order delivered 19 s after; the agent's 3 s poll saw `complete` within ~20 s. Memo detection 33.6 s after broadcast with a 15 s poll.
- **Old memos in the agent wallet** (ADR 017): the agent's first run stores `watchFromHeight` (chain tip + 1, or `WATCH_FROM_HEIGHT`) in the ledger and ignores memos mined below it. Without it the Phase 2 memo would have bought ₹10 on the first run.
- **zcash-devtool image** is built with `--all-features`, which includes the `tui` feature: every command needs `docker run -t` or it fails with "os error 11"; output contains ANSI escapes. `wallet init` waits for a mnemonic on stdin, so pipe a newline. Use `scripts/zdt.sh` / `scripts/zdt.ps1`.
- **Git Bash + Docker**: set `MSYS_NO_PATHCONV=1` or container paths like `/wallets/user` get mangled.
- **Faucet**: `npx zcash-faucet` needs Node ≥ 24.7 (dev box has 22.20), so run `docker run --rm node:24-slim npx -y zcash-faucet@1.2.1 <utest1…>`. 0.1 TAZ per 24 h; proof-of-work takes ~4 min.
- **Memos need `wallet enhance`** (ADR 015): after `sync`, the agent's `list-tx` shows the note but no memo. Loop is `sync` → `enhance` → `list-tx`. Memo lines look like `Memo: Memo::Text("{"v":"PP1",…}")` with raw, unescaped quotes.
- **Explorer blocks scripts**: `testnet.zcashexplorer.app` answers 403 to curl; screenshots must come from a browser.
- **Sender change**: each send returns change that needs confirmations before it can be spent. Sends 4 min apart worked every time in Phase 4 (`tests/live/test3_e2e.mjs` spaces them); back-to-back sends are still untried.
- **Node 22 test runner** doesn't accept a directory: `npm test` uses the glob `"tests/unit/*.test.js"`.
- **Capturing evidence from PowerShell 5.1 garbles UTF-8** (`₹` becomes `â‚¹`). Capture test output through Git Bash (`npm test --silent > evidence/…`).
- **Daily caps vs real prices** (ADR 016): the ledger stores real prices (≈ ₹10.65), so 5 purchases need `DAILY_CAP_INR=60` as well as `MAX_PURCHASES_PER_DAY=5`. Every `buy-products` attempt counts, including failed and timed-out ones.
- **Local `.env` still says `ALLOWED_PRODUCTS=airtel,jio`**: harmless, `policyConfig()` drops Jio. `.env.example` says `airtel` and adds `ALLOWED_PACKAGES`, `LEDGER_PATH`, `WATCH_FROM_HEIGHT`.
- **Bash tool + `cat >` without a heredoc hangs** (waits on stdin). Use heredocs or the Write tool.
- **`DRY_RUN`** (ADR 018): `.env.example` ships `DRY_RUN=1`; the dev `.env` has **no** `DRY_RUN`, so `npm start` / `npm run demo` here are LIVE. Prefix `DRY_RUN=1` (a shell variable beats `.env`) for any run that must not buy. A txid handled in dry-run mode is in the ledger and never buys later.
- **Prebuilt image**: `docker.io/sankalp771/pocketpilot-zcash-devtool:1` (public, linux/amd64, digest `3665fec6…` = the Phase 0 build). `setup` pulls it and tags it `pocketpilot/zcash-devtool`. `docker rmi` leaves layers in Docker Desktop's content store, so a re-pull on this box is not a cold download.
- **`wallet balance` output** is a Rust debug dump followed by summary lines (`Balance:`, `Sapling/Orchard/Ironwood Spendable:`); `parseBalance` reads the summary. Spendable is 0 until the wallet is synced; doctor syncs first.
- **Fresh TAZ needs ~4 min of confirmations** before it is spendable (Phase 5: faucet drip 0.1 TAZ received at doctor run 3, spendable at run 9, 20 s apart). The faucet's 24 h limit appears to be per address: a new address got a drip ~22.5 h after our Phase 0 drip.
- **Don't run `doctor` while the agent is running**: both sync the same wallet DB.

## Environment

Windows 11, PowerShell and Git Bash. Node 22.20, npm 10.9. Docker Desktop on WSL 2, limited by `C:\Users\PC\.wslconfig` (6 GB RAM, 4 CPUs, 4 GB swap). Image `pocketpilot/zcash-devtool` is built locally. Remote: `https://github.com/sankalp771/zc_trial`.

Local-only state (not in git; a fresh clone must recreate it):
- `.env`: Bitrefill key, `DEMO_PHONE_E164` (ends in 77), `AGENT_UA`, `INTENT_SECRET` (64 random hex, generated in Phase 2; sender and agent share it on this machine).
- `wallets/user`, `wallets/agent`: wallet DBs and age keys. User UA is in `evidence/0-wallets.txt`.
- `state/ledger.json`: see "Local state" above.
- `D:\tmp\pp-judge`: the Phase 5 fresh clone, with its own wallets (user ≈ 0.0998 TAZ after one intent), its own `.env` (`DRY_RUN=1`, copies of the key and phone) and ledger. Safe to delete; nothing else uses it.

## Open decisions for the user

- **Commit `9f621ac`** ("Add PocketPilot planning scaffold") is dated 2026-11-03 15:31 IST, before the 11:00 IST Nov 4 start, and is pushed. Options: ask an organizer whether pre-hack planning docs are acceptable, or rebuild history in a fresh repo with real (current) timestamps and a message saying the docs were prepared beforehand. The agent declined to backdate or forward-date commit timestamps.
- The `DEMO_PHONE_E164` line received two delivered Airtel top-ups today, which settles the "is it Airtel prepaid" question in practice.
- Optional: install the Noir Wallet testnet extension (Phase 0.6, bonus prep for Phase 6).
- Browser screenshots: `evidence/4-explorer.png`, `evidence/2-explorer.png`, `evidence/4-bitrefill-order.png` (links in "Next actions" 2). Rows for them already exist in `docs/EVIDENCE.md` as [PLANNED] (user).
