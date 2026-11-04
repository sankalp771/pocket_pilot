# Bitrefill Developer Feedback

Status: [BUILT] from Phase 0, 1 and 4 evidence; final wording in Phase 8. Every item cites the evidence file and the exact request/response (masked). No hypothetical friction.

## What worked
- **Observed** (`evidence/1-invoice.txt`, Phase 1, 2026-11-04): `buy-products` with `payment_method: "balance"` and `balance_currency: "USD"` for `airtel-india` package `"10"`: `payment_confirmed_time` 1.5 s after `created_time`, order `delivered` 19 s after; charged USD 0.11. No prepayment step, no confirmation prompt, nothing to redeem. Exactly what an unattended agent needs.
- **Observed** (`evidence/1-dry-run.txt`): `get-product-details` with `currency: "INR"` returns `account_balances` with each sub-account's `equivalent_in_product_currency`, so a pre-purchase affordability check needs no extra call.
- The `agent_instructions` string on the `buy-products` reply ("Balance payment initiated. Invoice will confirm automatically. Poll status: get-invoice-by-id…") is accurate and would have saved us the error below had we read it from the reply at runtime.
- **Observed** (`evidence/4-e2e.txt`, Phase 4, 2026-11-04): with the shape fixes in place, the unattended agent's 3 s poll saw `unpaid` → `payment_confirmed` → `complete` and the order `delivered` well inside its 60 s budget, second purchase of the day, no human in the loop.

## Suggestions we would adopt ourselves
- Unwrap `{ response, agent_instructions }` defensively and read `invoice_status ?? status` (done in `src/bitrefill/fulfil.js`).
- Treat `payment_link`, `checkout_url` and `access_link` as credentials: never log them (done in `redact()`).
- Read `agent_instructions` at runtime and surface it in logs; it is the most reliable description of what just happened.

## What didn't / friction
Format per item: **Observed** (evidence file, what we sent, what came back) → **Impact** → **Suggestion**.

- **Observed** (`scripts/mcp-dump-tools.mjs`, Phase 0, 2026-11-03): connecting to `https://api.bitrefill.com/mcp/<API_KEY>` as described in the hackathon builder pack returned JSON-RPC error `-32000` "This endpoint has been shut down. Connect to /mcp and send your API key in the Authorization header instead". → **Impact**: the documented quick-start fails on the first call; the error message itself was clear and fixed it in one step. → **Suggestion**: update the builder pack / docs that still show the key-in-URL form.
- **Observed** (`docs/mcp-tools-schema.json`): `buy-products.cart_items[].package_id` is marked "Deprecated: use package_value instead", while builder-pack material still uses `package_id`. → **Impact**: integrations written from the pack use a deprecated field. → **Suggestion**: align the pack with the live schema.
- **Observed** (`evidence/1-invoice-error.txt`, Phase 1, 2026-11-04): the `buy-products` reply is `{ "response": { "invoice_id": …, "payment_info": {…}, "payment_link": … }, "agent_instructions": "…" }`, while the read tools (`search-products`, `get-product-details`, `get-invoice-by-id`) reply with the bare object. Our client read `invoice_id` at the top level, found nothing, and reported `NO_INVOICE_ID` after the money had already been taken and the top-up delivered. → **Impact**: an agent that follows the "never retry `buy-products`" rule is left not knowing whether it bought anything; one that doesn't follow it would buy twice. → **Suggestion**: use one envelope for every tool (either always `{ response, agent_instructions }` or never), and document the `buy-products` reply shape in the tool's `outputSchema`.
- **Observed** (`evidence/1-invoice.txt`): `get-invoice-by-id` reports the invoice state as `invoice_status` (plus `orders_delivery_status`), whereas the hackathon material and the `agent_instructions` talk about the invoice "status". Our poll loop compared `status` and would have timed out on an already-complete invoice. → **Impact**: a 60 s poll ends in `POLL_TIMEOUT` even though delivery took 19 s. → **Suggestion**: name the field in the tool description, or include `status` as an alias.
- **Observed** (`evidence/1-invoice.txt`): `payment_link`, `checkout_url` and `orders[].access_link` embed a `#<token>` fragment that opens the invoice/order page without login. → **Impact**: any agent that logs raw tool output leaks an access credential; we had to add three keys to our redaction list. → **Suggestion**: mark those fields as sensitive in the schema, or return the token separately so clients can drop it.
- _(still to verify, not to assume: 429 behaviour and headers; CLI vs MCP parity — the CLI logs in by e-mail code, not by API key, so it is not a drop-in cross-check for an API-key integration)_

## Surfaces used
- Hosted MCP (primary; every purchase and read in `evidence/` went through it). `@bitrefill/cli`: installed and inspected, not used for verification yet (it logs in by e-mail code, see above). Agent Skill: Phase 6, not installed yet. REST v2: documented fallback only, not used.
