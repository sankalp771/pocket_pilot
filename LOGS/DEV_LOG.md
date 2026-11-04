# Dev Log

Rules: no schedule, no estimates, no "in progress". A line is added only when the item is done **and** its evidence file exists. Format: `- [x] <what> — evidence/<file>`.

## Done
- [x] Plan / PRD written and docs corrected to primary sources — docs/PLAN.md
- [x] Phase 0.3 zcash-devtool Docker image built (`--all-features`; needs `docker run -t`) — evidence/0-docker-build.txt
- [x] Phase 0.1 Bitrefill MCP schema dump, 12 tools; docs reconciled (Bearer auth, `package_value`) — evidence/0-mcp-tools.txt, docs/mcp-tools-schema.json
- [x] Phase 0.1 Bitrefill balance checked: 0 in BTC/EUR/USD (Phase 1 blocked until funded) — evidence/0-bitrefill-balance.txt
- [x] Phase 0.2 Airtel India details: `airtel-india`, `"10"` = ₹10.59, `recipient_type: phone_number` — evidence/0-airtel-search.txt, evidence/0-airtel-details.txt
- [x] Phase 0.4 user + agent wallets initialised on public testnet, agent UA in .env — evidence/0-wallets.txt
- [x] Phase 0.5 user wallet funded 0.1 TAZ (faucet txid 4178b404…9b7c, block 4578345) — evidence/0-funding.txt
- [x] Phase 1 code built on branch `phase-1` (mcpClient, fulfil, live test); 21 offline unit tests pass — evidence/1-unit-tests.txt
- [x] Phase 1 live dry run: search + details OK against the live server, stops at balance check (₹10.66 needed, 0 held); nothing bought — evidence/1-dry-run.txt

## Not done (everything else)
See docs/PLAN.md §6 for the phase list. Items move up only with evidence.

Branches (ADR 013): one per phase, merged into `main` only after its gate passes. User pushes via Codex.
- `phase-1`: built, **gate not passed**. Gate steps once funded: `npm run bitrefill:dry-run` → `LIVE=1 npm run test:live:bitrefill` (writes evidence/1-invoice.txt, uses 1 of 5 purchases) → run the CLI cross-verify it prints → evidence/1-cli-verify.txt → merge `phase-1` into `main`.

Phase 0 leftovers (Phase 0 gate otherwise met):
- [ ] Bitrefill balance > 0 (or event credits). Blocks the Phase 1 gate. Check: `node scripts/mcp-call.mjs get-balances --out evidence/0-bitrefill-balance.txt`
- [ ] Confirm the number in `DEMO_PHONE_E164` (set; ends in 77) is an Airtel prepaid line. No MCP tool checks the operator.
- [ ] Phase 0.6 Noir Wallet testnet extension (optional bonus prep, browser, done by the user).
- [ ] Phase 0.7 `git init` + first commit, only after hacking starts.

## Handoff notes for the next session
- Next phase to build is Phase 2 (Zcash rail, no Bitrefill needed) on a new `phase-2` branch cut from `main`. Phase 1's gate runs separately once Bitrefill is funded.
- Phase 1 code: `src/config.js`, `src/bitrefill/mcpClient.js`, `src/bitrefill/fulfil.js`, `tests/live/test1_bitrefill.mjs`; `package.json` is now `"type":"module"`, so the old CommonJS scaffold in `src/` no longer runs (reference only, see src/STATUS.md).
- Jio has only bundle packages (`reliance-jio-india-bundles`); only Airtel is wired up. `.env` `ALLOWED_PRODUCTS=airtel,jio` needs revisiting in Phase 3.
- Bitrefill MCP: `https://api.bitrefill.com/mcp` + `Authorization: Bearer <key>`; `cart_items[].package_value` (not `package_id`). Live schemas: docs/mcp-tools-schema.json.
- `scripts/mcp-call.mjs <tool> '<json>'` calls read-only tools only; it refuses buy-products/update-order/submit-prepayment-step.
- zcash-devtool: always `docker run -t` (use `scripts/zdt.sh` / `scripts/zdt.ps1`), strip ANSI from output; `init` needs a newline piped in. Details: docs/PLAN.md §2, LOGS/DECISIONS.md ADR 005/007.
- Wallets live in `wallets/` (gitignored): user UA in evidence/0-wallets.txt, agent UA in `.env` `AGENT_UA`. User wallet holds 0.1 TAZ spendable (Ironwood).
- Faucet CLI needs Node ≥ 24.7: `docker run --rm node:24-slim npx -y zcash-faucet@1.2.1 <utest1…>` (0.1 TAZ per 24h).
- Old scaffold in `src/` is still unverified and slated for replacement (src/STATUS.md).
