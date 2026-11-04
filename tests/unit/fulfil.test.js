// Offline tests for src/bitrefill/fulfil.js. Fixtures are real Phase 0 responses
// (tests/fixtures/airtel-*.json); the fake client only stands in for the network. Not evidence.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  fulfil, toRefillInput, maskPhone, redact, pickPackage, pickBalance, findProduct, FulfilError,
} from "../../src/bitrefill/fulfil.js";

const fixture = (name) => JSON.parse(readFileSync(new URL(`../fixtures/${name}`, import.meta.url), "utf8"));
const SEARCH = fixture("airtel-search.json");
const DETAILS_UNFUNDED = fixture("airtel-details.json"); // captured with a zero balance
const PHONE = "+919800000012";

function funded(details = DETAILS_UNFUNDED, inr = "500.00") {
  const copy = structuredClone(details);
  const usd = copy.account_balances.balances.find((b) => b.balance_currency === "USD");
  usd.equivalent_in_product_currency.amount = inr;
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

function fakeClock() {
  let t = 0;
  return { now: () => t, sleep: async (ms) => { t += ms; } };
}

const rejectsWith = (code) => (err) => err instanceof FulfilError && err.code === code;

test("toRefillInput strips + and separators, rejects junk", () => {
  assert.equal(toRefillInput("+91 98000-00012"), "919800000012");
  assert.equal(toRefillInput("919800000012"), "919800000012");
  assert.throws(() => toRefillInput("12345"), rejectsWith("BAD_PHONE"));
  assert.throws(() => toRefillInput("+91abc"), rejectsWith("BAD_PHONE"));
  assert.throws(() => toRefillInput(undefined), rejectsWith("BAD_PHONE"));
});

test("maskPhone keeps only the last 2 digits", () => {
  assert.equal(maskPhone("919800000012"), "**********12");
  assert.equal(maskPhone("+91 98000 00012"), "**********12");
});

test("redact drops redemption data and tokens, masks the phone everywhere", () => {
  const out = redact({
    invoice_id: "abc",
    invoice_access_token: "secret-token",
    note: "refill for 919800000012",
    orders: [{ status: "delivered", redemption_info: { code: "1234-5678" }, esim_install_link: "https://x" }],
  }, "919800000012");
  assert.deepEqual(out, { invoice_id: "abc", note: "refill for **********12", orders: [{ status: "delivered" }] });
});

test("findProduct finds airtel-india in the real search response", () => {
  assert.equal(findProduct(SEARCH, "airtel-india").slug, "airtel-india");
  assert.throws(() => findProduct(SEARCH, "nope-india"), rejectsWith("PRODUCT_NOT_FOUND"));
});

test("pickPackage matches package_value exactly and reads the INR price", () => {
  assert.deepEqual(pickPackage(DETAILS_UNFUNDED, "10"), { packageValue: "10", priceInr: 10.59 });
  assert.throws(() => pickPackage(DETAILS_UNFUNDED, "11"), rejectsWith("PACKAGE_NOT_FOUND"));
  assert.throws(() => pickPackage(DETAILS_UNFUNDED, "10.0"), rejectsWith("PACKAGE_NOT_FOUND"));
  assert.throws(() => pickPackage({ ...DETAILS_UNFUNDED, recipient_type: "none" }, "10"), rejectsWith("BAD_RECIPIENT_TYPE"));
});

test("pickBalance refuses a zero balance and picks a covering sub-account", () => {
  assert.throws(() => pickBalance(DETAILS_UNFUNDED, 10.59), rejectsWith("INSUFFICIENT_BALANCE"));
  assert.equal(pickBalance(funded(), 10.59), "USD");
  assert.throws(() => pickBalance(funded(DETAILS_UNFUNDED, "10.00"), 10.59), rejectsWith("INSUFFICIENT_BALANCE"));
});

test("unfunded account: stops before buy-products", async () => {
  const client = fakeClient({ "search-products": SEARCH, "get-product-details": DETAILS_UNFUNDED });
  await assert.rejects(fulfil({ client, packageValue: "10", phone: PHONE }), rejectsWith("INSUFFICIENT_BALANCE"));
  assert.deepEqual(client.names(), ["search-products", "get-product-details"]);
});

test("price over the per-purchase max: stops before buy-products", async () => {
  const client = fakeClient({ "search-products": SEARCH, "get-product-details": funded() });
  await assert.rejects(fulfil({ client, packageValue: "120", phone: PHONE, maxInr: 50 }), rejectsWith("OVER_MAX"));
  assert.ok(!client.names().includes("buy-products"));
});

test("dry run validates everything but never calls buy-products", async () => {
  const client = fakeClient({ "search-products": SEARCH, "get-product-details": funded() });
  const res = await fulfil({ client, packageValue: "10", phone: PHONE, maxInr: 50, dryRun: true });
  assert.equal(res.dryRun, true);
  assert.equal(res.priceInr, 10.59);
  assert.equal(res.order.cart_items[0].refill_input, "**********12");
  assert.deepEqual(client.names(), ["search-products", "get-product-details"]);
});

test("happy path: exact buy-products args, polls to complete, strips codes", async () => {
  const statuses = ["pending", "pending", "complete"];
  const client = fakeClient({
    "search-products": SEARCH,
    "get-product-details": funded(),
    "buy-products": { invoice_id: "test-invoice-1", agent_instructions: "poll get-invoice-by-id" },
    "get-invoice-by-id": () => ({
      id: "test-invoice-1",
      status: statuses.shift(),
      orders: [{ status: "delivered", redemption_info: { code: "SHOULD-NOT-LEAK" } }],
    }),
  });
  const clock = fakeClock();
  const res = await fulfil({ client, packageValue: "10", phone: PHONE, maxInr: 50, ...clock });

  const buy = client.calls.find((c) => c.name === "buy-products");
  assert.deepEqual(buy.args, {
    cart_items: [{ product_id: "airtel-india", package_value: "10", refill_input: "919800000012" }],
    payment_method: "balance",
    balance_currency: "USD",
  });
  assert.equal(client.names().filter((n) => n === "buy-products").length, 1);
  assert.equal(res.invoiceId, "test-invoice-1");
  assert.equal(res.invoiceStatus, "complete");
  assert.equal(res.orderStatus, "delivered");
  assert.equal(res.phoneMasked, "**********12");
  assert.ok(!JSON.stringify(res).includes("SHOULD-NOT-LEAK"));
  assert.ok(!JSON.stringify(res).includes("919800000012"));
});

test("failed invoice status surfaces as INVOICE_FAILED", async () => {
  const client = fakeClient({
    "search-products": SEARCH,
    "get-product-details": funded(),
    "buy-products": { invoice_id: "test-invoice-2" },
    "get-invoice-by-id": { id: "test-invoice-2", status: "payment_error" },
  });
  await assert.rejects(fulfil({ client, packageValue: "10", phone: PHONE, ...fakeClock() }), rejectsWith("INVOICE_FAILED"));
});

test("poll timeout after 60s reports the invoice id and never buys twice", async () => {
  const client = fakeClient({
    "search-products": SEARCH,
    "get-product-details": funded(),
    "buy-products": { invoice_id: "test-invoice-3" },
    "get-invoice-by-id": { id: "test-invoice-3", status: "pending" },
  });
  await assert.rejects(
    fulfil({ client, packageValue: "10", phone: PHONE, ...fakeClock() }),
    (err) => rejectsWith("POLL_TIMEOUT")(err) && err.invoiceId === "test-invoice-3",
  );
  assert.equal(client.names().filter((n) => n === "buy-products").length, 1);
  const polls = client.names().filter((n) => n === "get-invoice-by-id").length;
  assert.ok(polls >= 20 && polls <= 21, `expected ~20 polls at 3s over 60s, got ${polls}`);
});

test("missing invoice_id in buy-products response is an error", async () => {
  const client = fakeClient({ "search-products": SEARCH, "get-product-details": funded(), "buy-products": { ok: true } });
  await assert.rejects(fulfil({ client, packageValue: "10", phone: PHONE }), rejectsWith("NO_INVOICE_ID"));
});

test("unknown product is refused before any call", async () => {
  const client = fakeClient({});
  await assert.rejects(fulfil({ client, product: "jio", packageValue: "10", phone: PHONE }), rejectsWith("PRODUCT_NOT_ALLOWED"));
  assert.equal(client.calls.length, 0);
});
