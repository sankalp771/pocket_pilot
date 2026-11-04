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
- [x] Phase 1 live dry run (unfunded): search + details OK against the live server, stops at balance check (₹10.66 needed, 0 held); nothing bought — evidence/1-dry-run.txt (since overwritten by the funded dry run below)
- [x] Phase 2 PP1 schema, HMAC tag, devtool wrapper, list-tx parser; 25 unit tests pass, parser tested against real captured output — evidence/2-unit-tests.txt, tests/fixtures/list-tx*.txt
- [x] Phase 2 gate: PP1 memo round-trip on public testnet, txid ed33c8ad…17bb, decoded 33.6 s after broadcast, auth valid (branch `phase-2`) — evidence/2-txid.txt
- [x] Phase 2 finding: recipient `list-tx` shows no memo until `wallet enhance` runs (first send 18153491…e808 showed "0 memos" after sync) — tests/fixtures/list-tx-unenhanced.txt
- [x] Phase 3 gate: pure `src/policy/guardrails.js` + atomic `src/policy/ledger.js` + `policyConfig()`; `npm test` 74 pass when built, 79 after the Phase 1 forward merge (28 new: every rejection code, order, replay, restart, crash-mid-purchase) (branch `phase-3`) — evidence/3-unit-tests.txt
- [x] Bitrefill account funded by the user: USD 25.00 on the balance; dry run shows ₹10.65 payable from USD — evidence/0-bitrefill-balance.txt, evidence/1-dry-run.txt
- [x] Phase 1 gate: real ₹10 Airtel top-up through the hosted MCP, invoice `c9e16be2-a031-46d6-80da-016427581a28`, balance payment confirmed in 1.5 s, order `delivered` in 19 s (purchase 1 of 5) — evidence/1-invoice-error.txt (buy-products reply), evidence/1-invoice.txt (read-back, `invoice_status: complete`)
- [x] Phase 1 finding: the live `buy-products` reply is `{ response: { invoice_id, … }, agent_instructions }` and `get-invoice-by-id` reports `invoice_status`, not `status`; the first run therefore ended `NO_INVOICE_ID` after paying. Not retried (ADR 014). `fulfil.js` now unwraps `response`, reads `invoice_status`, and redacts `payment_link` / `checkout_url` / `access_link` (they carry access fragments); 26 unit tests pin the real shapes — evidence/1-unit-tests.txt, tests/fixtures/buy-products.json, tests/fixtures/invoice-complete.json
- [x] `phase-1` merged into `main` (`a2976bf`) after its gate passed — evidence/1-invoice.txt
- [x] `phase-2` merged into `main` (`5f64d0a`) after its gate passed — evidence/2-txid.txt
- [x] Phase 4 code: `src/agent/` (watcher, handleIntent, receipt, runtime), `npm start`, `tests/live/test3_e2e.mjs`; old CommonJS `src/agent.js` removed; `npm test` 94 pass when built, 99 after the forward merges (branch `phase-4`) — evidence/4-unit-tests.txt
- [x] Phase 4 gate, unfunded half: three rejection memos sent on testnet and rejected by the running agent with real txids (2216…4c05 OVER_PER_PURCHASE, 24ab…d3a5 UNKNOWN_ALIAS, c93d…81df BAD_AUTH), Bitrefill never called; fresh `agent --once` skipped all three — evidence/4-rejections.txt
- [x] Phase 4 finding: the agent wallet already held the Phase 2 memo (authenticated, `pv:"10"`), so a first run would have bought ₹10; the ledger now records `watchFromHeight` on first run (ADR 017) and the run above shows it skipping that memo — evidence/4-rejections.txt
- [x] Phase 4 gate, funded half: memo txid 699da94e…8d8f sent on testnet, detected by the agent, `ALLOWED`, bought ₹10.65 (invoice ccdd51a2…38f0, `complete`, `delivered`), receipt links txid ↔ invoice, fresh process replayed nothing (purchase 2 of 5; `npm test` 99 pass after the forward merges) — evidence/4-e2e.txt, evidence/receipts/699da94e…8d8f.json, evidence/4-unit-tests.txt
- [x] Phase 5 code: `npm run setup` / `faucet` / `doctor` / `demo`, `DRY_RUN` (default on in `.env.example`), `scripts/lint-no-fake.mjs` first in `npm test`; lint caught a realistic phone example in a `fulfil.js` comment (replaced); `npm test` 110 pass (branch `phase-5`) — evidence/5-unit-tests.txt
- [x] Phase 5: `npm run doctor` all 17 checks PASS on the dev box, read-only — evidence/5-doctor.txt; narrated demo pass skipped all 6 old memos — evidence/5-demo-once.txt
- [x] Phase 5 finding: the source build of the zcash-devtool image (~28 min) alone exceeds the 15-min README target; the image is now published as `docker.io/sankalp771/pocketpilot-zcash-devtool:1` (same digest, anonymous pull OK) and `setup` pulls it (ADR 018) — evidence/5-image-push.txt
- [x] Phase 5 finding: `wallet balance` now prints a Rust debug dump followed by the summary lines (`Balance:`, `<pool> Spendable:`), not only the short form seen in Phase 0; `parseBalance` reads the summary — tests/fixtures/balance-user.txt
- [x] Phase 5 gate: fresh clone into D:\tmp\pp-judge, README only, new wallets, `DRY_RUN=1`: first memo (d10cc01e…139d) detected in 10 min 9 s of command time; faucet 260 s and TAZ confirmations 227 s dominate; nothing bought (still 2 of 5) — evidence/5-fresh-clone-timing.txt

## Not done (everything else)
See docs/PLAN.md §6 for the phase list. Items move up only with evidence.

Branches (ADR 013): one per phase, **stacked** (`main` → `phase-1` → `phase-2` → `phase-3` → `phase-4`), merged into `main` in order after each gate passes.
- `phase-1`, `phase-2`, `phase-3`: **gates passed**, merged into `main` (`a2976bf`, `5f64d0a`, `13d57c5`). evidence/2-explorer.png is the user's browser screenshot and stays open.
- `phase-4` (on top of `phase-3`): **gate passed** (evidence/4-e2e.txt, evidence/4-rejections.txt), merged into `main`.
- `phase-5` (on top of `phase-4`): **gate passed** (evidence/5-fresh-clone-timing.txt), merged into `main` (`ad78198`).
- From Phase 6 on: no phase branches, work directly on `main` (ADR 019, user decision).

Leftovers:
- [x] Bitrefill balance > 0: USD 25.00, not refillable (spend rule in CLAUDE.md) — evidence/0-bitrefill-balance.txt
- [ ] `evidence/1-cli-verify.txt`: `@bitrefill/cli` needs an e-mail login (`npx -y @bitrefill/cli login --email …`, then `verify`), so the user runs `npx -y @bitrefill/cli --json get-invoice-by-id --invoice_id c9e16be2-a031-46d6-80da-016427581a28 > evidence/1-cli-verify.txt` when convenient. Optional: the MCP read-back already confirms `complete`.
- [ ] Confirm `DEMO_PHONE_E164` (ends in 77) is an Airtel prepaid line. No MCP tool checks the operator. (The Phase 1 top-up was `delivered`, which is as close as Bitrefill gets to confirming it.)
- [ ] Phase 0.6 Noir Wallet testnet extension (optional bonus prep, done by the user).
- [x] Phase 0.7 repo exists and commits are being made after hack start (first: `8362122`, 2026-11-04 11:28 IST). `9f621ac` predates the start: open user decision, see LOGS/HANDOFF.md.
- [ ] evidence/2-explorer.png (done by the user; explorer returns 403 to scripts).

Handoff for a new session: **LOGS/HANDOFF.md**.
