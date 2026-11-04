# Architecture

Status: [PLANNED]. This describes the target design; nothing below is verified until `docs/EVIDENCE.md` says so.

## 1. Roles

- **Zcash NU7 testnet (Ironwood pool)** — private, pre-authorised command rail. The user's shielded transaction to the agent's unified address carries the encrypted intent memo.
- **PocketPilot agent (user's own machine)** — watches the agent wallet, validates the intent with deterministic code, resolves aliases locally, fulfils via Bitrefill.
- **Bitrefill hosted MCP** — fulfilment rail, paid from a pre-funded Bitrefill balance.

We never claim Zcash pays Bitrefill.

## 2. Flow

```mermaid
flowchart TD
    U([User wallet / Noir Wallet]) -->|"1. shielded TAZ + encrypted PP1 memo"| T[("Zcash NU7 testnet<br/>Ironwood pool")]
    T -->|"2. sync + list-tx"| W[Watcher]
    W -->|"3. decode + auth tag"| P{Guardrails<br/>pure code}
    P -->|rejected| R[Log rejection with txid]
    P -->|allowed| A[Alias registry<br/>family_1 → +91…]
    A --> M[Bitrefill hosted MCP<br/>search → details → buy → poll]
    M -->|"status: complete"| X[Receipt<br/>txid ↔ invoice id]
```

## 3. Intent memo protocol (PP1)

Memo is UTF-8 text ≤512 bytes, ASCII JSON, about 80 bytes:

```json
{"v":"PP1","p":"airtel","pv":"10","to":"family_1","n":1730635200,"a":"9f3c1a7b2e4d5f60"}
```

| Field | Meaning |
|---|---|
| `v` | protocol version, must be `PP1` |
| `p` | product key, must be in the allow-list (`airtel`, `jio`) |
| `pv` | exact Bitrefill `package_value` string (`"10"`) |
| `to` | recipient alias, resolved only in the local registry |
| `n` | nonce (unix seconds); each nonce usable once |
| `a` | first 16 hex of `HMAC-SHA256(INTENT_SECRET, "PP1|<p>|<pv>|<to>|<n>")` |

Properties: the memo is encrypted inside the shielded pool; the phone number never appears on-chain; the auth tag stops anyone who learns the agent address from triggering purchases with dust; txid and nonce are both recorded so replays are rejected.

## 4. Guardrail order (first failure wins)

`BAD_VERSION` → `BAD_AUTH` → `UNKNOWN_ALIAS` → `PRODUCT_NOT_ALLOWED` → `REPLAY_TXID` → `REPLAY_NONCE` → `COOLDOWN` → `OVER_PER_PURCHASE` → `OVER_PURCHASES_PER_DAY` → `OVER_DAILY_CAP` → `ALLOWED`

Defaults: daily cap ₹50, per-purchase ₹50, 3 purchases/day, 30 s cooldown. All in `src/policy/guardrails.js`, pure functions over the ledger; no network, no LLM.

## 5. Bitrefill fulfilment

1. `search-products { query:"Airtel", country:"IN", intent }` → candidate product ids.
2. `get-product-details { product_id }` → assert `package_value === pv` exists, `recipient_type` requires a phone, read price.
3. `buy-products { cart_items:[{ product_id, package_value: pv, refill_input: phone }], payment_method:"balance" }` → invoice id (balance payments confirm automatically).
4. `get-invoice-by-id { invoice_id }` every 3 s, up to 60 s, until `status === "complete"`. Top-up orders report `status: delivered` and carry no code.

## 6. Receipt

`evidence/receipts/<txid>.json`: txid, explorer link, invoice id, invoice status, order status, INR amount, remaining daily cap, timestamp. No phone number, no redemption data.

## 7. Failure modes and defences

| Threat | Defence |
|---|---|
| Replay / re-scan of an old tx | txid and nonce recorded in the ledger; rejected before any network call |
| Stranger sends dust with a memo | HMAC auth tag check fails → `BAD_AUTH` |
| Over-spend (bug, injection, malicious memo) | caps and per-day limits in code; LLM is optional and never in the decision path |
| Wrong `package_value` string | asserted against `get-product-details` before buying |
| Invoice stuck below `complete` | poll timeout → receipt marked `INCOMPLETE`, spend still committed to the ledger to avoid double-buy |
| MCP rate limit (429) | exponential backoff; 3 s poll interval |
| Process crash mid-purchase | ledger written before `buy-products`; restart skips the txid |

## 8. What is revealed to whom

See `docs/PRIVACY_NOTE.md`.
