**Title:** MCP `buy-products` replies inside `{ response, agent_instructions }`, unlike the read tools; mcp.md doesn't say so

**Body:**

### What happened

We run an unattended agent against the hosted MCP (`https://api.bitrefill.com/mcp`, API key in `Authorization: Bearer`). Its first real purchase (2026-11-04: Airtel India, `package_value: "10"`, `payment_method: "balance"`, `balance_currency: "USD"`) got this reply (the payment-link token is removed):

```json
{
  "response": {
    "invoice_id": "c9e16be2-a031-46d6-80da-016427581a28",
    "created_time": "2026-11-04T07:54:21.869Z",
    "expiration_minutes": 60,
    "cart_items": [{ "id": "airtel-india", "name": "Airtel India 10 INR", "value": "10", "currency": "USD" }],
    "payment_info": { "method": "balance", "status": "payment_initiated" },
    "payment_link": "https://www.bitrefill.com/checkout/c9e16be2-…#<redacted>"
  },
  "agent_instructions": "Balance payment initiated. Invoice will confirm automatically.\nPoll status: get-invoice-by-id with invoice_id (UUID with dashes)."
}
```

`search-products`, `get-product-details` and `get-invoice-by-id` all reply with the bare object, so our client read `invoice_id` at the top level, found nothing and stopped with "no invoice id". The balance had already been charged, and the top-up was delivered 19 s later. Because we never retry `buy-products`, nothing was bought twice: we took the id from the raw reply we had saved and read the invoice back. An agent that retries on "no invoice id" would have paid twice.

### Where the docs stop short

- `skills/bitrefill/references/touchpoints/mcp.md` lists "`buy-products` — create invoice" and says nothing about the reply. As far as we can see, #14 corrects the call arguments but not the reply shape.
- The live `tools/list` entry for `buy-products` has no `outputSchema`.
- `touchpoints/cli.md` describes the CLI response as flat (`invoice_id`, `invoice_access_token`, `payment_link`). We haven't checked whether the CLI unwraps `response`, so MCP and CLI users may see different shapes.

### Suggestion

1. In `mcp.md`, show the `buy-products` reply: the invoice is under `response`, and `agent_instructions` sits next to it. One line would have prevented our error.
2. On the server (please pass this on if this repo is the wrong place): give `buy-products` an `outputSchema`, or use the same envelope for every tool.
