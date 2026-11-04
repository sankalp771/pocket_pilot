// Offline tests for src/bitrefill/fulfil.js against the REAL response shapes captured in Phase 1
// (tests/fixtures/buy-products.json from evidence/1-invoice-error.txt, tests/fixtures/invoice-complete.json
// from evidence/1-invoice.txt; both redacted). The first live purchase went through but the code could
// not read the invoice id back, because the server wraps results in { response, agent_instructions } and
// reports `invoice_status`, not `status`. These tests pin the fixes. Not evidence.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fulfil, redact, unwrap, invoiceOf, invoiceIdOf, statusOf } from "../../src/bitrefill/fulfil.js";

const fixture = (name) => JSON.parse(readFileSync(new URL(`../fixtures/${name}`, import.meta.url), "utf8"));
const SEARCH = fixture("airtel-search.json");
const DETAILS = fixture("airtel-details.json");
const BUY = fixture("buy-products.json");
const INVOICE = fixture("invoice-complete.json");
const PHONE = "+919800000012";
const INVOICE_ID = BUY.response.invoice_id;

function funded(details = DETAILS, inr = "500.00") {
  const copy = structuredClone(details);
  copy.account_balances.balances.find((b) => b.balance_currency === "USD").equivalent_in_product_currency.amount = inr;
  return copy;
}

function fakeClient(handlers) {
  const calls = [];
  return {
    calls,
    names: () => calls.map((c) => c.name),
    async callTool(name, args) {
      calls.push({ name, args });
      const handler = handlers[name];
      if (!handler) throw new Error(`unexpected tool call ${name}`);
      return typeof handler === "function" ? handler(args, calls) : structuredClone(handler);
    },
  };
}

test("live buy-products shape: invoice id is inside `response`", () => {
  assert.deepEqual(Object.keys(BUY).sort(), ["agent_instructions", "response"]);
  assert.equal(invoiceIdOf(BUY), INVOICE_ID);
  assert.equal(invoiceIdOf({ invoice_id: "plain" }), "plain", "older plain shape still works");
  assert.equal(invoiceIdOf({ response: {} }), null);
  assert.equal(unwrap(BUY), BUY.response);
});

test("live get-invoice-by-id shape: status is `invoice_status`, orders carry `status`", () => {
  assert.equal(INVOICE.invoice_status, "complete");
  assert.equal(INVOICE.status, undefined, "the field the old code read does not exist");
  assert.equal(statusOf(invoiceOf(INVOICE)), "complete");
  assert.equal(statusOf({ status: "pending" }), "pending", "documented name still accepted");
  assert.equal(invoiceOf(INVOICE).orders[0].status, "delivered");
});

test("fulfil completes end-to-end with the real shapes: one buy, polled to complete, ids read back", async () => {
  const client = fakeClient({
    "search-products": SEARCH,
    "get-product-details": funded(),
    "buy-products": BUY,
    "get-invoice-by-id": INVOICE,
  });
  const result = await fulfil({ client, packageValue: "10", phone: PHONE, maxInr: 50, sleep: async () => {}, now: () => 0 });
  assert.equal(result.invoiceId, INVOICE_ID);
  assert.equal(result.invoiceStatus, "complete");
  assert.equal(result.orderStatus, "delivered");
  assert.equal(result.priceInr, 10.59);
  assert.deepEqual(client.names(), ["search-products", "get-product-details", "buy-products", "get-invoice-by-id"]);
  assert.deepEqual(client.calls[3].args, { invoice_id: INVOICE_ID });
});

test("fulfil polls while the live invoice is pending and stops at complete", async () => {
  const pending = structuredClone(INVOICE);
  pending.invoice_status = "pending";
  let polls = 0;
  const client = fakeClient({
    "search-products": SEARCH,
    "get-product-details": funded(),
    "buy-products": BUY,
    "get-invoice-by-id": () => (++polls < 3 ? structuredClone(pending) : structuredClone(INVOICE)),
  });
  let t = 0;
  const result = await fulfil({ client, packageValue: "10", phone: PHONE, sleep: async (ms) => { t += ms; }, now: () => t });
  assert.equal(polls, 3);
  assert.equal(result.invoiceStatus, "complete");
});

test("redact drops payment_link, checkout_url and access_link (they carry access fragments)", () => {
  const out = redact({
    response: { invoice_id: "x", payment_link: "https://www.bitrefill.com/checkout/x#secret" },
    checkout_url: "https://www.bitrefill.com/checkout/x#secret",
    orders: [{ status: "delivered", access_link: "https://www.bitrefill.com/account/y#secret" }],
  });
  assert.deepEqual(out, { response: { invoice_id: "x" }, orders: [{ status: "delivered" }] });
  assert.ok(!JSON.stringify(redact(BUY)).includes("payment_link"));
});
