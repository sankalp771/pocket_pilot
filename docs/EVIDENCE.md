# Evidence Ledger

Rule: a row may only be added when the artifact file exists in `evidence/` and was produced by running the command shown. No row, no claim. Mask phone numbers (last 2 digits only). Never store redemption data.

| Phase | Claim | Command run | Artifact | Public link | Status |
|---|---|---|---|---|---|
| 0 | Hosted MCP tools listed (12) | `node scripts/mcp-dump-tools.mjs` | `evidence/0-mcp-tools.txt`, `docs/mcp-tools-schema.json` | — | [VERIFIED] |
| 0 | Bitrefill balance checked (0 in BTC/EUR/USD) | `node scripts/mcp-call.mjs get-balances` | `evidence/0-bitrefill-balance.txt` | — | [VERIFIED] |
| 0 | Airtel ₹10 package + recipient_type confirmed | `node scripts/mcp-call.mjs search-products / get-product-details` | `evidence/0-airtel-search.txt`, `evidence/0-airtel-details.txt` | — | [VERIFIED] |
| 0 | zcash-devtool image built | `docker build -f docker/zcash-devtool.Dockerfile …` | `evidence/0-docker-build.txt` | — | [VERIFIED] |
| 0 | Wallets initialised; agent UA | `zdt wallet … init / list-addresses / sync / balance` | `evidence/0-wallets.txt` | — | [VERIFIED] |
| 0 | User wallet funded (0.1 TAZ, faucet) | `npx zcash-faucet@1.2.1 …`, `zdt wallet … balance` | `evidence/0-funding.txt` | [faucet tx](https://testnet.zcashexplorer.app/transactions/4178b404d07143af1126745c9e0d4f072e338231351df1a2c70763df36ff9b7c) | [VERIFIED] |
| 1 | Bitrefill client + fulfil unit tests green (26, incl. 5 pinned to the real `buy-products` / `get-invoice-by-id` shapes captured below) | `npm test` | `evidence/1-unit-tests.txt`, `tests/fixtures/buy-products.json`, `tests/fixtures/invoice-complete.json` | — | [VERIFIED] (branch `phase-1`) |
| 1 | Live dry run with the funded account: ₹10.65 payable from the USD balance, nothing bought | `npm run bitrefill:dry-run` | `evidence/1-dry-run.txt` | — | [VERIFIED] (branch `phase-1`) |
| 1 | Real purchase via hosted MCP: `buy-products` paid from balance, invoice `c9e16be2-a031-46d6-80da-016427581a28`, payment confirmed 1.5 s later, order `delivered` 19 s later. The run itself stopped with `NO_INVOICE_ID` because the live reply wraps the invoice in `response` (fixed afterwards; no retry, ADR 014) | `LIVE=1 npm run test:live:bitrefill` | `evidence/1-invoice-error.txt` (the `buy-products` request + reply, redacted) | — | [VERIFIED] (branch `phase-1`), purchase 1 of 5 |
| 1 | Same invoice read back: `invoice_status: complete`, `orders_delivery_status: all_delivered`, paid USD 0.11 from balance | `node tests/live/test1_bitrefill.mjs --verify-invoice c9e16be2-a031-46d6-80da-016427581a28` (read-only) | `evidence/1-invoice.txt` | — | [VERIFIED] (branch `phase-1`) |
| 1 | Same invoice verified via `@bitrefill/cli` | `npx -y @bitrefill/cli --json get-invoice-by-id --invoice_id …` | `evidence/1-cli-verify.txt` | — | [PLANNED]: the CLI authenticates by e-mail code (`bitrefill login`), not by API key, so this needs the user at a terminal; the read-back above is the second source for now |
| 2 | Memo round-trip on public testnet: PP1 memo sent user→agent, decoded after sync+enhance, auth tag valid, 33.6 s broadcast→decoded | `LIVE=1 npm run test:live:memo` | `evidence/2-txid.txt` | [ed33c8ad…17bb](https://testnet.zcashexplorer.app/transactions/ed33c8ad78d597432f68e7d05d0b2e5ebebb505d2c12842f07a5fd2368fe17bb) | [VERIFIED] |
| 2 | Explorer screenshot of the same txid | browser (explorer returns 403 to scripts) | `evidence/2-explorer.png` | same | [PLANNED] |
| 2 | Memo parser + PP1 schema unit tests (25 pass, parser tested on real captured list-tx) | `npm test` | `evidence/2-unit-tests.txt` | — | [VERIFIED] |
| 3 | Guardrail + ledger unit tests green (79 pass in total after the Phase 1 forward merge, 28 are Phase 3's own): every rejection code, evaluation order, IST day rollover, txid/nonce replay, persistence across restart, crash after the pending write, atomic writes, corrupt ledger refused | `npm test` | `evidence/3-unit-tests.txt` | — | [VERIFIED] (branch `phase-3`) |
| 4 | Agent loop unit tests green (94 pass in total, 20 new: decision saved before `buy-products`, every settlement outcome, watcher replay/unmined/baseline skips, receipt has no PII) | `npm test` | `evidence/4-unit-tests.txt` | — | [VERIFIED] (branch `phase-4`) |
| 4 | Three on-chain rejections by the running agent (over-cap → `OVER_PER_PURCHASE`, unknown alias → `UNKNOWN_ALIAS`, bad auth → `BAD_AUTH`), nothing sent to Bitrefill, then a fresh process skipped all three txids | `LIVE=1 npm run test:e2e:rejections` | `evidence/4-rejections.txt` | [2216…4c05](https://testnet.zcashexplorer.app/transactions/221649117e4e2f190467c08ec149975c3aaae7aed22f7298f73c0037ae424c05), [24ab…d3a5](https://testnet.zcashexplorer.app/transactions/24ab6231f0c3d1c173a97ce91f4c64ac3d5abcc84def42a2f6700e63eac4d3a5), [c93d…81df](https://testnet.zcashexplorer.app/transactions/c93d361d7291ddf313058b81ac9446e9edeb8dc9200663da69d4530027e381df) | [VERIFIED] (branch `phase-4`) |
| 4 | Paired txid ↔ invoice receipt (real memo → agent buys ₹10 → receipt) | `LIVE=1 npm run test:e2e:paired` | `evidence/4-e2e.txt`, `evidence/receipts/<txid>.json` | explorer URL | [PLANNED] (needs the funded step) |
| 5 | Fresh-clone quickstart timed | manual | `evidence/5-fresh-clone-timing.txt` | — | [PLANNED] |
| 6 | Noir Wallet composer sent a real testnet tx | browser | `evidence/6-noir-txid.txt`, `evidence/6-noir.png` | explorer URL | [PLANNED] |
| 7 | Upstream PR opened | — | `evidence/7-pr-url.txt` | PR URL | [PLANNED] |
| 7 | Issue filed from a real friction point | — | `evidence/7-issue-url.txt` | issue URL | [PLANNED] |
| 8 | Demo video recorded | — | video URL | video URL | [PLANNED] |
| 8 | Stadium draft saved / finalized | — | screenshot | — | [PLANNED] |
