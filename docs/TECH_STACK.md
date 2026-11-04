# Tech Stack

Status: rows are [PLANNED] until their code exists and is verified. Verified so far (see `docs/EVIDENCE.md`): hosted MCP client + fulfil (Phase 1, real delivered top-up), zcash-devtool wrapper + PP1 memo + HMAC tag (Phase 2, testnet round-trip), guardrails + JSON ledger (Phase 3, offline), connected agent + receipt (Phase 4: real memo → real purchase → receipt, three rejections on-chain, replay-safe restart). Not built yet: `setup`, `doctor`, `demo`, `lint-no-fake` (Phase 5), REST fallback and Noir composer (Phase 6).

## Runtime

| Layer | Choice | Why |
|---|---|---|
| Agent runtime | Node.js 22 (ESM), plain JavaScript | Installed on the dev box; no build step; zero native dependencies. |
| Bitrefill commerce | Official hosted MCP `https://api.bitrefill.com/mcp` + `Authorization: Bearer <API_KEY>` via `@modelcontextprotocol/sdk` (`StreamableHTTPClientTransport`) | Maximum "use of Bitrefill stack" score with the least code. |
| TOON decoding | `@toon-format/toon` `decode()` | Fallback only: read tools were observed returning JSON in Phase 0; decode TOON if JSON parse fails. |
| Bitrefill verification | `@bitrefill/cli` (`bitrefill --json get-invoice-by-id --invoice_id <id>`) | Independent second surface to verify invoices. |
| Bitrefill Agent Skill | `npx skills add bitrefill/agents` (adds `.mcp.json`, `references/safeguards.md`) | Shows skill usage; we cite the safeguards we follow. |
| Bitrefill REST v2 | `POST /invoices` with `products[]`, `payment_method:"balance"`, `auto_pay:true` | Documented fallback only. |
| Zcash wallet | `zcash-devtool` built in Docker (`docker/zcash-devtool.Dockerfile`), network `test`, server `zecrocks` (`testnet.zec.rocks:443`) | Only verified CLI that both sends a memo and prints received memos. |
| State | `state/ledger.json` (`src/policy/ledger.js`), temp file + fsync + rename | No SQLite / native modules on Windows. |
| Policy | `src/policy/guardrails.js`, pure `evaluate()` | Deterministic, unit-tested; no network, no LLM (ADR 003, 016). |
| Auth tag | `node:crypto` HMAC-SHA256, 16 hex chars | Stops strangers triggering the agent with dust. |
| Bonus UI | Static `web/` page + `@noir-wallet/sdk`, bundled with esbuild | Noir Wallet testnet extension sends the intent memo. |
| Optional LLM | Claude via Anthropic SDK for `PP1-NL` memos only | Guardrails stay deterministic; LLM never sees phone numbers. |

Removed from earlier drafts: TypeScript build, SQLite, Next.js dashboard, Python agent, `ths` (Thus Spoke Zakura) as a hard dependency. `ths` remains an optional local regtest for offline iteration; its txids are never evidence.

## Hosted MCP tools we call

| Tool | Arguments we send | Purpose |
|---|---|---|
| `search-products` | `query:"Airtel"`, `country:"IN"`, `intent:"<why>"` | Find the Airtel India prepaid product id |
| `get-product-details` | `product_id` | Confirm exact `package_value` (`"10"`), `recipient_type`, price |
| `get-balances` | none | Pre-flight: confirm the balance covers the purchase (`doctor.mjs`) |
| `buy-products` | `cart_items:[{ product_id:"airtel-india", package_value:"10", refill_input:"91…" }]`, `payment_method:"balance"` | Create and auto-confirm the invoice from balance |
| `get-invoice-by-id` | `invoice_id` | Poll until `status:"complete"` |

Invoice statuses: `unpaid`, `payment_detected`, `payment_confirmed`, `pending`, `complete`; errors `blocked`, `denied`, `payment_error`. Only `complete` counts.

Exact schemas are dumped at hack start to `docs/mcp-tools-schema.json`; code follows the dump, not this table.

## zcash-devtool commands used

```
wallet -w <dir> init --name <n> -i <dir>/key.txt -n test -s zecrocks --birthday <height>
wallet -w <dir> sync -s zecrocks
wallet -w <dir> list-addresses
wallet -w <dir> balance
wallet -w <dir> send -i <dir>/key.txt -s zecrocks --address <utest1…> --value <zatoshis> --memo "<text>"
wallet -w <dir> enhance -s zecrocks   # fetch full txs; without it the recipient's list-tx shows no memo (ADR 015)
wallet -w <dir> list-tx          # text mode prints "Memo: …" per output; --json omits memos
```

## Scripts

```
npm test                            # [BUILT] offline unit tests (lint-no-fake [PLANNED])
npm run send-intent -- --alias family_1 --pv 10   # [BUILT] user-side sender
npm run bitrefill:dry-run           # [BUILT] live search + details + balance check; buys nothing
LIVE=1 npm run test:live:memo       # [VERIFIED] testnet memo round-trip, no purchase
LIVE=1 npm run test:live:bitrefill  # [VERIFIED] real ₹10 purchase; refuses to re-run while evidence/1-invoice.txt exists
node tests/live/test1_bitrefill.mjs --verify-invoice <id>   # [BUILT] read-only read-back of an invoice
npm run setup | doctor | demo       # [PLANNED] Phase 5
npm start                           # [VERIFIED] Phase 4 connected agent (--once for one pass)
LIVE=1 npm run test:e2e:rejections  # [VERIFIED] Phase 4 on-chain rejections + restart, testnet only
LIVE=1 npm run test:e2e:paired      # [VERIFIED] Phase 4 real memo → real purchase → receipt; refuses to re-run while evidence/4-e2e.txt exists
LIVE=1 npm run test:e2e             # [BUILT] both of the above in one run (4 sends, 1 purchase); not needed again
```
