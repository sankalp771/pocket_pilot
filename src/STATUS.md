# src/ status

Branches stack: `phase-3` is built on `phase-2`, which is built on `phase-1`, which is built on `main`.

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

Unit tests for all phases: `tests/unit/` (`npm test`).

## Old scaffold: UNVERIFIED, reference only
These predate `docs/PLAN.md`, were never run against a real service, and are CommonJS, so they no longer run now that `package.json` has `"type":"module"`.
- `agent.js`, `tests/test3_connected_loop.js`: mock-only, and they import modules already removed; reuse only the narrated console style (Phase 4 replaces them).
- Removed in Phase 1: `bitrefillClient.js`, `tests/test1_bitrefill.js`. Removed in Phase 2: `zcashClient.js` (hard-coded fallback txid), `zcashWatcher.js` (simulated txid), `tests/test2_zcash_memo.js`. Removed in Phase 3: `guardrails.js` (in-memory only, hard-coded fake phone numbers).

Replacement layout and rules: `docs/PLAN.md` §3, §5. Mock mode must require `MOCK=1` and print `[MOCK — NOT EVIDENCE]`.
