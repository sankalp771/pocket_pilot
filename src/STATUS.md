# src/ status

## Built (Phase 1, branch `phase-1`)
- `config.js`: loads `.env`, fail-fast accessors. No mock fallbacks.
- `bitrefill/mcpClient.js`: hosted MCP client (Bearer auth, 15 s timeout, JSON/TOON decode, retries on 429/5xx/timeouts for read-only tools only; `buy-products` is never retried).
- `bitrefill/fulfil.js`: R4 flow (search → details → balance check → buy → poll to `complete`). Strips redemption data and tokens, masks the phone to the last 2 digits.
- Unit tests: `tests/unit/` (`npm test`). Live test: `tests/live/test1_bitrefill.mjs` (`--dry-run` or `LIVE=1`).

## Old scaffold: UNVERIFIED, reference only
These predate `docs/PLAN.md`, were never run against a real service, and are CommonJS, so they no longer run now that `package.json` has `"type":"module"`.
- `zcashClient.js`: `docker exec ths` with a hard-coded fallback txid. Delete in Phase 2.
- `zcashWatcher.js`: simulated txid. Delete in Phase 2.
- `agent.js`, `guardrails.js`, `tests/`: mock-only; reuse only the guardrail check order and the narrated console style (Phases 3–4).
- Removed in Phase 1: `bitrefillClient.js` (wrong tool fields, silent mock fallback) and `tests/test1_bitrefill.js`.

Replacement layout and rules: `docs/PLAN.md` §3, §5. Mock mode must require `MOCK=1` and print `[MOCK — NOT EVIDENCE]`.
