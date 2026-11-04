# Bitrefill Developer Feedback

Status: [PLANNED]. This file is empty on purpose. It is filled in Phase 8 **only** from observations recorded in `evidence/` during Phases 0, 1 and 4. Each item must cite the evidence file and the exact request/response (masked). No hypothetical friction.

## What worked
- _(fill from evidence; e.g. handshake time, tool discovery, balance payment behaviour, time to `complete`)_

## What didn't / friction
Format per item: **Observed** (evidence file, what we sent, what came back) → **Impact** → **Suggestion**.

- **Observed** (`scripts/mcp-dump-tools.mjs`, Phase 0, 2026-11-03): connecting to `https://api.bitrefill.com/mcp/<API_KEY>` as described in the hackathon builder pack returned JSON-RPC error `-32000` "This endpoint has been shut down. Connect to /mcp and send your API key in the Authorization header instead". → **Impact**: the documented quick-start fails on the first call; the error message itself was clear and fixed it in one step. → **Suggestion**: update the builder pack / docs that still show the key-in-URL form.
- **Observed** (`docs/mcp-tools-schema.json`): `buy-products.cart_items[].package_id` is marked "Deprecated: use package_value instead", while builder-pack material still uses `package_id`. → **Impact**: integrations written from the pack use a deprecated field. → **Suggestion**: align the pack with the live schema.
- _(still to verify, not to assume: clarity of `pending` vs `complete`; 429 behaviour and headers; `agent_instructions` usefulness; CLI vs MCP parity)_

## Suggestions we would adopt ourselves
- _(only after they are grounded in an observed item above)_

## Surfaces used
- Hosted MCP (primary), `@bitrefill/cli` (verification), Agent Skill (installed), REST v2 (documented fallback, used: yes/no).
