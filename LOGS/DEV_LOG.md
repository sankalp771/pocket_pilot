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
- [x] Phase 2 PP1 schema, HMAC tag, devtool wrapper, list-tx parser; 25 unit tests pass, parser tested against real captured output — evidence/2-unit-tests.txt, tests/fixtures/list-tx*.txt
- [x] Phase 2 gate: PP1 memo round-trip on public testnet, txid ed33c8ad…17bb, decoded 33.6 s after broadcast, auth valid (branch `phase-2`) — evidence/2-txid.txt
- [x] Phase 2 finding: recipient `list-tx` shows no memo until `wallet enhance` runs (first send 18153491…e808 showed "0 memos" after sync) — tests/fixtures/list-tx-unenhanced.txt
- [x] Phase 3 gate: pure `src/policy/guardrails.js` + atomic `src/policy/ledger.js` + `policyConfig()`; `npm test` 74 pass (28 new: every rejection code, order, replay, restart, crash-mid-purchase) (branch `phase-3`) — evidence/3-unit-tests.txt
- [x] Phase 4 code: `src/agent/` (watcher, handleIntent, receipt, runtime), `npm start`, `tests/live/test3_e2e.mjs`; old CommonJS `src/agent.js` removed; `npm test` 94 pass (branch `phase-4`) — evidence/4-unit-tests.txt
- [x] Phase 4 gate, unfunded half: three rejection memos sent on testnet and rejected by the running agent with real txids (2216…4c05 OVER_PER_PURCHASE, 24ab…d3a5 UNKNOWN_ALIAS, c93d…81df BAD_AUTH), Bitrefill never called; fresh `agent --once` skipped all three — evidence/4-rejections.txt
- [x] Phase 4 finding: the agent wallet already held the Phase 2 memo (authenticated, `pv:"10"`), so a first run would have bought ₹10; the ledger now records `watchFromHeight` on first run (ADR 017) and the run above shows it skipping that memo — evidence/4-rejections.txt

## Not done (everything else)
See docs/PLAN.md §6 for the phase list. Items move up only with evidence.

Branches (ADR 013): one per phase, **stacked** (`main` → `phase-1` → `phase-2` → `phase-3`), merged into `main` in order after each gate passes.
- `phase-1`: built, **gate not passed** (Bitrefill balance 0). Gate steps: docs/BITREFILL_CREDITS.md.
- `phase-2` (on top of `phase-1`): **gate passed** (evidence/2-txid.txt). Merges after `phase-1`, once evidence/2-explorer.png exists.
- `phase-3` (on top of `phase-2`): **gate passed** (evidence/3-unit-tests.txt). Merges after `phase-2`.

Leftovers:
- [ ] Bitrefill balance > 0 (or event credits). Blocks the Phase 1 gate. Check: `node scripts/mcp-call.mjs get-balances --out evidence/0-bitrefill-balance.txt`
- [ ] Confirm `DEMO_PHONE_E164` (ends in 77) is an Airtel prepaid line. No MCP tool checks the operator.
- [ ] Phase 0.6 Noir Wallet testnet extension (optional bonus prep, done by the user).
- [x] Phase 0.7 repo exists and commits are being made after hack start (first: `8362122`, 2026-11-04 11:28 IST). `9f621ac` predates the start: open user decision, see LOGS/HANDOFF.md.
- [ ] evidence/2-explorer.png (done by the user; explorer returns 403 to scripts).

Handoff for a new session: **LOGS/HANDOFF.md**.
