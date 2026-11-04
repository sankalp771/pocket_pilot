# src/ status

Branches stack: `phase-2` is built on `phase-1`, which is built on `main`.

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

Unit tests for both phases: `tests/unit/` (`npm test`).

## Old scaffold: UNVERIFIED, reference only
These predate `docs/PLAN.md`, were never run against a real service, and are CommonJS, so they no longer run now that `package.json` has `"type":"module"`.
- `agent.js`, `guardrails.js`, `tests/test3_connected_loop.js`: mock-only; reuse only the guardrail check order and the narrated console style (Phases 3–4).
- Removed in Phase 1: `bitrefillClient.js`, `tests/test1_bitrefill.js`. Removed in Phase 2: `zcashClient.js` (hard-coded fallback txid), `zcashWatcher.js` (simulated txid), `tests/test2_zcash_memo.js`.

Replacement layout and rules: `docs/PLAN.md` §3, §5. Mock mode must require `MOCK=1` and print `[MOCK — NOT EVIDENCE]`.
