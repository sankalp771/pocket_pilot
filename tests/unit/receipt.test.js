// Offline tests for src/agent/receipt.js. The receipt is the public-facing link between a txid and an
// invoice, so it must never carry the full phone number, codes or redemption data. Not evidence.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { buildReceipt, writeReceipt } from "../../src/agent/receipt.js";
import { emptyLedger, recordDecision, settlePurchase } from "../../src/policy/ledger.js";
import { encodeIntent, decodeIntent } from "../../src/intent/schema.js";

const TX1 = "ab".repeat(32);
const SECRET = "receipt-test-secret";
const NOON_IST = Date.UTC(2026, 10, 4, 6, 30);
const CFG = { dailyCapInr: 60, perPurchaseMaxInr: 50, maxPurchasesPerDay: 5 };

function settledLedger() {
  const intent = decodeIntent(encodeIntent({ p: "airtel", pv: "10", to: "family_1", n: 201 }, SECRET)).intent;
  const decision = { allowed: true, code: "ALLOWED", intent, authenticated: true, amountInr: 10, maxInr: 50 };
  let ledger = recordDecision(emptyLedger(), { txid: TX1, decision, nowMs: NOON_IST });
  ledger = settlePurchase(ledger, TX1, { status: "complete", invoiceId: "inv_test_1", priceInr: 10.59 });
  return { ledger, intent };
}

const RESULT = {
  invoiceId: "inv_test_1",
  invoiceStatus: "complete",
  orderStatus: "delivered",
  priceInr: 10.59,
  phoneMasked: "**********12",
};

test("receipt links the txid to the invoice, with the explorer link and the cap left after the purchase", () => {
  const { ledger, intent } = settledLedger();
  const r = buildReceipt({ txid: TX1, intent, result: RESULT, ledgerData: ledger, cfg: CFG, nowMs: NOON_IST });
  assert.equal(r.txid, TX1);
  assert.equal(r.explorerUrl, `https://testnet.zcashexplorer.app/transactions/${TX1}`);
  assert.equal(r.invoiceId, "inv_test_1");
  assert.equal(r.invoiceStatus, "complete");
  assert.equal(r.priceInr, 10.59);
  assert.equal(r.remainingCapInr, 49.41);
  assert.equal(r.purchasesToday, 1);
  assert.equal(r.alias, "family_1");
});

test("receipt never carries the full phone number, codes or redemption fields", () => {
  const { ledger, intent } = settledLedger();
  const dirty = { ...RESULT, raw: { redemption_info: { code: "1234-5678" } }, phone: "+919800000012" };
  const text = JSON.stringify(buildReceipt({ txid: TX1, intent, result: dirty, ledgerData: ledger, cfg: CFG, nowMs: NOON_IST }));
  assert.ok(!text.includes("9800000012"), "no full phone number");
  assert.ok(!text.includes("1234-5678"), "no code");
  assert.ok(!/redemption|"pin"|"code"|"raw"/.test(text), "no redemption keys");
  assert.ok(text.includes("**********12"));
});

test("writeReceipt writes evidence/receipts-style JSON named by txid, and refuses a non-txid name", () => {
  const { ledger, intent } = settledLedger();
  const r = buildReceipt({ txid: TX1, intent, result: RESULT, ledgerData: ledger, cfg: CFG, nowMs: NOON_IST });
  const dir = join(mkdtempSync(join(tmpdir(), "pp-receipt-")), "receipts");
  const file = writeReceipt(r, dir);
  assert.equal(file, join(dir, `${TX1}.json`));
  assert.ok(existsSync(file));
  assert.deepEqual(JSON.parse(readFileSync(file, "utf8")), JSON.parse(JSON.stringify(r)));
  assert.throws(() => writeReceipt({ ...r, txid: "../escape" }, dir), TypeError);
});
