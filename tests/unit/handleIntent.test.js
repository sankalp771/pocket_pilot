// Offline tests for src/agent/handleIntent.js. Fixtures are real Phase 0 Bitrefill responses; the fake
// client only stands in for the network. Not evidence.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { handleIntent } from "../../src/agent/handleIntent.js";
import { openLedger } from "../../src/policy/ledger.js";
import { usage } from "../../src/policy/guardrails.js";
import { encodeIntent } from "../../src/intent/schema.js";

const fixture = (name) => JSON.parse(readFileSync(new URL(`../fixtures/${name}`, import.meta.url), "utf8"));
const SEARCH = fixture("airtel-search.json");
const DETAILS_UNFUNDED = fixture("airtel-details.json"); // captured with a zero balance
const PHONE = "+919800000012";
const SECRET = "handle-intent-test-secret";
const NOON_IST = Date.UTC(2026, 10, 4, 6, 30);
const TX1 = "ab".repeat(32);
const TX2 = "cd".repeat(32);
const CFG = {
  secret: SECRET,
  aliases: ["family_1"],
  allowedProducts: ["airtel"],
  allowedPackages: ["10", "120", "500", "1000", "5000"],
  dailyCapInr: 60,
  perPurchaseMaxInr: 50,
  maxPurchasesPerDay: 5,
  cooldownSeconds: 0,
};

function funded(details = DETAILS_UNFUNDED, inr = "500.00") {
  const copy = structuredClone(details);
  copy.account_balances.balances.find((b) => b.balance_currency === "USD").equivalent_in_product_currency.amount = inr;
  return copy;
}

// Each handler gets (args, calls) and may throw to simulate a failure.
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

const happyHandlers = (details = funded()) => ({
  "search-products": SEARCH,
  "get-product-details": details,
  "buy-products": { invoice_id: "inv_test_1" },
  "get-invoice-by-id": { status: "complete", orders: [{ status: "delivered" }] },
});

function setup() {
  const dir = mkdtempSync(join(tmpdir(), "pp-handle-"));
  const path = join(dir, "ledger.json");
  return { path, ledger: openLedger(path) };
}

const memo = (n, pv = "10") => encodeIntent({ p: "airtel", pv, to: "family_1", n }, SECRET);

test("allowed memo: buys once, settles complete with the real INR price and the invoice id", async () => {
  const { ledger } = setup();
  const client = fakeClient(happyHandlers());
  const out = await handleIntent({ txid: TX1, memo: memo(101), client, ledger, cfg: CFG, phone: PHONE, nowMs: NOON_IST });

  assert.equal(out.outcome, "complete");
  assert.equal(out.result.invoiceId, "inv_test_1");
  assert.deepEqual(client.names().filter((n) => n === "buy-products"), ["buy-products"]);
  const [purchase] = ledger.data.purchases;
  assert.deepEqual([purchase.status, purchase.invoiceId, purchase.amountInr], ["complete", "inv_test_1", 10.59]);
  assert.equal(ledger.data.decisions[0].code, "ALLOWED");
});

test("the decision and the pending purchase are on disk BEFORE buy-products is sent", async () => {
  const { path, ledger } = setup();
  let pendingOnDisk = null;
  const client = fakeClient({
    ...happyHandlers(),
    "buy-products": () => {
      const onDisk = JSON.parse(readFileSync(path, "utf8"));
      pendingOnDisk = onDisk.purchases.map((p) => [p.txid, p.status]);
      return { invoice_id: "inv_test_1" };
    },
  });
  await handleIntent({ txid: TX1, memo: memo(102), client, ledger, cfg: CFG, phone: PHONE, nowMs: NOON_IST });
  assert.deepEqual(pendingOnDisk, [[TX1, "pending"]]);
});

test("over-cap memo is rejected by the guardrails: nothing is sent to Bitrefill", async () => {
  const { ledger } = setup();
  const client = fakeClient(happyHandlers());
  const out = await handleIntent({ txid: TX1, memo: memo(103, "500"), client, ledger, cfg: CFG, phone: PHONE, nowMs: NOON_IST });

  assert.equal(out.outcome, "rejected");
  assert.equal(out.code, "OVER_PER_PURCHASE");
  assert.equal(client.calls.length, 0);
  assert.equal(ledger.data.purchases.length, 0);
  assert.equal(ledger.data.decisions[0].code, "OVER_PER_PURCHASE");
});

test("a rejected txid is recorded, so the same txid is never evaluated twice", async () => {
  const { ledger } = setup();
  const client = fakeClient(happyHandlers());
  await handleIntent({ txid: TX1, memo: "not a memo", client, ledger, cfg: CFG, phone: PHONE, nowMs: NOON_IST });
  const again = await handleIntent({ txid: TX1, memo: memo(104), client, ledger, cfg: CFG, phone: PHONE, nowMs: NOON_IST });
  assert.equal(again.outcome, "replay");
  assert.equal(client.calls.length, 0);
  assert.equal(ledger.data.decisions.length, 1);
});

test("unfunded balance: stops before buy-products, settles not_bought, releases the cap", async () => {
  const { ledger } = setup();
  const client = fakeClient(happyHandlers(DETAILS_UNFUNDED));
  const out = await handleIntent({ txid: TX1, memo: memo(105), client, ledger, cfg: CFG, phone: PHONE, nowMs: NOON_IST });

  assert.equal(out.outcome, "not_bought");
  assert.equal(out.code, "INSUFFICIENT_BALANCE");
  assert.ok(!client.names().includes("buy-products"));
  assert.equal(ledger.data.purchases[0].status, "not_bought");
  assert.equal(usage(ledger.data, NOON_IST, CFG).purchasesToday, 0);
});

test("price above the decision's maxInr: OVER_MAX before buy-products, not_bought", async () => {
  const { ledger } = setup();
  const client = fakeClient(happyHandlers());
  const out = await handleIntent({ txid: TX1, memo: memo(106), client, ledger, cfg: { ...CFG, perPurchaseMaxInr: 10 }, phone: PHONE, nowMs: NOON_IST });

  assert.equal(out.outcome, "not_bought");
  assert.equal(out.code, "OVER_MAX");
  assert.ok(!client.names().includes("buy-products"));
});

test("network failure after buy-products was sent: incomplete, still counted at the real price", async () => {
  const { ledger } = setup();
  const client = fakeClient({
    ...happyHandlers(),
    "buy-products": () => { throw new Error("socket hang up"); },
  });
  const out = await handleIntent({ txid: TX1, memo: memo(107), client, ledger, cfg: CFG, phone: PHONE, nowMs: NOON_IST });

  assert.equal(out.outcome, "incomplete");
  const [purchase] = ledger.data.purchases;
  assert.equal(purchase.status, "incomplete");
  assert.equal(purchase.amountInr, 10.59, "fulfil attaches the quoted price to the error");
  assert.equal(usage(ledger.data, NOON_IST, CFG).spentTodayInr, 10.59);
});

test("invoice ends blocked / denied / payment_error: failed, and it still counts", async () => {
  const { ledger } = setup();
  const client = fakeClient({
    ...happyHandlers(),
    "get-invoice-by-id": { status: "payment_error" },
  });
  const out = await handleIntent({ txid: TX1, memo: memo(108), client, ledger, cfg: CFG, phone: PHONE, nowMs: NOON_IST });

  assert.equal(out.outcome, "failed");
  assert.equal(out.code, "INVOICE_FAILED");
  assert.equal(ledger.data.purchases[0].status, "failed");
  assert.equal(usage(ledger.data, NOON_IST, CFG).purchasesToday, 1);
});

test("dry run: runs search + details + balance check, never buy-products, releases the cap, marks the txid", async () => {
  const { ledger } = setup();
  const client = fakeClient(happyHandlers());
  const out = await handleIntent({ txid: TX1, memo: memo(111), client, ledger, cfg: CFG, phone: PHONE, dryRun: true, nowMs: NOON_IST });

  assert.equal(out.outcome, "dry_run");
  assert.equal(out.code, "DRY_RUN");
  assert.deepEqual(client.names(), ["search-products", "get-product-details"]);
  assert.equal(out.result.priceInr, 10.59);
  assert.equal(ledger.data.purchases[0].status, "not_bought");
  assert.equal(usage(ledger.data, NOON_IST, CFG).purchasesToday, 0);
  const again = await handleIntent({ txid: TX1, memo: memo(111), client, ledger, cfg: CFG, phone: PHONE, dryRun: false, nowMs: NOON_IST });
  assert.equal(again.outcome, "replay", "a txid seen in dry-run mode never buys later");
});

test("dry run with an unfunded balance: not_bought with INSUFFICIENT_BALANCE, like a live run", async () => {
  const { ledger } = setup();
  const client = fakeClient(happyHandlers(DETAILS_UNFUNDED));
  const out = await handleIntent({ txid: TX1, memo: memo(112), client, ledger, cfg: CFG, phone: PHONE, dryRun: true, nowMs: NOON_IST });
  assert.equal(out.outcome, "not_bought");
  assert.equal(out.code, "INSUFFICIENT_BALANCE");
});

test("the second purchase is judged against the first (daily cap, shared ledger)", async () => {
  const { ledger } = setup();
  const client = fakeClient(happyHandlers());
  const first = await handleIntent({ txid: TX1, memo: memo(109), client, ledger, cfg: CFG, phone: PHONE, nowMs: NOON_IST });
  assert.equal(first.outcome, "complete");
  // Cap ₹60 with ₹10.59 spent: remaining ₹49.41 is above ₹10 so the second is allowed too.
  const second = await handleIntent({ txid: TX2, memo: memo(110), client, ledger, cfg: CFG, phone: PHONE, nowMs: NOON_IST });
  assert.equal(second.outcome, "complete");
  assert.equal(ledger.data.purchases.length, 2);
});
