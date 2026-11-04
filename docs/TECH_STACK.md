# Tech Stack

Status: [PLANNED] until each row's code exists and is verified.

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
| State | `state/ledger.json` with atomic temp-file rename | No SQLite / native modules on Windows. |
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
wallet -w <dir> list-tx          # text mode prints "Memo: …" per output; --json omits memos
```

## Scripts [PLANNED]

```
npm run setup        # deps, docker image, wallets, print UA + faucet links
npm run doctor       # dependency PASS/FAIL table
npm run demo         # watcher with narrated output
npm run send-intent  # user-side sender
npm test             # unit + lint-no-fake
LIVE=1 npm run test:memo | test:bitrefill | test:e2e
```
