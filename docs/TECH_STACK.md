# Tech Stack

Status: rows are [PLANNED] until their code exists and is verified. Verified so far (see `docs/EVIDENCE.md`): hosted MCP client + fulfil (Phase 1, real delivered top-up), zcash-devtool wrapper + PP1 memo + HMAC tag (Phase 2, testnet round-trip), guardrails + JSON ledger (Phase 3, offline), connected agent + receipt (Phase 4: real memo → real purchase → receipt, three rejections on-chain, replay-safe restart), `setup` / `faucet` / `doctor` / `demo`, `DRY_RUN` and `lint-no-fake` (Phase 5: fresh clone → first detected memo in 10 min 9 s). Phase 6: official Agent Skill installed in-repo and the read-only REST v2 fallback, both verified (`evidence/6-skill-install.txt`, `evidence/6-rest-fallback.txt`); Noir composer verified with Noir v1.0.41 (`evidence/6-noir-txid.txt`). Phase 9: optional PP1-NL memos via Claude, [BUILT] and offline-tested (`evidence/9-unit-tests.txt`), live step pending a key.

## Runtime

| Layer | Choice | Why |
|---|---|---|
| Agent runtime | Node.js 22 (ESM), plain JavaScript | Installed on the dev box; no build step; zero native dependencies. |
| Bitrefill commerce | Official hosted MCP `https://api.bitrefill.com/mcp` + `Authorization: Bearer <API_KEY>` via `@modelcontextprotocol/sdk` (`StreamableHTTPClientTransport`) | Maximum "use of Bitrefill stack" score with the least code. |
| TOON decoding | `@toon-format/toon` `decode()` | Fallback only: read tools were observed returning JSON in Phase 0; decode TOON if JSON parse fails. |
| Bitrefill verification | MCP `get-invoice-by-id` read-back (`node tests/live/test1_bitrefill.mjs --verify-invoice <id>`) and REST v2 read-back (`npm run bitrefill:rest-check`). `@bitrefill/cli` is not used yet: it logs in by e-mail code, not by API key (`evidence/1-cli-verify.txt` open) | Two independent read paths with the same key. |
| Bitrefill Agent Skill | `npx skills add bitrefill/agents` → `.claude/skills/bitrefill/` (pinned in `skills-lock.json`); our own `.mcp.json` (Bearer header) and `.claude/settings.json` (coding agent may not call `buy-products`) | Shows skill usage; ADR 020 lists the `safeguards.md` rules we follow and the one we replace. |
| Bitrefill REST v2 | `src/bitrefill/restFallback.js`: `GET /ping`, `/accounts/balance`, `/invoices/<id>` with the same Bearer key; `npm run bitrefill:rest-check` | Read-only fallback to check an unfinished purchase when the MCP is down (ADR 014, 020). Never buys. |
| Zcash wallet | `zcash-devtool` in Docker (`docker/zcash-devtool.Dockerfile`), network `test`, server `zecrocks` (`testnet.zec.rocks:443`). Prebuilt image `docker.io/sankalp771/pocketpilot-zcash-devtool:1` (linux/amd64), pulled by `npm run setup` (ADR 018) | Only verified CLI that both sends a memo and prints received memos. The source build takes ~28 min, so a fresh clone pulls the image instead. |
| Testnet funds | `zcash-faucet@1.2.1` in a `node:24-slim` container (`npm run faucet`) | Its proof-of-work needs Node ≥ 24.7; the dev box has 22. 0.1 TAZ per drip. |
| State | `state/ledger.json` (`src/policy/ledger.js`), temp file + fsync + rename | No SQLite / native modules on Windows. |
| Policy | `src/policy/guardrails.js`, pure `evaluate()` | Deterministic, unit-tested; no network, no LLM (ADR 003, 016). |
| Auth tag | `node:crypto` HMAC-SHA256, 16 hex chars; the browser computes the same tag with WebCrypto (`src/intent/pp1.js` `authTagAsync`, tested equal) | Stops strangers triggering the agent with dust. |
| Bonus UI | Static `web/` page + `@noir-wallet/sdk@0.1.9`, bundled with `esbuild@0.28.2` (dev dependencies), served on 127.0.0.1 by `npm run web` | Noir Wallet testnet extension sends the intent memo. |
| Optional LLM [BUILT, Phase 9] | `claude-opus-5-5` via `@anthropic-ai/sdk` (`client.messages.create` with `output_config.format` JSON schema, effort low), only for `PP1-NL` memos and only with `NL_MEMO=1` + `ANTHROPIC_API_KEY` (`src/intent/interpret.js`, `src/intent/nl.js`) | Translates signed text into `{product, package_value, alias}`; guardrails stay deterministic; the model never sees phone numbers, the ledger or the caps (ADR 022). |

Removed from earlier drafts: TypeScript build, SQLite, Next.js dashboard, Python agent, `ths` (Thus Spoke Zakura) as a hard dependency. `ths` remains an optional local regtest for offline iteration; its txids are never evidence.

## Hosted MCP tools we call

| Tool | Arguments we send | Purpose |
|---|---|---|
| `search-products` | `query:"Airtel"`, `country:"IN"`, `intent:"<why>"` | Find the Airtel India prepaid product id |
| `get-product-details` | `product_id`, `currency:"INR"` | Confirm exact `package_value` (`"10"`), `recipient_type`, INR price, and (from `account_balances`) which balance covers it. Also the read-only balance check in `npm run doctor` |
| `get-balances` | none | Manual read-only balance snapshot (`node scripts/mcp-call.mjs get-balances`); `doctor` only checks that the tool exists |
| `buy-products` | `cart_items:[{ product_id:"airtel-india", package_value:"10", refill_input:"91…" }]`, `payment_method:"balance"` | Create and auto-confirm the invoice from balance |
| `get-invoice-by-id` | `invoice_id` | Poll every 3 s, up to 60 s, until `invoice_status: "complete"` (the live field; the reply has no `status`) |

Invoice statuses (`invoice_status`): `unpaid`, `payment_detected`, `payment_confirmed`, `pending`, `complete`; errors `blocked`, `denied`, `payment_error`. Only `complete` counts. Seen live: `unpaid` → `payment_confirmed` → `complete` within ~20 s (`evidence/4-e2e.txt`).

Exact schemas were dumped in Phase 0 to `docs/mcp-tools-schema.json`; code follows the dump and the captured live replies (`tests/fixtures/`), not this table.

## zcash-devtool commands used

```
wallet -w <dir> init --name <n> -i <dir>/key.txt -n test -s zecrocks   # stdin: empty line = new mnemonic; birthday defaults to the tip
wallet -w <dir> sync -s zecrocks
wallet -w <dir> list-addresses
wallet -w <dir> balance          # debug dump, then summary lines "Balance:" / "<pool> Spendable:"
wallet -w <dir> get-info         # one JSON line with chain_tip_height
wallet -w <dir> send -i <dir>/key.txt -s zecrocks --address <utest1…> --value <zatoshis> --memo "<text>"
wallet -w <dir> enhance -s zecrocks   # fetch full txs; without it the recipient's list-tx shows no memo (ADR 015)
wallet -w <dir> list-tx          # text mode prints "Memo: …" per output; --json omits memos
```

## Scripts

```
npm run setup                       # [VERIFIED] Phase 5 fresh-clone setup: deps, .env, image, wallets, AGENT_UA
npm run faucet                      # [VERIFIED] Phase 5 testnet TAZ for the user wallet
npm run doctor                      # [VERIFIED] Phase 5 read-only PASS/WARN/FAIL table
npm run demo                        # [VERIFIED] Phase 5 narrated agent; DRY_RUN=1 stops before buy-products
npm test                            # [VERIFIED] lint-no-fake + offline unit tests (151, evidence/9-unit-tests.txt)
npm run check:submission            # [VERIFIED] Phase 8 read-only checks on the submission docs + secret scan (evidence/8-submission-check.txt)
npm run nl:interpret -- "<text>"    # [BUILT] Phase 9: Claude's answer + the code's verdict for a text, no chain (needs ANTHROPIC_API_KEY)
npm run send-intent -- --nl "<text>"   # [BUILT] Phase 9: send a PP1-NL memo
LIVE=1 npm run test:live:nl         # [BUILT] Phase 9: two PP1-NL memos on testnet, agent forced into dry run, no purchase (needs NL_MEMO=1 + key)
npm run bitrefill:rest-check -- --invoice <id>   # [VERIFIED] Phase 6 read-only REST v2 read-back vs MCP
node scripts/mcp-call.mjs <read-only tool> '<json>'   # [VERIFIED] one read-only MCP call (refuses buy-products)
npm run web                         # [BUILT] Phase 6 Noir composer on http://localhost:5173
npm run send-intent -- --alias family_1 --pv 10   # [BUILT] user-side sender
npm run bitrefill:dry-run           # [BUILT] live search + details + balance check; buys nothing
LIVE=1 npm run test:live:memo       # [VERIFIED] testnet memo round-trip, no purchase
LIVE=1 npm run test:live:bitrefill  # [VERIFIED] real ₹10 purchase; refuses to re-run while evidence/1-invoice.txt exists
node tests/live/test1_bitrefill.mjs --verify-invoice <id>   # [BUILT] read-only read-back of an invoice
npm start                           # [VERIFIED] Phase 4 connected agent (--once for one pass)
LIVE=1 npm run test:e2e:rejections  # [VERIFIED] Phase 4 on-chain rejections + restart, testnet only
LIVE=1 npm run test:e2e:paired      # [VERIFIED] Phase 4 real memo → real purchase → receipt; refuses to re-run while evidence/4-e2e.txt exists
LIVE=1 npm run test:e2e             # [BUILT] both of the above in one run (4 sends, 1 purchase); not needed again
```
