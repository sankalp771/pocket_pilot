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

Branches (ADR 013): one per phase, merged into `main` only after its gate passes.
- `phase-1`: built, **gate not passed** (Bitrefill balance 0). Gate steps: LOGS/HANDOFF.md "Next actions".

Phase 0 leftovers (Phase 0 gate otherwise met):
- [ ] Bitrefill balance > 0 (or event credits). Blocks the Phase 1 gate. Check: `node scripts/mcp-call.mjs get-balances --out evidence/0-bitrefill-balance.txt`
- [ ] Confirm the number in `DEMO_PHONE_E164` (set; ends in 77) is an Airtel prepaid line. No MCP tool checks the operator.
- [ ] Phase 0.6 Noir Wallet testnet extension (optional bonus prep, browser, done by the user).
- [x] Phase 0.7 repo exists and commits are being made after hack start (first: `8362122`, 2026-11-04 11:28 IST). `9f621ac` predates the start: open user decision, see LOGS/HANDOFF.md.

Handoff for a new session: **LOGS/HANDOFF.md**.
