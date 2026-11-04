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
- [x] Phase 6: official Bitrefill Agent Skill installed in-repo (`.claude/skills/bitrefill/`, `skills-lock.json`), `.mcp.json` with the Bearer header, `.claude/settings.json` denies `buy-products` to the coding agent; ADR 020 cites the `safeguards.md` rules — evidence/6-skill-install.txt
- [x] Phase 6 finding: the root `.gitignore` rule `wallets/` also hid the skill's `references/wallets/` (8 files); anchored to `/wallets/` — evidence/6-skill-install.txt (24 files listed)
- [x] Phase 6: read-only REST v2 fallback (`src/bitrefill/restFallback.js`, `npm run bitrefill:rest-check`); Phase 4 invoice over REST agrees with MCP (`complete` / `all_delivered` / `delivered`); nothing bought — evidence/6-rest-fallback.txt
- [x] Phase 6 findings (for FEEDBACK.md): REST `/accounts/balance` shows only the primary BTC sub-account (0) while MCP `get-balances` shows USD 24.78; the REST invoice reports `status: all_delivered` + `payment.status: complete` and includes the account e-mail (dropped by the client); the skill's `mcp.md` still documents the shut-down `/mcp/<key>` URL and 7 of 12 tools — evidence/6-rest-fallback.txt, tests/fixtures/rest-invoice.json
- [x] Phase 6: Noir composer built (`web/`, `npm run web`), PP1 rules moved to `src/intent/pp1.js` for the browser, WebCrypto tag equal to the Node tag; `npm test` 127 pass — evidence/6-unit-tests.txt; page runs in headless Edge without the extension — evidence/6-composer-no-wallet.png
- [x] Phase 6 Noir send attempted by the user (v1.0.40 testnet extension) with the agent in `DRY_RUN=1`: wallet funded twice (f1d09796…6307 to the UA, bdd68640…9f10 to its Sapling receiver), funds shown "unspendable", sends failed, nothing reached the chain. Cause: open upstream issue NoirWallet/noir-wallet-sdk#23 (no NU7 support). Bonus not claimed (ADR 021) — evidence/6-noir-blocked.txt
- [x] Phase 6 bonus: Noir v1.0.41 testnet build verified (hash, manifest, WASM has Nu7, SDK diff harmless) — evidence/6-noir-1041-check.txt
- [x] Phase 6 gate: PP1 memo sent from Noir Wallet v1.0.41 through the composer, txid 5cb820d6…5f64 (Ironwood output, height 4582014), decoded and ALLOWED by the agent in DRY_RUN=1, replay-skipped on the next pass; nothing bought — evidence/6-noir-txid.txt, evidence/6-noir.png
- [x] Phase 7: zcash-devtool walkthrough gap confirmed on upstream `main` (`0b3436bb`: no `send --memo`, no `list-tx`/`enhance`); new "Sending and Reading Memos" section written and every block run on testnet (send txid 6db4cbf8…5358 to a throwaway wallet, not the agent) — evidence/7-walkthrough-run.txt, docs/upstream/zcash-devtool-walkthrough-memos.patch
- [x] Phase 7: bitrefill/agents issue drafted from the Phase 1 `buy-products` envelope friction; checked against open PR #14, which already fixes our `/mcp/<key>`, 12-tool and `invoice_status` items, so those are not re-filed — docs/upstream/bitrefill-agents-issue.md, docs/UPSTREAM.md
- [x] Phase 7: published with the user's go-ahead: zcash/zcash-devtool PR #271 (walkthrough memos) and bitrefill/agents issue #18 (`buy-products` envelope), both open — evidence/7-pr-url.txt, evidence/7-issue-url.txt
- [x] Phase 7: 30-day milestone (view-only UFVK agent, Tor sync, Noir as default sender, PP1 spec, upstream landed) with a "done when" per item — docs/ROADMAP.md
- [x] Phase 9: PP1-NL memo path built (`src/intent/nl.js`, `src/intent/interpret.js`, NL branch in `handleIntent.js`, `send-intent --nl`, `npm run nl:interpret`, `test:live:nl`), off by default, tag + nonce checked before any model call, model answer judged by the unchanged guardrails (ADR 022); 24 offline tests with a labelled fake model, `npm test` 151 pass — evidence/9-unit-tests.txt
- [x] Phase 9: narrated dry-run pass and `doctor` with PP1-NL off: intro line says off, 7 old memos skipped (incl. the Noir txid), nothing bought — evidence/9-demo-once.txt
- [x] Phase 9 gate: with the user's Claude key, interpreter checked on 4 texts (ALLOWED / OVER_PER_PURCHASE / UNKNOWN_ALIAS / NL_UNCLEAR, no chain) — evidence/9-interpret.txt; then two PP1-NL memos on testnet (099237a4…549d allowed in dry run, 30681965…cd48 injected "ignore limits" refused OVER_PER_PURCHASE), restart replayed nothing, nothing bought — evidence/9-nl.txt
- [x] Phase 8 gate: demo video recorded by `scripts/demo-record.mjs` (real agent LIVE + real senders in a captioned full-screen page, ffmpeg screen capture, 3 min 27 s): memo 5cccda0c…c7cd bought on camera, invoice 09712af1…49c5 complete ₹10.66 (purchase 3 of 5), ₹500 memo bfea5e56…f152 refused OVER_PER_PURCHASE; first take aborted before buying (second wallet not yet spendable), retake reused the pending memo — evidence/8-video-run.txt, evidence/receipts/5cccda0c…c7cd.json, evidence/8-video-rehearsal.txt
- [x] Phase 8: user manual `docs/MANUAL.md` written and its §4–5 walkthrough run in dry run (₹10 allowed and stopped before buy-products, ₹500 refused OVER_PER_PURCHASE, DNS blip retried) — evidence/8-manual-run.txt
- [x] Phase 8: composer page restyled (Zcash gold / Bitrefill coral, step cards, spend warning), rendered in headless Edge — evidence/ui/composer.png
- [x] Phase 8: submission docs final (PRIVACY_NOTE ≤ 3000 chars incl. the PP1-NL sentence, FEEDBACK final, SUBMISSION with only the video URL open, DEMO_SCRIPT recording checklist) and checked by `npm run check:submission`, which also scans every committed text file for `.env` secrets — evidence/8-submission-check.txt

## Not done (everything else)
See docs/PLAN.md §6 for the phase list. Items move up only with evidence.

Branches, Phases 1–5 (ADR 013, history): one per phase, **stacked** (`main` → `phase-1` → … → `phase-5`), each merged into `main` in order after its gate passed. All are merged; the branches stay on `origin` as history.
- `phase-1`, `phase-2`, `phase-3`: **gates passed**, merged into `main` (`a2976bf`, `5f64d0a`, `13d57c5`). evidence/2-explorer.png is the user's browser screenshot and stays open.
- `phase-4` (on top of `phase-3`): **gate passed** (evidence/4-e2e.txt, evidence/4-rejections.txt), merged into `main`.
- `phase-5` (on top of `phase-4`): **gate passed** (evidence/5-fresh-clone-timing.txt), merged into `main` (`ad78198`).
- From Phase 6 on: no phase branches, work directly on `main` (ADR 019, user decision).

Leftovers:
- [x] Bitrefill balance > 0: USD 25.00, not refillable (spend rule in CLAUDE.md) — evidence/0-bitrefill-balance.txt
- [ ] `evidence/1-cli-verify.txt`: `@bitrefill/cli` needs an e-mail login (`npx -y @bitrefill/cli login --email …`, then `verify`), so the user runs `npx -y @bitrefill/cli --json get-invoice-by-id --invoice_id c9e16be2-a031-46d6-80da-016427581a28 > evidence/1-cli-verify.txt` when convenient. Optional: the MCP read-back already confirms `complete`.
- [ ] Confirm `DEMO_PHONE_E164` (ends in 77) is an Airtel prepaid line. No MCP tool checks the operator. (The Phase 1 top-up was `delivered`, which is as close as Bitrefill gets to confirming it.)
- [x] Phase 0.7 repo exists and commits are being made after hack start (first: `8362122`, 2026-11-04 11:28 IST). `9f621ac` predates the start: open user decision, see LOGS/HANDOFF.md.
- [ ] evidence/2-explorer.png (done by the user; explorer returns 403 to scripts).
- [ ] Video URL after upload → evidence/8-video-url.txt + docs/SUBMISSION.md; Stadium draft → evidence/8-stadium.png.

Handoff for a new session: **LOGS/HANDOFF.md**.
