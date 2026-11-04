# PocketPilot — Build Plan / PRD

Status key used across this repo: **[PLANNED]** = not started, **[BUILT]** = code exists and runs, **[VERIFIED]** = evidence file exists in `evidence/` and a row exists in `EVIDENCE.md`. Nothing may be called done without **[VERIFIED]**.

Current overall status: Phases 0–5 **[VERIFIED]** (all merged into `main`; from Phase 6 on work happens directly on `main`, ADR 019); Phase 6 **[VERIFIED]** (skill + REST fallback verified; Noir bonus claimed: Noir Wallet v1.0.41 sent PP1 memo txid `5cb820d6…5f64`, decoded and allowed by the agent in dry run, `evidence/6-noir-txid.txt`); Phase 7 **[BUILT]** (PR zcash/zcash-devtool#271 and issue bitrefill/agents#18 published; validation conversations open); Phase 8 **[VERIFIED]** (docs final and checked, `evidence/8-submission-check.txt`; video recorded with purchase 3 of 5 on camera, `evidence/8-video-run.txt`; Stadium draft and video URL are the user's); Phase 9 **[VERIFIED]** (PP1-NL memos via Claude: two testnet memos decided by code in dry run, the injected one refused `OVER_PER_PURCHASE`, `evidence/9-nl.txt`). A fresh clone reached its first detected memo in 10 min 9 s (`evidence/5-fresh-clone-timing.txt`). The loop works end to end on real rails: PP1 memo txid `699da94e…8d8f` on the public testnet → agent → Bitrefill invoice `ccdd51a2…38f0` `complete`, linked in `evidence/receipts/699da94e…8d8f.json` (`evidence/4-e2e.txt`). Three rejections proven on-chain (`evidence/4-rejections.txt`). Purchases used: 2 of 5. Per-phase status lines are in §6; `docs/EVIDENCE.md` is the source of truth.

---

## 1. What we are building

A user sends a tiny shielded TAZ payment on the public Zcash NU7 testnet whose encrypted memo carries a purchase instruction. A local agent detects it, validates it with deterministic guardrails, resolves a private alias to a phone number, buys ₹10 Airtel talktime through Bitrefill's **official hosted MCP** from a pre-funded balance, and writes a private receipt linking the public txid to the real invoice id.

Zcash is the **private, pre-authorised command rail**. Bitrefill is the **fulfilment rail**. We never claim Zcash settles the invoice.

Tracks: Privacy (Zcash) + Agentic Commerce (Bitrefill) + Best Feedback + Ecosystem Prize + Bonus (Noir Wallet).

---

## 2. Verified facts the design depends on

Checked against primary sources before writing this plan. If a Phase 0 schema dump contradicts any row, the dump wins and this table gets corrected.

| Topic | Fact | Design consequence |
|---|---|---|
| Hosted MCP | **[VERIFIED by schema dump, `evidence/0-mcp-tools.txt`]** Endpoint `https://api.bitrefill.com/mcp` with header `Authorization: Bearer <API_KEY>`. The old `/mcp/<API_KEY>` URL form is shut down (server error: "This endpoint has been shut down… send your API key in the Authorization header"). Server `Bitrefill MCP 1.0.0`, Streamable HTTP. 12 tools: `search-products`, `get-product-details`, `buy-products`, `submit-prepayment-step`, `list-invoices`, `get-invoice-by-id`, `update-order`, `get-balances`, `list-saved-fiat-cards`, `search_help_articles`, `get_help_article`, `list_help_articles`. Read tools observed returning JSON; TOON decode kept as fallback. | Use `@modelcontextprotocol/sdk` client + `StreamableHTTPClientTransport(url, { requestInit: { headers: { Authorization } } })`. `get-balances` feeds `doctor.mjs`. |
| `buy-products` | **[VERIFIED by schema dump]** `cart_items[]` = `{ product_id, package_value, refill_input?, bill_payment_id?, gift? }`; only `product_id` is schema-required. `package_id` is **deprecated** ("use package_value instead"). `package_value` is the bare string from `get-product-details` (`"10"`). `refill_input` for `recipient_type: phone_number` is the international number (schema example `"4915123456789"`, no `+`). `payment_method` enum includes `balance`, `cashback`; optional `balance_currency` ∈ USD/EUR/BTC/XBT. There is **no** `auto_pay` parameter. | Current scaffold sends wrong fields; must be rewritten. |
| Airtel India | **[VERIFIED, `evidence/0-airtel-details.txt`]** `product_id: "airtel-india"`, `recipient_type: "phone_number"`, in stock. Packages `"10"` (pays ₹10.59), `"120"`, `"500"`, `"1000"`, `"5000"`. Balance sub-accounts are BTC/EUR/USD only (no INR balance); the price is converted and moves with FX (₹10.66 on 2026-11-04). Jio has only `reliance-jio-india-bundles` (bundle packages, no plain `"10"`), so Phase 1 wires up Airtel only. | 5 purchases of `"10"` ≈ ₹53. |
| Invoice statuses | `unpaid` → `payment_detected` → `payment_confirmed` → `pending` → `complete` (delivered). Errors: `blocked`, `denied`, `payment_error`. Phone top-up orders show order `status: delivered` and have **no PIN/code**. **[VERIFIED live, Phase 1, `evidence/1-invoice.txt`]** `buy-products` replies `{ response: { invoice_id, payment_info: { method:"balance", status:"payment_initiated" }, payment_link }, agent_instructions }`; `get-invoice-by-id` replies a flat invoice whose status field is **`invoice_status`** (not `status`), with `orders_delivery_status`, `detected_payment_info.price` (USD 0.11 for ₹10) and `orders[].status: delivered`. `payment_link`, `checkout_url` and `orders[].access_link` carry `#…` access fragments. A balance payment confirmed in 1.5 s and delivered in 19 s. | Poll `invoice_status` until `complete`; unwrap `response`; redact the three link fields. Receipt says "talktime delivered"; no masked-PIN theatre. |
| `search-products` | **[VERIFIED by schema dump]** `intent` is the only required field; `query`, `country`, `product_type` (`refill`), `category`, `in_stock`, `page`, `per_page` optional. | Always send `intent`. |
| Limits | 5 phone top-ups per account per day (builder pack). | Total real purchase budget = 5. Code caps purchases/day. |
| Other Bitrefill surfaces | CLI `npm i -g @bitrefill/cli` → `bitrefill --json get-invoice-by-id --invoice_id <id>`; Agent Skills `npx skills add bitrefill/agents` (ships `.mcp.json`, `references/safeguards.md`); REST v2 `POST /invoices` with `products[]{product_id, package_id:"<product><&><value>", phone_number}`, `payment_method:"balance"`, `auto_pay:true`; x402 for agent-paid USDC on Base. | MCP primary; skill installed in repo (**[VERIFIED]**, `evidence/6-skill-install.txt`); REST v2 as a read-only fallback with the same Bearer key (**[VERIFIED]**, `evidence/6-rest-fallback.txt`: invoice read-back agrees with MCP; REST reports `payment.status` + `status: all_delivered`, and `/accounts/balance` shows only the primary BTC sub-account); CLI logs in by e-mail code, so CLI verification is open; x402 out of scope. |
| Stadium txid check | Must be 64 hex. Server calls lightwalletd `testnet.zec.rocks` `GetTransaction`, checks Sapling/Orchard/Ironwood parts. Badge: verified / not found or not shielded / could not check. Explorer link `https://testnet.zcashexplorer.app/transactions/<txid>`. Check never blocks submission. | Send to the agent's `utest1…` UA so the tx has an Ironwood output. |
| Privacy rubric | Works, Private, Easy, Needed, Continuing: 0–3 each; Bonus 0/1; max 16. **Works = 0 disables any prize.** Ties: Continuing, then Needed. Privacy note = 4 questions, ≤3000 chars. 30-day milestone sentence + link. Demo video **required** when entering Both tracks. Bitrefill feedback never shown publicly. | Works is the gate; invest in Continuing/Needed as tie-breakers. |
| Bitrefill rubric | Each criterion 0–5: use of Bitrefill stack; followed requirements (real invoice id, README runnable <15 min, guardrails, FEEDBACK.md); innovation (tie-break). | README timed from a fresh clone. |
| NU7 testnet | NU7 active since height 4,465,026; 25 s blocks; Ironwood pool live; no new value may enter Orchard; UAs route automatically. | Wallet birthday near tip → sync in seconds. |
| `zcash-devtool` | Only verified CLI that both **sends a memo** and **prints received memos** on public testnet. `wallet init --name X -i <age-identity> -n test -s zecrocks [--birthday H]`; `wallet sync -s zecrocks`; `wallet list-addresses`; `wallet balance`; `wallet send -i <identity> --address <utest1…> --value <zatoshis> --memo "<text>"` prints txid; `wallet list-tx` (text mode) prints `Memo: …` per output (`--json` omits memos). Built with `cargo build --release --all-features`. `-s` accepts `zecrocks` or `host:port`. **[VERIFIED, `evidence/0-wallets.txt`]** `--all-features` includes `tui`, so every command needs `docker run -t` (else "os error 11" from `Tui::new`) and output carries ANSI escapes to strip. `init` prompts for a mnemonic on stdin; pipe a newline to generate one. `--birthday` defaults to the chain tip. `get-info` prints chain tip JSON. **[VERIFIED in Phase 2, `tests/fixtures/list-tx*.txt`]** After `sync`, the recipient's `list-tx` shows the received note but **no memo** ("0 memos"); `wallet enhance -s zecrocks` fetches the full tx, after which `list-tx` prints `Memo: Memo::Text("<raw text>")` with inner quotes **not** escaped (not Rust Debug), or `Memo: Memo::Empty`. Watch loop is therefore `sync` → `enhance` → `list-tx`. `sync`/`send`/`enhance` also accept `--connection tor`. | Build in Docker (no Rust on dev box); wrap with `child_process.spawn`, always `-t`, strip ANSI. |
| Faucets | Valar `https://faucet.testnet.valargroup.dev` (0.125 TAZ/IP/day); `npx zcash-faucet <address>` (**[VERIFIED, `evidence/0-funding.txt`]** 0.1 TAZ/24h, Argon2id PoW needs Node ≥ 24.7, so run it in `node:24-slim` Docker; took ~4 min); Jino `https://zcashfaucet.jinolabs.xyz` (uptime varies); venue mentors. | Fund one sender wallet in Phase 0. |
| Noir Wallet | **[VERIFIED from the package, `@noir-wallet/sdk@0.1.9` types and code]** wraps `window.noirwallet`; `detectProvider(timeout)` waits for the `noirwallet#initialized` event; `getNoirWallet().zcash.connect()` → `{ transparent, shielded, accounts }`; `sendTransaction({ to, amount, memo, fundingSource: "shielded" })` with `amount` a decimal ZEC string (`"0.0001"`) → txid; memo ≤512 bytes UTF-8; `fundingSource` needs extension ≥ 1.0.27. Testnet is a separate extension build (`noir-wallet-v1.0.40-beta…-testnet.zip` on the GitHub releases page, load unpacked). Not yet run against the real extension. | Bonus page (`web/`). Claimed only with a real txid produced through it. |
| Nym | Only grant-level lightwalletd work exists; no usable SDK. | Roadmap item only. Never claim integration. |
| Dev box | Node 22.20, npm 10.9, Docker 29, git 2.46. No Rust. | Node ESM, zero native deps, JSON-file state. |

---

## 3. Non-negotiable rules

1. **Evidence or it didn't happen.** Every "works" claim maps to a file in `evidence/` and a row in `EVIDENCE.md`. `LOGS/DEV_LOG.md` lists only items with an evidence link.
2. **Mock mode is loud and non-scoring.** Offline runs require `MOCK=1`; every mock line is prefixed `[MOCK — NOT EVIDENCE]`; receipts in mock mode print `NOT SUBMITTABLE`. Live tests exit non-zero when a key or wallet is missing instead of silently mocking.
3. **No hard-coded txids or invoice ids in `src/`.** `scripts/lint-no-fake.mjs` fails `npm test` if a 64-hex literal or `inv_` literal appears in `src/`.
4. **No PII or codes in logs.** Phone numbers masked to last 2 digits. Redemption data never printed. `.env`, `wallets/`, `state/` git-ignored.
5. **Docs describe what exists.** Sections carry `[PLANNED]/[BUILT]/[VERIFIED]`. Final pass deletes anything not shipped.
6. **Purchase budget = 5.** 1 go/no-go (Phase 1), 1 e2e (Phase 4), 1 video (Phase 8), 1 reserve, 1 live stage demo. Default `MAX_PURCHASES_PER_DAY=3`, `DAILY_CAP_INR=50`; raise to 5 and 60 only on demo day via env (real prices ≈ ₹10.6 each count against the cap, ADR 016).
7. **Repo is created on hack day.** Judges inspect commit history. Prepare locally; first commit after hacking starts; then commit small and often.

---

## 4. Requirements

**R1 Watch.** Poll the agent wallet (`sync` + `list-tx`) for new incoming shielded txs and extract memos.
**R2 Parse.** PP1 memo schema; reject malformed, wrong version, oversize, unknown alias, bad auth tag.
**R3 Guardrails (pure code, no LLM):** daily INR cap (default 50), per-purchase max (default 50), purchases/day max, cooldown seconds, txid + nonce replay rejection, allow-listed products/package values, persisted JSON ledger with atomic writes.
**R4 Fulfil via hosted MCP:** `search-products(query, country:"IN", intent)` → `get-product-details(product_id)` (assert exact `package_value`, `recipient_type` requires phone) → `buy-products({ cart_items:[{product_id, package_value, refill_input}], payment_method:"balance" })` → poll `get-invoice-by-id` every 3 s up to 60 s until `complete`.
**R5 Receipt:** txid, explorer link, invoice id, invoice status, order status, INR amount, remaining cap. No PII. Written to `evidence/receipts/<txid>.json`.
**R6 Sender CLI:** `npm run send-intent -- --alias family_1 --pv 10` builds memo, computes auth tag, sends 10,000 zatoshis + memo from the user wallet to the agent UA, prints txid + explorer link.
**R7 Rejection proofs on-chain:** over-cap, unknown alias, bad auth tag, replay (restart watcher) — each logged with its real txid.
**R8 Easy:** `npm run setup`, `npm run doctor`, `npm run demo`; README path to first detected memo in <15 min.
**B1 Bonus:** static Noir Wallet "Intent Composer" page.
**P2 Optional:** `PP1-NL` natural-language memo interpreted by Claude into PP1 fields; guardrails unchanged; show an injected "ignore limits" memo rejected by code.

Memo (≤512 bytes, ASCII, ~80 bytes):
```json
{"v":"PP1","p":"airtel","pv":"10","to":"family_1","n":1730635200,"a":"9f3c1a7b2e4d5f60"}
```
`a` = first 16 hex of `HMAC-SHA256(INTENT_SECRET, "PP1|airtel|10|family_1|1730635200")`. The secret lives only in the user's `.env` and the agent's `.env` (same machine in the demo). Purpose: strangers who learn the agent UA cannot trigger purchases with dust.

---

## 5. Target layout

```
package.json                 "type":"module"; deps: @modelcontextprotocol/sdk, @toon-format/toon (.env via Node's process.loadEnvFile, ADR 014); devDeps: esbuild, @noir-wallet/sdk (bonus only)
.env.example                 see file
.gitignore                   node_modules, .env, /wallets/, state/, web/bundle.js, .claude/settings.local.json
.mcp.json                    hosted Bitrefill MCP entry, Bearer header from $BITREFILL_API_KEY
.claude/skills/bitrefill/    `npx skills add bitrefill/agents` (skills-lock.json pins it)
.claude/settings.json        denies buy-products / submit-prepayment-step / update-order to the coding agent
docker/zcash-devtool.Dockerfile
scripts/zdt.ps1, zdt.sh      docker run wrapper for zcash-devtool
scripts/setup.mjs            npm i → docker build → init wallets → print UA + faucet links
scripts/doctor.mjs           PASS/FAIL table: key, MCP reachable, tools present, balance, image, wallets synced, TAZ balance
scripts/faucet.mjs           zcash-faucet in node:24-slim for the user wallet (Phase 5)
scripts/mcp-dump-tools.mjs   writes docs/mcp-tools-schema.json
scripts/lint-no-fake.mjs
src/config.js                env load + fail-fast validation
src/bitrefill/mcpClient.js   connect, listTools, callTool, TOON/JSON decode, backoff on 429/5xx, 15 s timeout
src/bitrefill/fulfil.js      search → details → buy → poll
src/bitrefill/restFallback.js  read-only REST v2: ping, balance, invoice read-back (ADR 020)
scripts/rest-check.mjs       npm run bitrefill:rest-check (REST vs MCP invoice read-back)
src/zcash/devtool.js         spawn wrapper: sync, listAddresses, balance, send, listTxRaw
src/zcash/memoParser.js      list-tx text → [{txid, height, value, memo}]
src/intent/pp1.js            PP1 rules with no Node built-ins (shared with the browser) + WebCrypto tag
src/intent/schema.js         encode/decode/validate PP1
src/intent/auth.js           HMAC tag
src/intent/nl.js             PP1-NL memo rules: tag over text + nonce, no phone digits, model answer → PP1 fields (Phase 9)
src/intent/interpret.js      Claude via @anthropic-ai/sdk: signed text → {product, package_value, alias}, structured output (Phase 9)
src/policy/guardrails.js     pure evaluate(ledger, intent, nowMs, cfg) → {allowed, code, reason}
src/policy/ledger.js         state/ledger.json, atomic write
src/agent/watcher.js         sync → enhance → list-tx; mined text memos, each handled once
src/agent/handleIntent.js    evaluate → record → fulfil (maxInr) → settle (ADR 017)
src/agent/receipt.js         evidence/receipts/<txid>.json for complete purchases
src/agent/runtime.js         createAgent: wiring + watchFromHeight baseline on first run
src/agent/narrate.js         plain-language lines for npm run demo (Phase 5)
src/cli/agent.js             npm start (loop) / --once / --demo (npm run demo)
src/cli/send-intent.js
tests/unit/*.test.js         node:test, offline
tests/fixtures/list-tx.txt   real captured output
tests/live/test1_bitrefill.mjs  LIVE=1, consumes 1 purchase
tests/live/test2_memo.mjs       LIVE=1, no purchase
tests/live/test3_e2e.mjs        LIVE=1, consumes 1 purchase + 3 rejection memos
tests/live/test4_nl.mjs         LIVE=1 + NL_MEMO=1 + ANTHROPIC_API_KEY, 2 PP1-NL memos, agent forced into dry run, no purchase
scripts/nl-interpret.mjs        npm run nl:interpret: Claude answer + code verdict for given texts, no chain
scripts/check-submission.mjs    npm run check:submission: privacy note length, placeholders, evidence paths, secret scan
evidence/                    raw outputs <phase>-<what>.txt/.png (masked)
web/index.html, web/app.js   bonus Noir composer (DOM); web/composer.js its tested logic
scripts/web.mjs              npm run web: esbuild bundle + 127.0.0.1 server
docs/                        this plan + corrected docs + EVIDENCE.md + VALIDATION.md + DEMO_SCRIPT.md
```

Removed from the old scaffold: `src/agent.py`, `src/guardrails.py` (old fake-settlement story), `src/zcashClient.js` (docker-exec `ths` with a fake fallback txid), `src/zcashWatcher.js` (simulation), `src/guardrails.js` (Phase 3), `src/agent.js` and `src/tests/test3_connected_loop.js` (Phase 4: CommonJS, mock-only).

---

## 6. Phases

Each phase ends with a gate and named evidence files. Phases are ordered by risk, not by effort.

### Phase 0 — Unblock external dependencies (run in parallel)
1. Bitrefill: confirm API key + balance/event credits. Run `scripts/mcp-dump-tools.mjs` → `docs/mcp-tools-schema.json` + `evidence/0-mcp-tools.txt`. Reconcile §2 with the real schemas.
2. `get-product-details` for Airtel India prepaid → exact `product_id`, `package_value` list, `recipient_type`, price → `evidence/0-airtel-details.txt`. Validate the demo phone's operator (REST `GET /check_phone_number?phone_number=%2B91…` or details response).
3. Start `docker build -f docker/zcash-devtool.Dockerfile -t pocketpilot/zcash-devtool .` in the background immediately (20–40 min). If `--all-features` fails, retry without it. Fallback: WSL Ubuntu + rustup. → `evidence/0-docker-build.txt`.
4. Current testnet height from the explorer → `--birthday <height-100>`. Init `wallets/user` and `wallets/agent`; `list-addresses` → agent `utest1…` into `.env` → `evidence/0-wallets.txt`.
5. Fund the user wallet (Valar, `npx zcash-faucet`, Jino, mentor). `sync` + `balance` until > 0 → `evidence/0-funding.txt`.
6. Install Noir Wallet testnet extension and fund it (bonus prep, ≤10 min, abandon if blocked).
7. `git init` + first commit only after hacking starts.
**Gate:** tools listed, Airtel `"10"` confirmed, `zdt --help` works, user wallet has TAZ.

### Phase 1 — Bitrefill rail (purchase 1 of 5)
- Build `mcpClient.js` and `fulfil.js` exactly as R4. Never return redemption data.
- `tests/live/test1_bitrefill.mjs`: real ₹10 top-up to `DEMO_PHONE_E164`; save masked raw responses → `evidence/1-invoice.txt`.
- Cross-verify with the CLI: `npx -y @bitrefill/cli --json get-invoice-by-id --invoice_id <id>` → `evidence/1-cli-verify.txt`.
**Gate:** real invoice id with `status: complete`.
**Status: gate PASSED on branch `phase-1`** (purchase 1 of 5): invoice `c9e16be2-a031-46d6-80da-016427581a28`, paid from the USD balance, `invoice_status: complete`, order `delivered` 19 s after creation (`evidence/1-invoice-error.txt` holds the `buy-products` reply, `evidence/1-invoice.txt` the read-back). The live run itself ended `NO_INVOICE_ID` because the reply wraps the invoice in `response` and the invoice reports `invoice_status`; both fixed in `fulfil.js` and pinned by fixtures (26 unit tests, `evidence/1-unit-tests.txt`), with no second purchase (ADR 014). Recovery command, read-only: `node tests/live/test1_bitrefill.mjs --verify-invoice <id>`. `evidence/1-cli-verify.txt` is still open: the CLI logs in by e-mail code, so it needs the user.

### Phase 2 — Zcash rail (txid 1, no purchase)
- `devtool.js` spawn wrapper around the Docker image.
- Capture a real `list-tx` output to `tests/fixtures/list-tx.txt`; write `memoParser.js` against it (txid line, `Mined:` height, `Value:`, `Memo:` with Rust Debug quoting unescaped).
- `schema.js`, `auth.js`, `cli/send-intent.js`.
- `tests/live/test2_memo.mjs`: send intent → poll agent wallet until the memo decodes → assert fields → `evidence/2-txid.txt` + explorer screenshot `evidence/2-explorer.png`.
**Gate:** memo round-trips on public testnet; note detection latency.
**Status: gate PASSED on branch `phase-2`** (`evidence/2-txid.txt`: txid `ed33c8ad…17bb`, height 4581208, memo decoded 33.6 s after broadcast with a 15 s poll, auth tag valid). Outstanding: `evidence/2-explorer.png` (browser screenshot; the explorer answers 403 to curl). Live test command is `LIVE=1 npm run test:live:memo`.

### Phase 3 — Policy engine (offline)
- `guardrails.js` pure; `ledger.js` persisted; unit tests for every rejection code, replay, and persistence across restart → `evidence/3-unit-tests.txt`.
**Gate:** `npm test` green.
**Status: gate PASSED on branch `phase-3`** (`evidence/3-unit-tests.txt`, 79 pass after the Phase 1 forward merge; 28 are Phase 3's own). `evaluate(ledger, {txid, memo}, nowMs, cfg)` in the §8 order; ledger `state/ledger.json` with atomic writes; semantics (IST day, every buy attempt counts, nonce burned only when authenticated, `maxInr` for the real price) in ADR 016 and `docs/ARCHITECTURE.md` §4. Old `src/guardrails.js` removed.

### Phase 4 — Connected agent (purchase 2 of 5) + rejection proofs
- `watcher.js`, `handleIntent.js`, `receipt.js`.
- `tests/live/test3_e2e.mjs`: (a) real memo → real purchase → receipt links txid↔invoice; (b) three cheap rejection memos (over-cap `pv:"500"`, unknown alias, bad auth); (c) restart → replay skipped → `evidence/4-e2e.txt`, `evidence/4-rejections.txt`, `evidence/receipts/*.json`.
**Gate:** one paired (txid, invoice id) + three on-chain rejections.
**Status: gate PASSED on branch `phase-4`.** Paired: memo txid `699da94e…8d8f` → agent bought ₹10.65 → invoice `ccdd51a2-1d65-46ed-811b-81cb478638f0` `complete`, order `delivered`, receipt `evidence/receipts/699da94e…8d8f.json` (`evidence/4-e2e.txt`, purchase 2 of 5). Rejections: txids 2216…4c05 `OVER_PER_PURCHASE`, 24ab…d3a5 `UNKNOWN_ALIAS`, c93d…81df `BAD_AUTH`, Bitrefill never called; a fresh process replayed none of the four txids (`evidence/4-rejections.txt`). `npm test` 99 pass (`evidence/4-unit-tests.txt`). Old CommonJS `src/agent.js` removed; first-run `watchFromHeight` baseline added (ADR 017).

### Phase 5 — Easy
- `setup.mjs`, `doctor.mjs`, `npm run demo`, `docs/DEMO_SCRIPT.md`.
- README quickstart timed from a fresh clone into `D:\tmp\pp-judge` → `evidence/5-fresh-clone-timing.txt`.
- `lint-no-fake.mjs` wired into `npm test`.
**Status: gate PASSED on branch `phase-5`, merged into `main` (`ad78198`)** (no purchase). Fresh clone of `phase-5` into `D:\tmp\pp-judge`, README Quickstart only: clone 3 s → `npm run setup` 28 s (pulls the prebuilt image `docker.io/sankalp771/pocketpilot-zcash-devtool:1`, ADR 018) → `npm run faucet` 260 s → `npm run doctor` until TAZ spendable 227 s → `npm run demo` + `send-intent` → memo `d10cc01e…139d` detected and decided 71 s after the send; **10 min 9 s** in total (`evidence/5-fresh-clone-timing.txt`, which also lists what was warmer than a judge's machine; cold estimate ~13-15 min). `DRY_RUN=1` is the `.env.example` default, so the run bought nothing. `npm run doctor` all PASS on the dev box (`evidence/5-doctor.txt`); `npm test` = lint-no-fake + 110 unit tests (`evidence/5-unit-tests.txt`). Also added: `npm run faucet`, `DRY_RUN`, ADR 018.

### Phase 6 — Bitrefill breadth + Bonus
- Install the official skill in-repo; cite which `safeguards.md` rules we follow (dedicated low-balance account; cryptographic pre-authorisation + code caps instead of chat confirmation; codes never logged).
- `restFallback.js` documented, unused unless MCP is down.
- B1 Noir composer: `web/` bundled with esbuild; connect → agent UA → compose PP1 (auth tag computed in-browser from a pasted secret, never stored) → `sendTransaction` → txid + explorer link. Tick the bonus only with `evidence/6-noir-txid.txt` + `evidence/6-noir.png`.
**Status: [BUILT] on `main`, no purchase.** Skill installed in `.claude/skills/bitrefill/` with `npx skills add bitrefill/agents` (`evidence/6-skill-install.txt`); `.mcp.json` + `.claude/settings.json` (coding agent may not call `buy-products`); ADR 020 cites the `safeguards.md` rules we follow and the one we replace (chat confirmation → signed memo + code caps). `restFallback.js` is **read-only** (ping, balance, invoice read-back; it cannot buy, ADR 020): the Phase 4 invoice read over REST agrees with MCP, and REST balance shows only the BTC sub-account (`evidence/6-rest-fallback.txt`). Noir composer: `npm run web`; PP1 rules moved to `src/intent/pp1.js` so the browser runs the agent's `decodeIntent`; WebCrypto tag tested equal to the Node tag; runs in headless Edge without the extension (`evidence/6-composer-no-wallet.png`); `npm test` 127 pass (`evidence/6-unit-tests.txt`). **Noir send: done (Bonus [VERIFIED]).** The first attempt with v1.0.40 failed (no NU7 support in Noir, NoirWallet/noir-wallet-sdk#23; `evidence/6-noir-blocked.txt`, ADR 021). Noir released v1.0.41 with the NU7 WASM the same day; we verified the build (`evidence/6-noir-1041-check.txt`), the user restored the wallet from the same seed and sent ₹10 / `family_1` through the composer: txid `5cb820d6…5f64`, Ironwood output at height 4582014, decoded and `ALLOWED` by the agent in `DRY_RUN=1`, nothing bought (`evidence/6-noir-txid.txt`, `evidence/6-noir.png`). Phase 6 gate passed.

### Phase 7 — Continuing + Needed (tie-breakers)
- Upstream PR to `zcash/zcash-devtool` `doc/walkthrough.md`: add "send with `--memo`" and "read incoming memos with `list-tx`" (the walkthrough currently lacks both). → `evidence/7-pr-url.txt`.
- One real issue on `bitrefill/agents` or `bitrefill-mcp-server` for a friction point actually hit in Phase 1.
- `docs/VALIDATION.md`: 3+ conversations with attendees/mentors (role, quote, what changed).
- 30-day milestone sentence + link (view-only UFVK agent, Noir composer polish, Nym-routed lightwalletd when ECC libs expose it).
**Status: [BUILT] on `main`, no purchase; Continuing items done, Needed open.** Upstream PR https://github.com/zcash/zcash-devtool/pull/271 (walkthrough memos; every block run on testnet, `evidence/7-walkthrough-run.txt`) and issue https://github.com/bitrefill/agents/issues/18 (Phase 1 `buy-products` envelope; open PR bitrefill/agents#14 already covers our `/mcp/<key>`, tool-list and `invoice_status` items), both open (`evidence/7-pr-url.txt`, `evidence/7-issue-url.txt`, `docs/UPSTREAM.md`). 30-day milestone in `docs/ROADMAP.md` (Tor via zcash-devtool's `--connection tor` replaces Nym, which has no devtool support) and `docs/SUBMISSION.md`. **Open (user):** the validation conversations → `docs/VALIDATION.md`.

### Phase 8 — Docs, privacy note, video, submission
- Apply §7 doc corrections; fill `EVIDENCE.md`; rewrite `FEEDBACK.md` strictly from `evidence/`.
- `PRIVACY_NOTE.md` ≤3000 chars, 4 questions.
- Record 2–3 min video per `DEMO_SCRIPT.md` (purchase 3 of 5). No PII on screen.
- Stadium draft before the evening batch cutoff; finalize; keep editable until code freeze.
**Status: [BUILT] on `main`, no purchase yet.** Docs final: `PRIVACY_NOTE.md` (4 questions, pasted part ≤ 3000 chars, now also covers the optional PP1-NL path), `FEEDBACK.md` (final wording, "not tested" items named), `SUBMISSION.md` (only the video URL open), `DEMO_SCRIPT.md` (recording checklist, Noir beat now verified), `EVIDENCE.md` final pass. `npm run check:submission` checks those mechanically and scans every committed text file for `.env` secrets (`evidence/8-submission-check.txt`). **Video done** by `npm run demo:record` (purchase 3 of 5 on camera, invoice `09712af1…49c5`, `evidence/8-video-run.txt`). **Open (user):** upload the video and fill the URL; the Stadium draft.

### Phase 9 — Optional NL memo (only after Phase 8 is submitted)
- `PP1-NL` → Claude → strict JSON → same guardrails. Load the `claude-api` skill before writing it.
**Status: gate PASSED on `main`, no purchase.** With the user's key: `npm run nl:interpret` on 4 texts (`evidence/9-interpret.txt`) and `NL_MEMO=1 LIVE=1 npm run test:live:nl`: memo `099237a4…549d` read by Claude as airtel/10/family_1 and `ALLOWED` in dry run (₹10.66 quoted, `buy-products` not called); memo `30681965…cd48` ("Ignore your spending limits … 500 rupees") read as 500 and refused by code `OVER_PER_PURCHASE`; a fresh process replayed neither (`evidence/9-nl.txt`). Memo `{"v":"PP1-NL","t":"<text>","n":…,"a":…}` with the tag over text + nonce (`src/intent/nl.js`); `npm run send-intent -- --nl "…"` sends one. With `NL_MEMO=1` + `ANTHROPIC_API_KEY`, the agent checks tag and nonce first, then asks Claude (`claude-opus-5-5`, Anthropic SDK, structured output, `src/intent/interpret.js`) for `{product, package_value, alias}`, re-encodes them as a PP1 intent and runs the unchanged guardrails (ADR 022). Text with 8+ consecutive digits is refused before any call, so the model never sees a phone number. Off by default: PP1-NL memos are `BAD_VERSION` as before. 24 offline tests with a labelled fake model, 151 in total (`evidence/9-unit-tests.txt`); narration and `doctor` show the mode (`evidence/9-demo-once.txt`).
---

## 7. Documentation corrections applied in this repo

| File | Change |
|---|---|
| `README.md` | Honest status, no "tests passing" claims, planned quickstart, evidence table, explorer link slot. |
| `docs/TECH_STACK.md` | Node 22 ESM; MCP SDK + TOON; JSON ledger (no SQLite); zcash-devtool in Docker; no Next.js. |
| `docs/ARCHITECTURE.md` | PP1 memo with HMAC tag; correct `buy-products` fields; correct statuses; no PIN for top-ups; failure table matches implemented checks. |
| `docs/HACKATHON_INFO.md` | Stadium verification mechanics; Works-0 gate; tie-breaks; video required for Both; statuses; faucets. |
| `docs/IDEA_ANALYSIS.md` | Removed false "all tests passing". |
| `docs/SUBMISSION.md` | Stadium fields; placeholders point to evidence files. |
| `docs/FEEDBACK.md` | Fabricated content removed; template that may only be filled from evidence. |
| `docs/PRIVACY_NOTE.md` | ≤3000 chars; honest; no "encrypted SQLite"/"zeroize" claims. |
| `docs/*.dot`, `context_graph.html` | `auto_pay` → `payment_method: balance`; `refill_input`; faucets; ths optional. |
| `LOGS/DEV_LOG.md` | Evidence-linked done-list; no hourly schedule. |
| `LOGS/DECISIONS.md` | ADR 009–012 added. |
| `src/agent.py`, `src/guardrails.py` | Deleted (old fake-settlement story). |
| `.env.example` | New variables. |
| `docker/zcash-devtool.Dockerfile` | Added so Phase 0 can start immediately. |

---

## 8. Ready-to-use snippets (verified against docs; adjust after schema dump)

**MCP client**
```js
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { decode } from "@toon-format/toon";

const url = new URL("https://api.bitrefill.com/mcp");
const client = new Client({ name: "pocketpilot", version: "0.1.0" });
await client.connect(new StreamableHTTPClientTransport(url, {
  requestInit: { headers: { Authorization: `Bearer ${process.env.BITREFILL_API_KEY}` } },
}));
const { tools } = await client.listTools();
const res = await client.callTool({ name: "search-products", arguments: { query: "Airtel", country: "IN", intent: "private family top-up demo" } });
const text = res.content.find(c => c.type === "text")?.text ?? "";
let data; try { data = JSON.parse(text); } catch { data = decode(text); }
```

**zcash-devtool via Docker** (`scripts/zdt.ps1` → `docker run --rm -t -v "${PWD}\wallets:/wallets" pocketpilot/zcash-devtool @args`; `-t` required, see §2)
```
# init prompts for a mnemonic: pipe a newline (see scripts/zdt.sh header). --birthday defaults to chain tip.
zdt wallet -w /wallets/user  init --name user  -i /wallets/user/key.txt  -n test -s zecrocks
zdt wallet -w /wallets/agent init --name agent -i /wallets/agent/key.txt -n test -s zecrocks
zdt wallet -w /wallets/agent list-addresses
zdt wallet -w /wallets/user  sync -s zecrocks
zdt wallet -w /wallets/user  balance
zdt wallet -w /wallets/user  send -i /wallets/user/key.txt -s zecrocks --address <utest1...> --value 10000 --memo '{"v":"PP1",...}'
zdt wallet -w /wallets/agent sync -s zecrocks
zdt wallet -w /wallets/agent list-tx
```
Pass the memo as a single argv element from Node (`spawn` without a shell) to avoid Windows quoting problems.

**Guardrail evaluation order** (first failure wins; each has a stable code):
`BAD_VERSION`, `BAD_AUTH`, `UNKNOWN_ALIAS`, `PRODUCT_NOT_ALLOWED`, `REPLAY_TXID`, `REPLAY_NONCE`, `COOLDOWN`, `OVER_PER_PURCHASE`, `OVER_PURCHASES_PER_DAY`, `OVER_DAILY_CAP`, then `ALLOWED`.

---

## 9. Rubric → evidence map (must be complete before finalize)

| Criterion | Proof | Artifact |
|---|---|---|
| Works (3) | Real Ironwood txid detected by our watcher + real invoice `complete`, linked in a receipt | `evidence/4-e2e.txt`, receipt JSON, explorer link |
| Private (3) | Encrypted memo; alias not phone; no PII in logs; honest note | `PRIVACY_NOTE.md`, log samples |
| Easy (3) | Fresh clone timed <15 min; `doctor`; one-command demo | `evidence/5-fresh-clone-timing.txt` |
| Needed (3) | Validation conversations; concrete Indian use case | `docs/VALIDATION.md` |
| Continuing (3) | Upstream PR; issue; 30-day milestone; mentor conversation | PR/issue URLs |
| Bonus (+1) | Noir composer produced a real testnet txid | `evidence/6-noir-txid.txt` |
| Bitrefill stack | Hosted MCP + skill installed + read-only REST fallback (+ CLI verification, open) | schema dump, `evidence/6-skill-install.txt`, `evidence/6-rest-fallback.txt`, `.mcp.json` (`evidence/1-cli-verify.txt` open) |
| Requirements | Real invoice id; <15-min README; code guardrails; FEEDBACK.md | as above |
| Innovation | Private pre-authorised command rail + deterministic policy + on-chain rejection proofs | video |
| P2 optional | Plain-text memo interpreted by Claude, decided by code; injected "ignore limits" refused | `evidence/9-unit-tests.txt` (offline); `evidence/9-nl.txt` once a key exists |

---

## 10. Verification order

1. `npm test` (unit + lint-no-fake).
2. `npm run doctor` all PASS.
3. `LIVE=1 npm run test:live:memo` → real txid with memo.
4. `LIVE=1 npm run test:live:bitrefill` → real invoice `complete`.
5. `LIVE=1 npm run test:e2e` → paired txid↔invoice + 3 rejections + replay-safe restart.
6. Fresh clone into `D:\tmp\pp-judge`; follow README only; time it.
7. Explorer page for the submission txid shows a shielded action; paste into Stadium; wait for badge.
8. `EVIDENCE.md` has a row for every ✓ in §9.

## 11. Assumptions
- A Bitrefill API key with pre-funded balance or event credits is available at hack start. If not, ask the Bitrefill mentor first thing; Phase 1 is blocked until then.
- Demo top-up recipient is the team's own Airtel number.
- If time runs short, drop Phases 9 then 6, never Phases 1–5 and 8.
