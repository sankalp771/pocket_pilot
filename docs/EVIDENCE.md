# Evidence Ledger

Rule: a row may only be added when the artifact file exists in `evidence/` and was produced by running the command shown. No row, no claim. Mask phone numbers (last 2 digits only). Never store redemption data.

| Phase | Claim | Command run | Artifact | Public link | Status |
|---|---|---|---|---|---|
| 0 | Hosted MCP tools listed | `node scripts/mcp-dump-tools.mjs` | `evidence/0-mcp-tools.txt` | — | [PLANNED] |
| 0 | Airtel ₹10 package + recipient_type confirmed | `get-product-details` | `evidence/0-airtel-details.txt` | — | [PLANNED] |
| 0 | zcash-devtool image built | `docker build …` | `evidence/0-docker-build.txt` | — | [PLANNED] |
| 0 | Wallets initialised; agent UA | `zdt wallet … init / list-addresses` | `evidence/0-wallets.txt` | — | [PLANNED] |
| 0 | User wallet funded | `zdt wallet … balance` | `evidence/0-funding.txt` | — | [PLANNED] |
| 1 | Real invoice `complete` via hosted MCP | `LIVE=1 npm run test:bitrefill` | `evidence/1-invoice.txt` | — | [PLANNED] |
| 1 | Same invoice verified via CLI | `npx -y @bitrefill/cli --json get-invoice-by-id …` | `evidence/1-cli-verify.txt` | — | [PLANNED] |
| 2 | Memo round-trip on public testnet | `LIVE=1 npm run test:memo` | `evidence/2-txid.txt`, `evidence/2-explorer.png` | explorer URL | [PLANNED] |
| 3 | Guardrail unit tests green | `npm test` | `evidence/3-unit-tests.txt` | — | [PLANNED] |
| 4 | Paired txid ↔ invoice receipt | `LIVE=1 npm run test:e2e` | `evidence/4-e2e.txt`, `evidence/receipts/<txid>.json` | explorer URL | [PLANNED] |
| 4 | Three on-chain rejections + replay-safe restart | same | `evidence/4-rejections.txt` | explorer URLs | [PLANNED] |
| 5 | Fresh-clone quickstart timed | manual | `evidence/5-fresh-clone-timing.txt` | — | [PLANNED] |
| 6 | Noir Wallet composer sent a real testnet tx | browser | `evidence/6-noir-txid.txt`, `evidence/6-noir.png` | explorer URL | [PLANNED] |
| 7 | Upstream PR opened | — | `evidence/7-pr-url.txt` | PR URL | [PLANNED] |
| 7 | Issue filed from a real friction point | — | `evidence/7-issue-url.txt` | issue URL | [PLANNED] |
| 8 | Demo video recorded | — | video URL | video URL | [PLANNED] |
| 8 | Stadium draft saved / finalized | — | screenshot | — | [PLANNED] |
