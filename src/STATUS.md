# src/ status

Phases 1–5 were built on stacked `phase-N` branches, all merged into `main`; from Phase 6 on, work happens on `main` (ADR 019).

## Built (Phase 1, branch `phase-1`)
- `config.js`: loads `.env`, fail-fast accessors. No mock fallbacks.
- `bitrefill/mcpClient.js`: hosted MCP client (Bearer auth, 15 s timeout, JSON/TOON decode, retries on 429/5xx/timeouts for read-only tools only; `buy-products` is never retried).
- `bitrefill/fulfil.js`: R4 flow (search → details → balance check → buy → poll to `complete`). Strips redemption data and tokens, masks the phone to the last 2 digits.
- Live test: `tests/live/test1_bitrefill.mjs` (`--dry-run` or `LIVE=1`).

## Built (Phase 2, branch `phase-2`)
- `intent/schema.js`, `intent/auth.js`: PP1 memo encode/decode (≤512 B, ASCII, strict fields) and the 16-hex HMAC auth tag.
- `zcash/devtool.js`: `docker run --rm -t` spawn wrapper (no shell, memo is one argv element, ANSI stripped): `sync`, `enhance`, `listTxRaw`, `balance`, `send`.
- `zcash/memoParser.js`: parses real `list-tx` text (`tests/fixtures/list-tx*.txt`) into incoming text memos.
- `cli/send-intent.js`: `npm run send-intent -- --alias family_1 --pv 10`.
- Live test: `tests/live/test2_memo.mjs` (`LIVE=1`, testnet only, no purchase).

## Built (Phase 3, branch `phase-3`)
- `policy/guardrails.js`: pure `evaluate(ledger, {txid, memo}, nowMs, cfg)` → `{allowed, code, reason, intent, amountInr, maxInr}` in the PLAN §8 order; `usage()` for spent/remaining today (IST day).
- `policy/ledger.js`: `state/ledger.json`, atomic temp + fsync + rename; `recordDecision` (marks an allowed purchase `pending`, to be saved before `buy-products`), `settlePurchase`, `openLedger(path)` which saves on every change.
- `config.js`: `policyConfig()` (caps from env; products limited to what `fulfil.js` buys; alias `family_1` only when `DEMO_PHONE_E164` is set) and `ledgerPath()`.

## Built (Phase 4, branch `phase-4`)
- `agent/watcher.js`: `pollOnce` = sync → enhance → list-tx; hands each new, mined, text memo to the handler once. Memos mined below `watchFromHeight` are skipped.
- `agent/handleIntent.js`: evaluate → record the decision (and the pending purchase) → `fulfil` with `maxInr` → settle as `complete`, `not_bought`, `failed` or `incomplete` (ADR 017).
- `agent/receipt.js`: `evidence/receipts/<txid>.json` for complete purchases; masked phone, no redemption data.
- `agent/runtime.js`: `createAgent()` wires it together and sets `watchFromHeight` on the first run. `cli/agent.js`: `npm start` (loop) or `--once`.
- `policy/ledger.js` gained `watchFromHeight`; `zcash/devtool.js` gained `chainTipHeight`; `bitrefill/fulfil.js` attaches the quoted price to errors after `buy-products` may have been sent.
- Live test: `tests/live/test3_e2e.mjs` (`test:e2e:rejections` for the no-purchase part, `test:e2e:paired` for the purchase, `test:e2e` for both). Both halves ran and passed (`evidence/4-rejections.txt`, `evidence/4-e2e.txt`).
- Removed in Phase 4: the old CommonJS `agent.js` and `tests/test3_connected_loop.js` (both mock-only, both broken under `"type":"module"`).

## Built (Phase 5, branch `phase-5`)
- `agent/narrate.js`: plain-language lines for `npm run demo` (`cli/agent.js --demo`): mode, caps, today's usage, masked alias, one line per outcome.
- `agent/handleIntent.js`: `dryRun` (`DRY_RUN=1`, default in `.env.example`): every step except `buy-products`; outcome `dry_run`, settled `not_bought` (ADR 018). `config.js`: `dryRunEnabled()`.
- `zcash/devtool.js`: `parseBalance` and `parseAddresses` (against real output, `tests/fixtures/balance-user.txt`), `listAddresses`, `initWallet` (output withheld: it can show the mnemonic), `--entrypoint` support in `dockerArgs`.
- Outside `src/`: `scripts/setup.mjs`, `scripts/doctor.mjs`, `scripts/faucet.mjs`, `scripts/lint-no-fake.mjs` (first step of `npm test`).

## Built (Phase 6, on `main`)
- `bitrefill/restFallback.js`: read-only REST v2 client (ping, balance, invoice read-back; Bearer key; drops the account's user/e-mail; masks phones). No purchase path (ADR 020). Script: `scripts/rest-check.mjs`.
- `intent/pp1.js`: PP1 rules with no Node built-ins (`decodeIntent`, `buildMemo`, `signingInput`, WebCrypto `authTagAsync`), shared with the browser composer. `schema.js` and `auth.js` re-export from it and keep their APIs.
- Outside `src/`: `web/` (Noir composer: `composer.js` logic, `app.js` DOM, `index.html`), `scripts/web.mjs` (esbuild bundle + 127.0.0.1 server), `.claude/skills/bitrefill/` (official skill), `.mcp.json`, `.claude/settings.json`.

Unit tests for all phases: `tests/unit/` (`npm test`).

## Old scaffold: removed
Everything that predated `docs/PLAN.md` has been removed: `bitrefillClient.js`, `tests/test1_bitrefill.js` (Phase 1); `zcashClient.js` (hard-coded fallback txid), `zcashWatcher.js` (simulated txid), `tests/test2_zcash_memo.js` (Phase 2); `guardrails.js` (in-memory only, hard-coded fake phone numbers) (Phase 3); `agent.js` and `tests/test3_connected_loop.js` (Phase 4).

Layout and rules: `docs/PLAN.md` §3, §5. Mock mode must require `MOCK=1` and print `[MOCK — NOT EVIDENCE]`; no mock mode exists yet.
