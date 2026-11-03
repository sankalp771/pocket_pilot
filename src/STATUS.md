# src/ status: UNVERIFIED SCAFFOLD — to be replaced

Everything in this directory predates the plan in `docs/PLAN.md` and has never been run against a real service.

Known-wrong against primary sources (do not reuse as-is):
- `bitrefillClient.js`: bare JSON-RPC POST (no MCP handshake), Bearer header (key belongs in the URL path), `products[].package_value` + `auto_pay` (real tool takes `cart_items[].package_id` + `refill_input`, `payment_method:"balance"`), JSON parsing (most tools return TOON), silent mock fallback, no `refill_input` so a real top-up would fail.
- `zcashClient.js`: `docker exec ths` with a hard-coded fallback txid. Delete.
- `zcashWatcher.js`: simulated txid. Delete.
- `agent.js`, `guardrails.js`, `tests/`: mock-only; reuse only the guardrail check order and the narrated console style.

Replacement layout and rules: `docs/PLAN.md` §3, §5. Mock mode must require `MOCK=1` and print `[MOCK — NOT EVIDENCE]`.
